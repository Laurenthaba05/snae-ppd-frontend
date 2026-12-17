import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import {
    STRENGTH_SHORT, batchReport, confirmButtonLabel, confirmTypesBody, veryClearIds, type BatchReport, type PendingTypeProposals,
} from '../core/typeProposal';
import { documentPath } from '../core/myWork';
import { Busy, Empty, ErrorNotice, Modal, Notice, useResource } from './components';
import { navigate } from './navigation';
import { useWorkspace } from './workspace';

/**
 * Confirmer d'un coup les types que la lecture du texte propose : la liste de « Types à confirmer », avec une case par document.
 * Rien n'est coché d'avance. Chaque document est décidé seul, comme sur sa fiche : un refus (texte changé, document scellé…)
 * est dit en clair et n'empêche pas les autres.
 */
export function ConfirmTypesDialog({ onClose, onConfirmed }: { onClose: () => void; onConfirmed: () => void }) {
    const { records, epoch } = useSession();
    const { scope } = useWorkspace();
    const pending = useResource<PendingTypeProposals>(
        signal => records!.pendingTypeProposals(scope, signal),
        `confirm-types:${[epoch, scope.institutionId, scope.departmentId].join(':')}`);
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [report, setReport] = useState<BatchReport | null>(null);
    // la même clé tant que la même sélection est renvoyée : un nouvel essai ne rejoue pas ce qui a abouti
    const attempt = useRef({ signature: '', key: '' });
    const items = pending.data?.items ?? [];
    const toggle = (id: string) => setSelected(previous => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
    });
    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            const body = confirmTypesBody(items, selected);
            const signature = JSON.stringify(body);
            if (attempt.current.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
            const done = await records!.confirmTypes(body, attempt.current.key);
            setReport(batchReport(done, new Map(items.map(item => [item.documentId, item.title]))));
            setSelected(new Set());
            if (done.confirmed > 0) onConfirmed();
            pending.refresh();
        } catch (e) {
            setError(e);
        } finally {
            setBusy(false);
        }
    };
    const count = selected.size;
    return <Modal title="Confirmer plusieurs types" wide locked={busy}
        subtitle="Cochez les documents dont le type proposé est juste. Les autres se vérifient sur leur fiche." onClose={onClose}>
        {pending.loading && !pending.data ? <Busy label="Recherche des types à confirmer…" />
            : pending.error ? <ErrorNotice error={pending.error} onRetry={pending.refresh} /> : null}
        {report && <Notice tone={report.warn ? 'warning' : 'info'}>
            <strong role="status">{report.summary}</strong>
            {report.refusals.map(refusal => <p key={refusal.id}>
                <span translate="no">{refusal.title}</span>{' : '}{refusal.reason}
            </p>)}
        </Notice>}
        {pending.data && items.length === 0
            ? <Empty title="Aucun type à confirmer" description="Rien ne vous attend ici pour le moment." icon="check" />
            : items.length > 0 && <>
                <p className="mw-batch-tools">
                    <button type="button" className="btn small secondary" disabled={busy}
                        onClick={() => setSelected(new Set(veryClearIds(items)))}>Cocher les propositions très nettes</button>
                    <button type="button" className="btn small secondary" disabled={busy || count === 0}
                        onClick={() => setSelected(new Set())}>Tout décocher</button>
                </p>
                <div className="table-scroll"><table className="mw-batch">
                    <thead><tr><th><span className="sr-only">Choisir</span></th><th>Document</th><th>Type actuel</th>
                        <th>Type proposé</th><th>Fiabilité</th></tr></thead>
                    <tbody>{items.map(item => <tr key={item.documentId}>
                        <td><input type="checkbox" aria-label={`Choisir ${item.title}`} checked={selected.has(item.documentId)}
                            disabled={busy} onChange={() => toggle(item.documentId)} /></td>
                        <td>
                            <button type="button" className="text-link" translate="no"
                                onClick={() => navigate(documentPath(item.documentId, false))}>{item.title}</button>
                            <small className="cell-sub" translate="no">{item.reference}</small>
                        </td>
                        <td translate="no">{item.currentType.label}</td>
                        <td translate="no"><strong>{item.suggested.label}</strong></td>
                        <td>{STRENGTH_SHORT[item.strength]}</td>
                    </tr>)}</tbody></table></div>
                {(pending.data?.total ?? 0) > items.length &&
                    <p className="mw-more">Seuls les plus récents sont listés ; les autres viendront après ceux-ci.</p>}
            </>}
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-footer">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Fermer</button>
            <button type="button" className="btn primary" disabled={busy || count === 0} onClick={() => void confirm()}>
                {busy ? 'Confirmation en cours…' : confirmButtonLabel(count)}
            </button>
        </div>
    </Modal>;
}
