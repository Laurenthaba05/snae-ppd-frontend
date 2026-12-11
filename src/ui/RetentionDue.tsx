import React, { useState } from 'react';
import { Badge, Busy, Empty, ErrorNotice, formatDate } from './components';
import { RefreshDueButton } from './RetentionRefresh';
import { ResourceDetailsButton } from './ResourceDetails';
import { EventDispositions } from '../pages/Records';
import type { RetentionEvent } from '../core/types';

export interface Loaded<T> { data?: T; error?: unknown; loading: boolean; refresh: () => void }

/** Les échéances de rétention de l'institution : leur statut, leurs dates, et les dispositions de chacune une fois dépliée. */
export function DuePanel({ events, institutionId, departmentId }: {
    events: Loaded<RetentionEvent[]>; institutionId: string; departmentId: string | null;
}) {
    const [expanded, setExpanded] = useState<string | null>(null);
    const list = events.data ?? [];
    return <div className="panel">
        <div className="section-heading"><h3>Échéances de rétention</h3></div>
        <RefreshDueButton institutionId={institutionId} departmentId={departmentId} onDone={events.refresh} />
        {events.loading ? <Busy /> : events.error ? <ErrorNotice error={events.error} onRetry={events.refresh} />
            : list.length ? <div className="table-scroll"><table>
                <thead><tr><th>Statut</th><th>Date de base</th><th>Échéance</th><th>Révisions</th></tr></thead>
                <tbody>{list.map(ev => <React.Fragment key={ev.id}>
                    <tr>
                        <td><Badge value={ev.status} /><ResourceDetailsButton resource="retentionEvent" id={ev.id} /></td>
                        <td>{formatDate(ev.baseDate)}</td>
                        <td>{formatDate(ev.dueDate)}</td>
                        <td><button className="btn small secondary" onClick={() => setExpanded(x => x === ev.id ? null : ev.id)}>
                            {ev.reviewCount} · {expanded === ev.id ? 'Masquer' : 'Dispositions'}</button></td>
                    </tr>
                    {expanded === ev.id && <EventDispositions eventId={ev.id} eventStatus={ev.status} />}
                </React.Fragment>)}</tbody></table></div>
                : <Empty title="Aucune échéance de rétention" icon="clock"
                    description="Aucune échéance planifiée pour ce périmètre." />}
    </div>;
}
