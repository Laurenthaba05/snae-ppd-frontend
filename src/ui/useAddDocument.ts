import { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { documentBody, scanVerdict, sendOutcome, type AddForm, type AddStep } from '../core/addDocument';
import { IntentKey, uuid } from '../core/validation';

/** Ce que la personne a demandé : le formulaire, le fichier (facultatif), et si le fichier se valide dans le même geste. */
export interface AddRequest {
    form: AddForm;
    file: File | null;
    validate: boolean;
}

export interface AddedDocument {
    id: string;
    reference: string;
    title: string;
    versionId: string;
    /** Le fichier est validé : il ne reste qu'à terminer. */
    fileValidated: boolean;
}

/** Un arrêt expliqué en clair (refus, délai) : ce n'est pas une panne ; `retry` dit si un nouvel essai peut servir. */
export interface Halt {
    message: string;
    retry: boolean;
}

export interface AddState {
    busy: boolean;
    /** L'étape en cours ; `null` entre deux étapes ou hors exécution. */
    step: AddStep | null;
    done: readonly AddStep[];
    /** Octets déjà partis pendant l'envoi ; `null` sinon. */
    sent: number | null;
    error: unknown;
    halt: Halt | null;
    /** Dès que le document est créé : même si la suite n'a pas abouti, il existe. */
    added: AddedDocument | null;
    finished: boolean;
}

const IDLE: AddState = { busy: false, step: null, done: [], sent: null, error: null, halt: null, added: null, finished: false };
const SEND_LIMIT_MS = 120_000;
const SCAN_LIMIT_MS = 90_000;
const SLOW_SEND = 'Le serveur met plus de temps que prévu à enregistrer le fichier. Réessayez dans un instant.';
const SLOW_SCAN = 'L’analyse prend plus de temps que prévu. Le fichier est bien enregistré : réessayez dans un instant.';
const SCAN_REFUSED =
    'L’analyse antivirus a refusé ce fichier. Le document est créé sans fichier : ouvrez-le pour en déposer un autre.';
const INTERRUPTED = 'Envoi interrompu : le fichier n’a pas été enregistré.';

class Stop extends Error {
    constructor(message: string, readonly retry: boolean) { super(message); }
}

const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Interrompu', 'AbortError')); }, { once: true });
});

/** Ce qui a abouti : un nouvel essai reprend à la première étape inachevée, sans recréer le document ni renvoyer le fichier. */
interface Kept {
    documentId: string;
    versionId: string;
    fileId: string | null;
    clean: boolean;
    validated: boolean;
}

/**
 * Ajouter un document en un geste : créer, envoyer le fichier comme maître, attendre l'analyse antivirus, le valider.
 * Les clés d'idempotence ne changent pas d'un essai à l'autre : rejouer une étape ne la fait pas deux fois.
 */
export function useAddDocument({ onCreated, pollMs = 1500 }: { onCreated: () => void; pollMs?: number }) {
    const { records } = useSession();
    const [state, setState] = useState<AddState>(IDLE);
    const request = useRef<(AddRequest & { body: ReturnType<typeof documentBody> }) | null>(null);
    const kept = useRef<Kept | null>(null);
    const controller = useRef<AbortController | null>(null);
    const keys = useRef({ create: new IntentKey(), send: crypto.randomUUID(), validate: crypto.randomUUID() });
    const created = useRef(onCreated);
    created.current = onCreated;
    useEffect(() => () => controller.current?.abort(), []);

    const patch = (change: Partial<AddState>) => setState(previous => ({ ...previous, ...change }));
    const begin = (step: AddStep) => patch({ step });
    const complete = (step: AddStep) => setState(previous => ({
        ...previous, step: null, done: previous.done.includes(step) ? previous.done : [...previous.done, step],
    }));

    const createDocument = async (body: NonNullable<typeof request.current>['body']) => {
        begin('CREATE');
        const made = await records!.command<{ id: string }>('/documents', body, keys.current.create.forRequest('POST', '/documents', body));
        const [version] = await records!.versions(made.id);
        if (!version) throw new Error('Le document est créé, mais sa première version est introuvable.');
        kept.current = { documentId: made.id, versionId: version.id, fileId: null, clean: false, validated: false };
        patch({ added: { id: made.id, reference: body.reference, title: body.title, versionId: version.id, fileValidated: false } });
        complete('CREATE');
        created.current();
    };

    const sendFile = async (file: File, signal: AbortSignal) => {
        begin('SEND');
        patch({ sent: 0 });
        let receipt = await records!.uploadContent(kept.current!.versionId, file, 'MAITRE_CONSERVATION', keys.current.send, signal,
            bytes => patch({ sent: bytes }));
        patch({ sent: null });
        const deadline = Date.now() + SEND_LIMIT_MS;
        let outcome = sendOutcome(receipt);
        while (outcome.kind === 'WAIT') {
            if (Date.now() > deadline) throw new Stop(SLOW_SEND, true);
            await pause(pollMs, signal);
            receipt = await records!.ingestion(receipt.id, signal);
            outcome = sendOutcome(receipt);
        }
        if (outcome.kind === 'STOP') throw new Stop(outcome.message, outcome.retry);
        kept.current!.fileId = outcome.fileId;
        complete('SEND');
    };

    const checkFile = async (signal: AbortSignal) => {
        begin('CHECK');
        const { versionId, fileId } = kept.current!;
        const deadline = Date.now() + SCAN_LIMIT_MS;
        for (;;) {
            const verdict = scanVerdict(await records!.files(versionId, signal), fileId!);
            if (verdict === 'CLEAN') break;
            if (verdict === 'REFUSED') throw new Stop(SCAN_REFUSED, false);
            if (Date.now() > deadline) throw new Stop(SLOW_SCAN, true);
            await pause(pollMs, signal);
        }
        kept.current!.clean = true;
        complete('CHECK');
    };

    const validateFile = async () => {
        begin('VALIDATE');
        await records!.command('/files/' + uuid(kept.current!.fileId!) + '/validate-master', {}, keys.current.validate);
        kept.current!.validated = true;
        setState(previous => ({ ...previous, added: previous.added && { ...previous.added, fileValidated: true } }));
        complete('VALIDATE');
    };

    const execute = async () => {
        const { body, file, validate } = request.current!;
        const abort = new AbortController();
        controller.current = abort;
        patch({ busy: true, error: null, halt: null, sent: null, finished: false });
        try {
            if (!kept.current) await createDocument(body);
            if (file) {
                if (!kept.current!.fileId) await sendFile(file, abort.signal);
                if (!kept.current!.clean) await checkFile(abort.signal);
                if (validate && !kept.current!.validated) await validateFile();
            }
            patch({ finished: true });
        } catch (error) {
            if (error instanceof Stop) patch({ halt: { message: error.message, retry: error.retry } });
            else if (abort.signal.aborted) patch({ halt: { message: INTERRUPTED, retry: true } });
            else patch({ error });
        } finally {
            controller.current = null;
            patch({ busy: false, step: null, sent: null });
        }
    };

    return {
        state,
        /** Lève une erreur qui dit ce qui manque au formulaire, avant de rien créer. */
        start(asked: AddRequest) {
            const body = documentBody(asked.form);
            request.current = { ...asked, body };
            kept.current = null;
            keys.current = { create: new IntentKey(), send: crypto.randomUUID(), validate: crypto.randomUUID() };
            setState(IDLE);
            void execute();
        },
        retry() { void execute(); },
        interrupt() { controller.current?.abort(); },
        reset() {
            request.current = null;
            kept.current = null;
            setState(IDLE);
        },
    };
}
