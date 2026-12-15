import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { stepsOf, type AddForm } from '../core/addDocument';
import { can } from '../core/policy';
import { finishLabel, numberedReference, runOutcome } from '../core/scanSeries';
import { AddSteps } from './AddSteps';
import { ErrorNotice, Notice } from './components';
import { FinishDialog } from './FinishDialog';
import { rememberDocumentType } from './lastDocumentType';
import { navigate } from './navigation';
import { UploadProgressBar } from './UploadProgressBar';
import { useAddDocument, type AddedDocument } from './useAddDocument';
import { useLeaveWarning } from './useLeaveWarning';
import { useWorkspace } from './workspace';
import './ScanSeries.css';

/** Un document à créer : son titre et le fichier qui le compose (un scan, ou la série assemblée). */
export interface RunDocument {
    title: string;
    file: File;
}

/** Ce qu'une ligne a fini : le document créé (avec ou sans son fichier) ou rien, et si la personne l'a laissé de côté. */
interface Settled {
    added: AddedDocument | null;
    finished: boolean;
}

interface RunOptions {
    form: AddForm;
    validate: boolean;
    text: boolean;
    originalId: string | null;
    pollMs?: number;
}

/**
 * Une ligne du déroulé : un document, avec ses étapes. Elle ne démarre que lorsque c'est son tour, pour que le document précédent
 * existe déjà quand on demande la référence suivante.
 */
function RunRow({ document, index, active, canEdit, options, nextReference, onSettled, onEdit }: {
    document: RunDocument;
    index: number;
    active: boolean;
    /** Rien n'est encore créé dans tout le déroulé : on peut revenir corriger le formulaire. */
    canEdit: boolean;
    options: RunOptions;
    nextReference: (index: number) => Promise<string>;
    onSettled: (index: number, settled: Settled) => void;
    onEdit: () => void;
}) {
    const { form, validate, text, originalId, pollMs } = options;
    const add = useAddDocument({ pollMs, onCreated: () => rememberDocumentType(form.typeDocumentId) });
    const { state } = add;
    const started = useRef(false);
    const [problem, setProblem] = useState<unknown>(null);
    const [skipped, setSkipped] = useState(false);
    useEffect(() => {
        if (!active || started.current) return;
        started.current = true;
        void (async () => {
            try {
                const reference = await nextReference(index);
                add.start({ form: { ...form, title: document.title, reference }, file: document.file, validate,
                    originalId: index === 0 ? originalId : null, text: text && validate });
            } catch (error) {
                setProblem(error);
            }
        })();
        // seul le passage à « c'est mon tour » compte : le reste est lu à ce moment-là
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active]);
    useEffect(() => {
        if (state.finished) onSettled(index, { added: state.added, finished: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.finished]);
    const begun = state.busy || state.added !== null || state.error != null || state.halt !== null;
    const stopped = begun && !state.busy && !state.finished && !skipped;
    const sending = state.step === 'SEND' && state.sent !== null && state.sent < document.file.size;
    const skip = () => { setSkipped(true); onSettled(index, { added: state.added, finished: false }); };
    const shown = problem ?? state.error;
    return <li className={active || state.finished || skipped ? undefined : 'is-waiting'}>
        <h3>{document.title}{state.added && <small translate="no">{state.added.reference}</small>}</h3>
        {!active && !state.finished && !skipped && <p>En attente : ce document sera ajouté après le précédent.</p>}
        {begun && <AddSteps state={state}
            steps={stepsOf({ hasFile: true, validate, link: !!originalId && index === 0, text: text && validate })} />}
        {state.sent !== null && <UploadProgressBar sent={state.sent} total={document.file.size} />}
        {state.halt && <Notice tone="warning">{state.halt.message}</Notice>}
        {!!shown && <ErrorNotice error={shown} />}
        {skipped && <Notice>{state.added
            ? 'Ce document a été laissé de côté. Il est créé sans fichier : ouvrez-le pour en déposer un.'
            : 'Ce document a été laissé de côté.'}</Notice>}
        <div className="modal-actions">
            {sending && <button type="button" className="btn secondary" onClick={add.interrupt}>Interrompre l’envoi</button>}
            {stopped && (state.error != null || state.halt?.retry) &&
                <button type="button" className="btn primary" onClick={add.retry}>Réessayer</button>}
            {canEdit && (stopped || problem != null) && !state.added &&
                <button type="button" className="btn secondary" onClick={onEdit}>Corriger le formulaire</button>}
            {(stopped || (problem != null && !state.added)) &&
                <button type="button" className="btn secondary" onClick={skip}>Passer ce document</button>}
            {!state.busy && state.added &&
                <button type="button" className="btn secondary"
                    onClick={() => navigate('/app/documents/' + state.added!.id)}>Ouvrir</button>}
        </div>
    </li>;
}

/**
 * Le déroulé du rangement d'une série : chaque document est ajouté à son tour (création, envoi, antivirus, validation), puis la personne
 * peut les terminer d'un geste (sceller et clore) ou ouvrir le dossier. Une ligne qui s'arrête se réessaie ou se laisse de côté sans
 * bloquer les suivantes.
 */
export function ScanSeriesRun({ documents, options, onAnother, onEdit }: {
    documents: RunDocument[];
    options: RunOptions;
    onAnother: () => void;
    /** Revenir au formulaire : proposé tant qu'aucun document n'est créé. */
    onEdit: () => void;
}) {
    const { me, codification } = useSession();
    const { scope } = useWorkspace();
    const { form } = options;
    const [settled, setSettled] = useState<Array<Settled | undefined>>([]);
    const [queue, setQueue] = useState<number[] | null>(null);
    const [done, setDone] = useState<number[]>([]);
    const used = useRef(new Set([form.reference]));
    // le document dont c'est le tour : le premier qui n'est ni fini ni laissé de côté
    const running = documents.findIndex((_, index) => !settled[index]);
    const allSettled = running === -1;
    useLeaveWarning(!allSettled);
    // le modèle de codification propose la référence suivante ; sans modèle, la référence de base est numérotée
    const nextReference = async (index: number) => {
        if (index === 0) return form.reference;
        try {
            const proposal = await codification?.proposal('DOCUMENT', form.institutionId, form.dossierId || null,
                form.classificationNodeId || null, undefined, form.departmentId || null);
            if (proposal && !used.current.has(proposal.code)) { used.current.add(proposal.code); return proposal.code; }
        } catch { /* pas de modèle de codification : on numérote */ }
        const numbered = numberedReference(form.reference, index + 1);
        used.current.add(numbered);
        return numbered;
    };
    const onSettled = (index: number, entry: Settled) => setSettled(previous => {
        const next = [...previous];
        while (next.length < documents.length) next.push(undefined);
        next[index] = entry;
        return next;
    });
    const target = { institutionId: form.institutionId || scope.institutionId, departmentId: form.departmentId || scope.departmentId };
    const mayFinish = can(me, 'VERSION_SEAL', target) && can(me, 'DOCUMENT_CLOSE', target);
    const added = settled.map((entry, index) => ({ entry, index })).filter(item => item.entry?.added);
    const completed = settled.filter(entry => entry?.finished).length;
    const finishable = added.filter(item => item.entry!.added!.fileValidated && !done.includes(item.index)).map(item => item.index);
    const finishing = queue?.[0] ?? null;
    const toFinish = finishing === null ? null : settled[finishing]!.added!;
    const finishNext = () => {
        setDone(previous => [...previous, finishing!]);
        setQueue(previous => previous && previous.length > 1 ? previous.slice(1) : null);
    };
    return <>
        <ol className="series-run">{documents.map((document, index) =>
            <RunRow key={index} document={document} index={index} active={index === running || !!settled[index]}
                canEdit={!settled.some(entry => entry?.added)} onEdit={onEdit}
                options={options} nextReference={nextReference} onSettled={onSettled} />)}</ol>
        {allSettled && <div className="series-end">
            <Notice>{runOutcome(completed, documents.length)}</Notice>
            {added.length > 0 && finishable.length === 0 && done.length > 0 &&
                <Notice>Les documents sont scellés et clos : ils ne se modifient plus.</Notice>}
            <div className="modal-actions">
                {mayFinish && finishable.length > 0 &&
                    <button type="button" className="btn warning" onClick={() => setQueue(finishable)}>
                        {finishLabel(finishable.length)}</button>}
                {form.dossierId && <button type="button" className="btn secondary"
                    onClick={() => navigate('/app/dossiers/' + form.dossierId)}>Ouvrir le dossier</button>}
                <button type="button" className="btn secondary" onClick={onAnother}>Scanner une autre série</button>
            </div>
        </div>}
        {toFinish && <FinishDialog onClose={() => setQueue(null)} onDone={finishNext} item={{
            documentId: toFinish.id, reference: toFinish.reference, title: toFinish.title, createdAt: new Date().toISOString(),
            versionId: toFinish.versionId, sealed: false }} />}
    </>;
}
