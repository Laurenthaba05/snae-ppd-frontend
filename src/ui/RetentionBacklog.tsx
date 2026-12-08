import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { can } from '../core/policy';
import { backlogReason, reasonCounts, recalculationSummary, type BacklogItem } from '../core/retentionBacklog';
import { Busy, Empty, ErrorNotice, Notice, Pagination, formatDate, useResource } from './components';
import { EntityName } from './names';
import { navigate } from './navigation';

const PAGE_SIZE = 20;

/** Les documents clos qui n'ont pas d'échéance de conservation, avec le motif et ce qu'il faut faire. */
export function RetentionBacklogPanel({ institutionId, departmentId }: { institutionId: string; departmentId?: string | null }) {
    // changer de périmètre repart de la première page, sans filtre
    return <Backlog key={institutionId + ':' + departmentId} institutionId={institutionId} departmentId={departmentId}/>;
}

function Backlog({ institutionId, departmentId }: { institutionId: string; departmentId?: string | null }) {
    const { me, retention, epoch } = useSession();
    const [reason, setReason] = useState('');
    const [page, setPage] = useState(0);
    const [busy, setBusy] = useState(false);
    const [outcome, setOutcome] = useState<string[]>([]);
    const [error, setError] = useState<unknown>(null);
    const params = { institutionId, departmentId, ...(reason ? { reason } : {}), page, size: PAGE_SIZE };
    const q = useResource(signal => retention!.backlog(params, signal), JSON.stringify(['retention-backlog', params, epoch]));
    const counts = reasonCounts(q.data?.byReason ?? {});
    const total = counts.reduce((sum, entry) => sum + entry.count, 0);

    const recalculate = async () => {
        setBusy(true);
        setError(null);
        setOutcome([]);
        try {
            const result = await retention!.recalculateBacklog(institutionId, departmentId, crypto.randomUUID());
            setOutcome(recalculationSummary(result));
            q.refresh();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };
    const choose = (next: string) => { setReason(next); setPage(0); };

    return <section className="panel" aria-label="Documents sans échéance">
        <div className="section-heading">
            <h3>Documents sans échéance</h3>
            {can(me, 'RETENTION_SCHEDULE', { institutionId, departmentId }) &&
                <button type="button" className="btn small secondary" disabled={busy} onClick={recalculate}>
                    {busy ? 'Calcul en cours…' : 'Calculer maintenant'}
                </button>}
        </div>
        <div className="panel-padding">
            <Notice>
                Les échéances sont calculées à la clôture d’un document, puis rattrapées automatiquement. Voici les documents clos
                pour lesquels le calcul n’a pas abouti.
            </Notice>
            {outcome.length > 0 && <Notice tone="success">
                {outcome.map((part, index) => <span key={part}>{index > 0 && ' · '}{part}</span>)}
            </Notice>}
            {error ? <ErrorNotice error={error}/> : null}
        </div>
        {q.loading ? <Busy/> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : total === 0
            ? <Empty title="Aucun document sans échéance" description="Tous les documents clos de ce périmètre ont leur échéance."/>
            : <>
                <div className="table-actions panel-padding" role="group" aria-label="Filtrer par motif">
                    {[{ reason: '', count: total }, ...counts].map(entry => <button type="button" key={entry.reason}
                        className={'btn small ' + (reason === entry.reason ? 'primary' : 'secondary')}
                        aria-pressed={reason === entry.reason} onClick={() => choose(entry.reason)}>
                        {entry.reason ? backlogReason(entry.reason).label : 'Tous les motifs'} ({entry.count})
                    </button>)}
                </div>
                <BacklogTable items={q.data?.items ?? []}/>
                <Pagination page={page} count={q.data?.items.length ?? 0} onChange={setPage}
                    hasMore={(page + 1) * PAGE_SIZE < (q.data?.total ?? 0)}/>
            </>}
    </section>;
}

function BacklogTable({ items }: { items: BacklogItem[] }) {
    return <div className="table-scroll"><table>
        <thead><tr><th>Document</th><th>Département</th><th>Clos le</th><th>Motif</th><th>Que faire</th></tr></thead>
        <tbody>{items.map(item => {
            const text = backlogReason(item.reason);
            return <tr key={item.documentId}>
                <td>
                    <button type="button" className="text-link" onClick={() => navigate('/app/documents/' + item.documentId)}>
                        {item.reference}
                    </button>
                    <div className="subtle">{item.title}</div>
                </td>
                <td><EntityName kind="departments" id={item.departmentId} fallback="—"/></td>
                <td>{formatDate(item.closedAt)}</td>
                <td>{text.label}</td>
                <td>{text.advice}</td>
            </tr>;
        })}</tbody>
    </table></div>;
}
