import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import {
    CONFIDENTIALITY_LEVELS, changedFields, confidentialityText, correctionBody, correctionFieldText, draftOf, lockOf, loweringForbidden,
    type CorrectionDraft, type CorrectionField, type CorrectionSituation
} from '../core/documentCorrection';
import type { ConfidentialityLevel, RecordDocument } from '../core/types';
import { IntentKey } from '../core/validation';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';
import { classificationLabel, usableClassification } from './DocumentClassification';
import { ReferencePicker } from './ReferencePicker';

/** « Corriger la saisie » : réparer une erreur faite à la création d'un document, motif à l'appui. */
export function DocumentCorrectionButton({ documentId, onChanged }: { documentId: string; onChanged: () => void }) {
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="btn secondary" onClick={() => setOpen(true)}>Corriger la saisie</button>
        {open && <DocumentCorrectionDialog documentId={documentId} onClose={() => setOpen(false)} onChanged={onChanged}/>}
    </>;
}

function DocumentCorrectionDialog({ documentId, onClose, onChanged }: { documentId: string; onClose: () => void; onChanged: () => void }) {
    const { records, epoch } = useSession();
    const [busy, setBusy] = useState(false);
    const q = useResource(
        signal => Promise.all([records!.document(documentId, signal), records!.corrections(documentId, signal)]),
        'document-correction:' + documentId + ':' + epoch
    );
    return <Modal title="Corriger la saisie" subtitle="Chaque changement reste visible dans l’historique de la fiche."
        onClose={onClose} locked={busy} wide>
        {q.loading ? <Busy/> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : q.data &&
            <CorrectionForm key={q.data[0].versionLock} document={q.data[0]} situation={q.data[1]} busy={busy} setBusy={setBusy}
                onClose={onClose} onChanged={onChanged}/>}
    </Modal>;
}

function CorrectionForm({ document, situation, busy, setBusy, onClose, onChanged }: {
    document: RecordDocument;
    situation: CorrectionSituation;
    busy: boolean;
    setBusy: (value: boolean) => void;
    onClose: () => void;
    onChanged: () => void;
}) {
    const { records } = useSession();
    const [draft, setDraft] = useState<CorrectionDraft>(() => draftOf(document));
    const [reason, setReason] = useState('');
    const [error, setError] = useState<unknown>(null);
    const intent = useRef(new IntentKey());
    const changes = changedFields(document, draft);
    const ready = changes.length > 0 && !!draft.reference.trim() && !!draft.title.trim() && !!reason.trim();
    const set = (values: Partial<CorrectionDraft>) => setDraft(current => ({ ...current, ...values }));

    if (!situation.allowed || situation.blockers.length > 0) return <>
        <Notice tone="warning">
            {situation.allowed
                ? situation.blockers.map(blocker => <p key={blocker.code}>{blocker.message}</p>)
                : <p>Vous n’avez pas l’habilitation de corriger la saisie de ce document.</p>}
        </Notice>
        <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose}>Fermer</button></footer>
    </>;

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError(null);
        const body = correctionBody(document, draft, reason);
        try {
            await records!.correctDocument(document.id, body, intent.current.forRequest('POST', document.id + '/corrections', body));
            onChanged();
            onClose();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };

    return <form onSubmit={submit}>
        <fieldset disabled={busy} className="form-grid">
            <CorrectionFields document={document} situation={situation} draft={draft} busy={busy} set={set}/>
            <Field label="Motif de la correction" wide>
                <textarea value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000}/>
            </Field>
        </fieldset>
        <p className="subtle" role="status">
            {changes.length
                ? <>Sera modifié : {changes.map((field, index) =>
                    <strong key={field}>{index > 0 && ', '}{correctionFieldText(field)}</strong>)}</>
                : 'Rien n’est encore modifié.'}
        </p>
        {error ? <ErrorNotice error={error}/> : null}
        <footer className="modal-footer">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
            <button type="submit" className="btn primary" disabled={busy || !ready}>Enregistrer la correction</button>
        </footer>
    </form>;
}

function CorrectionFields({ document, situation, draft, busy, set }: {
    document: RecordDocument;
    situation: CorrectionSituation;
    draft: CorrectionDraft;
    busy: boolean;
    set: (values: Partial<CorrectionDraft>) => void;
}) {
    const { records, classification, epoch } = useSession();
    const institutionId = document.institutionId;
    const types = useResource(signal => records!.documentTypes(signal), 'correction-types:' + epoch);
    const nodes = useResource(signal => classification!.nodes(institutionId, signal), 'correction-nodes:' + institutionId + ':' + epoch);
    const locked = (field: CorrectionField) => lockOf(situation, field);
    const usable = (nodes.data ?? []).filter(node => node.id === draft.classificationNodeId || usableClassification(node, institutionId));
    return <>
        <Field label="Référence">
            <input value={draft.reference} onChange={e => set({ reference: e.target.value })} required maxLength={150}
                disabled={!!locked('REFERENCE')}/>
        </Field>
        <Field label="Date du document" hint={locked('DOCUMENT_DATE') ?? undefined}>
            <input type="date" value={draft.documentDate} onChange={e => set({ documentDate: e.target.value })}
                disabled={!!locked('DOCUMENT_DATE')}/>
        </Field>
        <Field label="Titre" wide>
            <input value={draft.title} onChange={e => set({ title: e.target.value })} required maxLength={500}
                disabled={!!locked('TITLE')}/>
        </Field>
        <Field label="Type de document" hint={locked('TYPE') ?? undefined}>
            <select value={draft.typeDocumentId} onChange={e => set({ typeDocumentId: e.target.value })}
                disabled={!!locked('TYPE') || types.loading}>
                {(types.data ?? []).filter(type => type.status === 'ACTIF' || type.id === draft.typeDocumentId)
                    .map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select>
        </Field>
        <Field label="Confidentialité" hint={situation.mayDeclassify ? undefined : 'Abaisser le niveau demande une habilitation à part.'}>
            <select value={draft.confidentiality} onChange={e => set({ confidentiality: e.target.value as ConfidentialityLevel })}
                disabled={!!locked('CONFIDENTIALITY')}>
                {CONFIDENTIALITY_LEVELS.map(level => <option key={level} value={level}
                    disabled={loweringForbidden(document.confidentiality, level, situation.mayDeclassify)}>
                    {confidentialityText(level)}
                </option>)}
            </select>
        </Field>
        <Field label="Département" hint={locked('DEPARTMENT') ?? 'Changer de département retire le dossier choisi.'}>
            <ReferencePicker kind="departments" label="Sélectionner un département" value={draft.departmentId} scope={{ institutionId }}
                disabled={busy || !!locked('DEPARTMENT')} onChange={departmentId => set({ departmentId, dossierId: '' })} nullable/>
        </Field>
        <Field label="Rubrique de classement" hint={locked('CLASSIFICATION') ?? undefined}>
            {nodes.error ? <ErrorNotice error={nodes.error} onRetry={nodes.refresh}/> :
                <select value={draft.classificationNodeId} onChange={e => set({ classificationNodeId: e.target.value })}
                    disabled={!!locked('CLASSIFICATION') || nodes.loading}>
                    <option value="">Aucune</option>
                    {usable.map(node => <option key={node.id} value={node.id}>{classificationLabel(node)}</option>)}
                </select>}
        </Field>
        <ArchiveRecordPicker kind="dossiers" institution={institutionId} department={draft.departmentId || null}
            value={draft.dossierId || null} disabled={busy || !!locked('DOSSIER')}
            onChange={dossierId => set({ dossierId: dossierId ?? '' })}/>
        {locked('DOSSIER') && <p className="subtle span2">{locked('DOSSIER')}</p>}
    </>;
}
