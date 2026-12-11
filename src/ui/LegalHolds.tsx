import React from 'react';
import { Badge, Busy, Empty, ErrorNotice, formatDate } from './components';
import { ResourceDetailsButton } from './ResourceDetails';
import type { Loaded } from './RetentionDue';
import type { LegalHold } from '../core/types';

/** Les gels légaux de l'institution : leur motif, leur autorité, leur ouverture ; seul un gel actif se lève. */
export function HoldsPanel({ holds, onOpen, onRelease }: {
    holds: Loaded<LegalHold[]>; onOpen: () => void; onRelease: (id: string) => void;
}) {
    const list = holds.data ?? [];
    return <div className="panel">
        <div className="section-heading"><h3>Gels légaux</h3>
            <button className="btn small secondary" onClick={onOpen}>Ouvrir un gel</button></div>
        {holds.loading ? <Busy /> : holds.error ? <ErrorNotice error={holds.error} onRetry={holds.refresh} />
            : list.length ? <div className="table-scroll"><table>
                <thead><tr>
                    <th>Référence</th><th>Statut</th><th>Motif</th><th>Ouvert le</th><th><span className="sr-only">Actions</span></th>
                </tr></thead>
                <tbody>{list.map(h => <tr key={h.id}>
                    <td><code>{h.reference}</code><ResourceDetailsButton resource="legalHold" id={h.id} title={h.reference} /></td>
                    <td><Badge value={h.status} /></td>
                    <td>{h.reason}{h.description && <small className="cell-sub">{h.description}</small>}
                        {h.authority && <small className="cell-sub">Autorité : {h.authority}</small>}</td>
                    <td>{formatDate(h.openedAt)}</td>
                    <td>{h.status === 'ACTIF' && <button className="btn small danger-outline"
                        onClick={() => onRelease(h.id)}>Lever</button>}</td>
                </tr>)}</tbody></table></div>
                : <Empty title="Aucun gel légal" description="Aucun gel légal actif ou passé pour ce périmètre." icon="shield" />}
    </div>;
}
