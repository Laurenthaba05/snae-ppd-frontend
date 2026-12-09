import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { uuid } from '../core/validation';
import { ErrorNotice, Modal, Notice } from './components';
import { useFilingStep, type Filing } from './Filing';

/** Clore depuis la fiche un document qui n'est pas classé : la question d'abord, la clôture ensuite. */
export function CloseDocumentDialog({ documentId, filing, onClose, onDone }: {
    documentId: string; filing: Filing;
    /** `classified` : le classement a été enregistré alors que la clôture n'a pas abouti */
    onClose: (classified: boolean) => void; onDone: () => void;
}) {
    const { records } = useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const step = useFilingStep(documentId, filing, busy);
    const key = useRef(crypto.randomUUID());
    const close = async () => {
        if (busy || !step.ready) return;
        setBusy(true);
        setError(null);
        try {
            await step.record();
            await records!.command('/documents/' + uuid(documentId) + '/close', {}, key.current);
            onDone();
        } catch (e) {
            setError(e);
            setBusy(false);
        }
    };
    return <Modal title="Clore le document" onClose={() => onClose(step.recorded)} locked={busy}>
        {step.question}
        <Notice tone="warning">Une fois clos, le document ne se modifie plus.</Notice>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={() => onClose(step.recorded)}>Annuler</button>
            <button type="button" className="btn warning" disabled={busy || !step.ready} onClick={close}>
                {busy ? 'En cours…' : 'Clore'}
            </button>
        </div>
    </Modal>;
}
