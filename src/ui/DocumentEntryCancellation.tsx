import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import type { CorrectionSituation } from '../core/documentCorrection';
import type { RecordDocument } from '../core/types';
import { IntentKey } from '../core/validation';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';

/** « Annuler la saisie » : retirer des listes un brouillon créé par erreur, sans rien effacer. */
export function CancelEntryButton({ documentId, onChanged }: { documentId: string; onChanged: () => void }) {
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="btn secondary" onClick={() => setOpen(true)}>Annuler la saisie</button>
        {open && <CancelEntryDialog documentId={documentId} onClose={() => setOpen(false)} onChanged={onChanged}/>}
    </>;
}

function CancelEntryDialog({ documentId, onClose, onChanged }: { documentId: string; onClose: () => void; onChanged: () => void }) {
    const { records, epoch } = useSession();
    const [busy, setBusy] = useState(false);
    const q = useResource(
        signal => Promise.all([records!.document(documentId, signal), records!.corrections(documentId, signal)]),
        'document-cancellation:' + documentId + ':' + epoch
    );
    return <Modal title="Annuler la saisie de ce document" onClose={onClose} locked={busy}>
        {q.loading ? <Busy/> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : q.data &&
            <CancellationForm document={q.data[0]} situation={q.data[1]} busy={busy} setBusy={setBusy}
                onClose={onClose} onChanged={onChanged}/>}
    </Modal>;
}

function CancellationForm({ document, situation, busy, setBusy, onClose, onChanged }: {
    document: RecordDocument;
    situation: CorrectionSituation;
    busy: boolean;
    setBusy: (value: boolean) => void;
    onClose: () => void;
    onChanged: () => void;
}) {
    const { records } = useSession();
    const [reason, setReason] = useState('');
    const [error, setError] = useState<unknown>(null);
    const intent = useRef(new IntentKey());

    if (!situation.allowed || situation.cancellationBlockers.length > 0) return <>
        <Notice tone="warning">
            {situation.allowed
                ? situation.cancellationBlockers.map(blocker => <p key={blocker.code}>{blocker.message}</p>)
                : <p>Vous n’avez pas l’habilitation d’annuler la saisie de ce document.</p>}
        </Notice>
        <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose}>Fermer</button></footer>
    </>;

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!reason.trim() || busy) return;
        setBusy(true);
        setError(null);
        const key = intent.current.forRequest('POST', document.id + '/cancel-entry', { reason: reason.trim() });
        try {
            await records!.cancelEntry(document.id, document.versionLock, reason.trim(), key);
            onChanged();
            onClose();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };

    return <form onSubmit={submit}>
        <Notice tone="warning">
            <p>Le document <strong>{document.reference}</strong> sortira des listes et ne pourra plus être modifié.</p>
            <p>Rien n’est effacé, et sa référence reste prise. Cette annulation ne se défait pas.</p>
        </Notice>
        <fieldset disabled={busy} className="form-grid">
            <Field label="Motif de l’annulation" wide>
                <textarea value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000}/>
            </Field>
        </fieldset>
        {error ? <ErrorNotice error={error}/> : null}
        <footer className="modal-footer">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Fermer</button>
            <button type="submit" className="btn primary" disabled={busy || !reason.trim()}>Confirmer l’annulation</button>
        </footer>
    </form>;
}
