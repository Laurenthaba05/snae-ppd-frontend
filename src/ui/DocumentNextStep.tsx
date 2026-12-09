import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { mainFile, nextStepOf, type NextAction, type NextRights } from '../core/documentNextStep';
import { fileIsReadable } from '../core/file-content';
import type { DocumentFile, DocumentLifecycle, RecordDocument } from '../core/types';
import { uuid } from '../core/validation';
import { ErrorNotice, useResource } from './components';
import { FileContentDialog } from './FileContentDialog';
import { FinishDialog } from './FinishDialog';
import { UploadDialog } from './RecordFiles';
import './DocumentPage.css';

const POLL_MS = 2500;
const POLL_LIMIT = 40;

interface Loaded {
    lifecycle: DocumentLifecycle | null;
    files: DocumentFile[];
}

/**
 * La prochaine étape du document, en tête de sa fiche : une phrase, un seul bouton pour avancer,
 * et le fichier à lire ou à télécharger.
 * Ajouter le fichier, le valider et terminer se font d'ici ; le détail des étapes reste dans « Fichiers & versions ».
 */
export function DocumentNextStep({ document, rights, canRead, goTo, onFilesChanged, onFinished }: {
    document: RecordDocument;
    rights: NextRights;
    /** La personne peut lire le contenu des fichiers. */
    canRead: boolean;
    goTo: (tab: string) => void;
    /** Un fichier a été ajouté ou validé : les onglets qui les listent se relisent. */
    onFilesChanged: () => void;
    /** Le document a été terminé (scellé et clos) : la fiche se relit. */
    onFinished: () => void;
}) {
    const { records, epoch } = useSession();
    const lifecycleQ = useResource<DocumentLifecycle | null>(
        signal => Promise.resolve().then(() => records!.lifecycle(document.id, signal)).catch(() => null),
        'next-lifecycle:' + document.id + ':' + epoch);
    const versionId = lifecycleQ.data?.version?.id ?? null;
    const filesQ = useResource<DocumentFile[]>(
        signal => versionId ? records!.files(versionId, signal) : Promise.resolve([]),
        'next-files:' + document.id + ':' + versionId + ':' + epoch);
    // pendant une relecture, la consigne reste affichée : elle ne clignote pas
    const loaded = useRef<Loaded | null>(null);
    if (lifecycleQ.data !== undefined && filesQ.data && !lifecycleQ.loading && !filesQ.loading)
        loaded.current = { lifecycle: lifecycleQ.data, files: filesQ.data };
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [dialog, setDialog] = useState<'upload' | 'finish' | { file: DocumentFile; preview: boolean } | null>(null);
    const keys = useRef<Record<string, string>>({});
    const reload = () => { lifecycleQ.refresh(); filesQ.refresh(); };
    const latestReload = useRef(reload);
    latestReload.current = reload;
    const step = loaded.current ? nextStepOf(loaded.current.lifecycle, loaded.current.files, rights) : null;
    // le contrôle antivirus se fait en quelques secondes : la page se relit seule, sans durer indéfiniment
    const action = step?.action ?? null;
    const ticks = useRef(0);
    useEffect(() => {
        ticks.current = 0;
        if (action !== 'REFRESH') return;
        const timer = setInterval(() => {
            ticks.current += 1;
            if (ticks.current > POLL_LIMIT) clearInterval(timer);
            else latestReload.current();
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [action]);
    if (!loaded.current || !step) return null;
    const { lifecycle, files } = loaded.current;
    const main = canRead ? mainFile(files, fileIsReadable) : null;
    const validate = async (fileId: string) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await records!.command('/files/' + uuid(fileId) + '/validate-master', {}, keys.current[fileId] ??= crypto.randomUUID());
            reload();
            onFilesChanged();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };
    const act = (what: NextAction) => {
        if (what === 'ADD_FILE') setDialog('upload');
        else if (what === 'FINISH') setDialog('finish');
        else if (what === 'VALIDATE_FILE' && step.fileId) void validate(step.fileId);
        else if (what === 'REFRESH') reload();
        else if (what === 'SHOW_FILES') goTo('files');
        else if (what === 'SHOW_RETENTION') goTo('preservation');
    };
    const primary = step.action === 'ADD_FILE' || step.action === 'VALIDATE_FILE' || step.action === 'FINISH';
    const finishItem = {
        documentId: document.id, reference: document.reference, title: document.title, createdAt: document.createdAt ?? '',
        versionId, sealed: lifecycle?.version?.sealed === true,
    };
    return <section className={'next-step ' + step.tone} aria-label="Prochaine étape">
        <div className="next-step-text" role="status">
            <strong>{step.title}</strong>
            <p>{step.text}</p>
            {step.note && <p>{step.note}</p>}
        </div>
        <div className="next-step-actions">
            {step.action && <button type="button" className={'btn ' + (primary ? 'primary' : 'secondary')} disabled={busy}
                onClick={() => act(step.action!)}>{busy ? 'Validation…' : step.label}</button>}
            {main && <>
                <button type="button" className="btn secondary" onClick={() => setDialog({ file: main, preview: true })}>Consulter</button>
                <button type="button" className="btn secondary"
                    onClick={() => setDialog({ file: main, preview: false })}>Télécharger</button>
            </>}
        </div>
        {Boolean(error) && <div className="next-step-error"><ErrorNotice error={error} /></div>}
        {dialog === 'upload' && versionId && <UploadDialog versionId={versionId} defaultRole="MAITRE_CONSERVATION"
            onClose={() => { setDialog(null); reload(); onFilesChanged(); }} onSuccess={() => { reload(); onFilesChanged(); }} />}
        {dialog === 'finish' && <FinishDialog item={finishItem} onClose={() => setDialog(null)}
            onDone={() => { setDialog(null); reload(); onFinished(); }} />}
        {dialog && typeof dialog === 'object' && <FileContentDialog file={dialog.file} preview={dialog.preview}
            documentTitle={document.title} onClose={() => setDialog(null)} />}
    </section>;
}
