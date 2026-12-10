import React, { useState } from 'react';
import { AcquisitionApi } from '../api/acquisition';
import { useSession } from '../auth/session';
import { STEP_LABEL, stepsOf, type AddForm, type AddStep } from '../core/addDocument';
import { formWithOriginal, type PaperOriginal } from '../core/paperScan';
import { can, canAnywhere } from '../core/policy';
import { AddDocumentFields, type PaperFields, type SetField } from './AddDocumentFields';
import { ErrorNotice, Modal, Notice, useResource } from './components';
import { FinishDialog } from './FinishDialog';
import { Icon } from './icons';
import { rememberDocumentType } from './lastDocumentType';
import { navigate } from './navigation';
import { UploadProgressBar } from './UploadProgressBar';
import { useAddDocument, type AddState } from './useAddDocument';
import { useLeaveWarning } from './useLeaveWarning';
import { useWorkspace } from './workspace';
import './AddDocument.css';

const emptyForm = (institutionId: string, departmentId: string): AddForm => ({
    reference: '', title: '', institutionId, departmentId, classificationNodeId: '', typeDocumentId: '', dossierId: '',
    confidentiality: 'INTERNE', origin: 'CREE', documentDate: '', description: '',
});

const PAPER_ORIGIN = 'NUMERISE';

/**
 * « Ajouter un document » : une seule fenêtre du fichier au document. On remplit l'essentiel, « Ajouter » crée le document,
 * envoie le fichier, attend son contrôle et le valide si la personne le peut. Si une étape échoue, « Réessayer » reprend là
 * où l'on s'est arrêté, sans recréer le document.
 */
export function AddDocumentDialog({ onClose, onChanged, pollMs, paper, into }: {
    onClose: () => void;
    /** Un document a été créé : la liste qui l'affiche se relit. */
    onChanged: () => void;
    pollMs?: number;
    /**
     * « Numériser un document papier » : la même fenêtre, pour la copie numérique d'un original papier. L'original (facultatif)
     * se cherche par son nom ; `original` l'impose quand on part de sa fiche.
     */
    paper?: { original?: PaperOriginal | null };
    /** Depuis la fiche d'un dossier : le document y est rangé d'avance (même institution, et même département s'il en a un). */
    into?: { dossierId: string; institutionId: string; departmentId: string | null };
}) {
    const { me, records, demo, epoch } = useSession();
    const { scope } = useWorkspace();
    const imposed = paper?.original ?? null;
    const blank = (): AddForm => {
        const place = into
            ? { institutionId: into.institutionId, departmentId: into.departmentId ?? scope.departmentId, dossierId: into.dossierId }
            : { institutionId: scope.institutionId, departmentId: scope.departmentId, dossierId: '' };
        const empty = { ...emptyForm(place.institutionId ?? '', place.departmentId ?? ''), dossierId: place.dossierId,
            origin: paper ? PAPER_ORIGIN : 'CREE' };
        return imposed ? formWithOriginal(empty, imposed, '') : empty;
    };
    const [form, setForm] = useState(blank);
    const [original, setOriginal] = useState<PaperOriginal | null>(imposed);
    const [text, setText] = useState(true);
    const [file, setFile] = useState<File | null>(null);
    const [validate, setValidate] = useState(true);
    const [asked, setAsked] = useState({ hasFile: false, validate: false, link: false, text: false });
    const [formError, setFormError] = useState<unknown>(null);
    const [finishing, setFinishing] = useState(false);
    const add = useAddDocument({ pollMs, onCreated: () => { rememberDocumentType(form.typeDocumentId); onChanged(); } });
    const { state } = add;
    useLeaveWarning(state.sent !== null);
    const target = { institutionId: form.institutionId || scope.institutionId, departmentId: form.departmentId || scope.departmentId };
    const mayValidate = can(me, 'FILE_VALIDATE_MASTER', target);
    const mayFinish = can(me, 'VERSION_SEAL', target) && can(me, 'DOCUMENT_CLOSE', target);
    // lire le texte d'un scan suppose le service d'extraction : on ne le propose que s'il est actif et permis
    const extractRight = !!paper && !demo && canAnywhere(me, 'ACQUISITION_EXTRACT');
    const capabilities = useResource(
        signal => extractRight ? new AcquisitionApi(records!.transport).capabilities(signal).catch(() => null) : Promise.resolve(null),
        'paper-capabilities:' + extractRight + ':' + epoch);
    const textAvailable = extractRight && !!capabilities.data?.extractionEnabled && !!capabilities.data.workerEnabled
        && can(me, 'ACQUISITION_EXTRACT', target);
    const paperFields: PaperFields | undefined = paper && {
        original, onOriginal: setOriginal, fixed: !!imposed, text, onText: setText, textAvailable,
        mayLink: canAnywhere(me, 'PHYSICALARCHIVES_MANAGE') && canAnywhere(me, 'PHYSICALARCHIVES_READ'),
    };
    const set: SetField = (field, value) => setForm(previous => ({ ...previous, [field]: value }));
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (state.busy) return;
        setFormError(null);
        const request = {
            form, file, validate: validate && mayValidate, originalId: original?.id ?? null,
            text: !!file && validate && mayValidate && textAvailable && text,
        };
        try {
            add.start(request);
            setAsked({ hasFile: !!file, validate: request.validate, link: !!original, text: request.text });
        } catch (error) {
            setFormError(error);
        }
    };
    const another = () => {
        add.reset();
        setForm(blank());
        setOriginal(imposed);
        setFile(null);
        setAsked({ hasFile: false, validate: false, link: false, text: false });
    };
    const open = (id: string) => {
        onClose();
        navigate('/app/documents/' + id);
    };
    const added = state.added;
    if (finishing && added) {
        const item = {
            documentId: added.id, reference: added.reference, title: added.title,
            createdAt: new Date().toISOString(), versionId: added.versionId, sealed: false,
        };
        return <FinishDialog item={item} onClose={() => setFinishing(false)} onDone={() => { onChanged(); open(added.id); }} />;
    }
    // tant que le document n'existe pas, la personne reste sur le formulaire, avec ce qui a été refusé
    if (!added && !state.busy) {
        const shown = formError ?? state.error;
        return <Modal title={paper ? 'Numériser un document papier' : 'Ajouter un document'}
            subtitle={paper ? 'Du papier au document numérique, en une fois.' : 'Du fichier au document, en une fois.'}
            onClose={onClose} wide>
            <form onSubmit={submit}>
                <div className="form-grid">
                    <AddDocumentFields form={form} set={set} file={file} onFile={setFile} validate={validate}
                        onValidate={setValidate} mayValidate={mayValidate} disabled={false} paper={paperFields} />
                </div>
                {!!shown && <ErrorNotice error={shown} />}
                <footer className="modal-footer">
                    <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>
                    <button type="submit" className="btn primary">
                        <Icon name="arrow" size={17} /> {paper ? 'Ajouter la copie numérique' : 'Ajouter'}</button>
                </footer>
            </form>
        </Modal>;
    }
    const stopped = !state.busy && !state.finished;
    const sending = state.step === 'SEND' && !!file && state.sent !== null && state.sent < file.size;
    const doneTitle = paper ? 'Document numérisé' : 'Document ajouté';
    const workTitle = paper ? 'Numériser un document papier' : 'Ajouter un document';
    return <Modal title={state.finished ? doneTitle : workTitle} onClose={onClose} locked={state.busy} saved wide>
        {added && <p className="add-what"><strong translate="no">{added.reference}</strong> <span translate="no">{added.title}</span></p>}
        <Steps steps={stepsOf(asked)} state={state} />
        {state.sent !== null && file && <UploadProgressBar sent={state.sent} total={file.size} />}
        {state.halt && <Notice tone="warning">{state.halt.message}</Notice>}
        {!!state.error && <ErrorNotice error={state.error} />}
        {state.finished && <Closing fileSent={asked.hasFile} validated={!!added?.fileValidated} />}
        {(state.linked || state.linkProblem != null || state.textAsked || state.textProblem != null) && <PaperOutcome state={state} />}
        <div className="modal-actions">
            {sending && <button type="button" className="btn secondary" onClick={add.interrupt}>Interrompre l’envoi</button>}
            {stopped && <button type="button" className="btn secondary" onClick={onClose}>Fermer</button>}
            {!state.busy && state.finished &&
                <button type="button" className="btn secondary" onClick={another}>
                    {paper ? 'Numériser un autre papier' : 'Ajouter un autre document'}</button>}
            {!state.busy && state.finished && added?.fileValidated && mayFinish &&
                <button type="button" className="btn warning" onClick={() => setFinishing(true)}>Terminer</button>}
            {stopped && (state.error != null || state.halt?.retry) &&
                <button type="button" className="btn primary" onClick={add.retry}>Réessayer</button>}
            {!state.busy && added &&
                <button type="button" className="btn primary" onClick={() => open(added.id)}>Ouvrir le document</button>}
        </div>
    </Modal>;
}

function StepMark({ done, failed, active }: { done: boolean; failed: boolean; active: boolean }) {
    if (done) return <Icon name="check" size={16} />;
    if (failed) return <Icon name="alert" size={16} />;
    return active ? <span className="spinner" /> : <span className="add-dot" />;
}

function Steps({ steps, state }: { steps: AddStep[]; state: AddState }) {
    const stopped = !state.busy && (state.error != null || state.halt !== null);
    const failing = stopped ? steps.find(step => !state.done.includes(step)) : undefined;
    // le lien avec l'original et la lecture du texte peuvent échouer sans rien arrêter
    const refused = (step: AddStep) => (step === 'LINK' && state.linkProblem != null) || (step === 'TEXT' && state.textProblem != null);
    return <ol className="add-steps">{steps.map(step => {
        const done = state.done.includes(step);
        const active = state.step === step;
        const failed = failing === step || refused(step);
        const kind = done ? 'is-done' : failed ? 'is-failed' : active ? 'is-active' : 'is-todo';
        return <li key={step} className={kind} aria-current={active ? 'step' : undefined}>
            <StepMark done={done} failed={failed} active={active} />
            <span>{STEP_LABEL[step]}</span>{' '}
            <span className="sr-only">{done ? ': terminé' : failed ? ': échec' : active ? ': en cours' : ': à faire'}</span>
        </li>;
    })}</ol>;
}

/** Ce qu'il reste à faire une fois le document ajouté. */
function Closing({ fileSent, validated }: { fileSent: boolean; validated: boolean }) {
    if (!fileSent) return <Notice>Aucun fichier pour l’instant. Ouvrez le document pour en ajouter un.</Notice>;
    if (!validated) return <Notice>Le fichier doit encore être validé avant de terminer le document.</Notice>;
    return <Notice>Le fichier est validé. Il ne reste qu’à terminer le document : il sera scellé et clos.</Notice>;
}

/** Ce que le papier ajoute à la fin : l'original est relié, la lecture du texte est lancée, ou ce qui n'a pas pu l'être. */
function PaperOutcome({ state }: { state: AddState }) {
    return <>
        {state.linked && <Notice>L’original papier est relié à ce document : la fiche de l’archive physique y renvoie.</Notice>}
        {state.linkProblem != null && <>
            <Notice tone="warning">
                Le document est créé, mais l’original papier n’a pas pu lui être relié.
                Reliez-le depuis la fiche de l’archive physique.
            </Notice>
            <ErrorNotice error={state.linkProblem} />
        </>}
        {state.textAsked &&
            <Notice>La lecture du texte est lancée : le document se retrouvera par son contenu quand elle sera finie.</Notice>}
        {state.textProblem != null && <>
            <Notice tone="warning">La lecture du texte n’a pas pu être demandée. Le document et son fichier sont bons.</Notice>
            <ErrorNotice error={state.textProblem} />
        </>}
    </>;
}
