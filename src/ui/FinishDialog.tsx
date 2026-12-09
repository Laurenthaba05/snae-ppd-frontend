import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import type { WorkItem } from '../core/myWork';
import { uuid } from '../core/validation';
import { Busy, ErrorNotice, Modal, Notice, useResource } from './components';
import { useFilingReader, useFilingStep, type Filing } from './Filing';

/**
 * « Terminer » : classer si le document ne l'est pas, sceller puis clore, avec une seule confirmation.
 * Le classement passe en premier : s'il est refusé, rien n'est encore figé. Un nouvel essai ne refait pas ce qui a abouti.
 */
export function FinishDialog({ item, onClose, onDone }: { item: WorkItem; onClose: () => void; onDone: () => void }) {
    const { records, epoch } = useSession();
    const readFiling = useFilingReader();
    const filing = useResource<Filing>(
        signal => readFiling(item.documentId, signal), `finish-filing:${item.documentId}:${epoch}`);
    const [sealed, setSealed] = useState(item.sealed);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const step = useFilingStep(item.documentId, filing.data, busy);
    // les mêmes clés d'un essai à l'autre : un nouvel envoi ne rejoue pas ce qui a déjà abouti
    const keys = useRef({ seal: crypto.randomUUID(), close: crypto.randomUUID() });
    const finish = async () => {
        if (busy || !step.ready) return;
        setBusy(true);
        setError(null);
        try {
            await step.record();
            if (!sealed && item.versionId) {
                await records!.command('/versions/' + uuid(item.versionId) + '/seal', {}, keys.current.seal);
                setSealed(true);
            }
            await records!.command('/documents/' + uuid(item.documentId) + '/close', {}, keys.current.close);
            onDone();
        } catch (e) {
            setError(e);
            setBusy(false);
        }
    };
    return <Modal title="Terminer le document" subtitle={item.reference + ' — ' + item.title} onClose={onClose} locked={busy}>
        {filing.loading ? <Busy label="Lecture du document…" />
            : filing.error ? <ErrorNotice error={filing.error} onRetry={filing.refresh} /> : null}
        {step.question}
        <Notice tone="warning">Le fichier sera scellé et le document clos : ils ne se modifieront plus.</Notice>
        {!!error && sealed && !item.sealed &&
            <Notice>Le fichier est scellé, mais la clôture n’a pas abouti. Vous pouvez réessayer.</Notice>}
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
            <button type="button" className="btn warning" disabled={busy || !step.ready} onClick={finish}>
                {busy ? 'En cours…' : 'Terminer'}
            </button>
        </div>
    </Modal>;
}
