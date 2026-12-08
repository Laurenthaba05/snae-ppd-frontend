import React from 'react';
import { useSession } from '../auth/session';
import { correctionFieldText, historyValue } from '../core/documentCorrection';
import { formatDay } from '../core/format';
import { ErrorNotice, formatDate, useResource } from './components';
import { EntityName } from './names';

/** Les corrections et l'annulation d'une fiche ; rien ne s'affiche tant que la saisie n'a jamais été reprise. */
export function DocumentCorrectionHistory({ documentId, version }: { documentId: string; version: number }) {
    const { records, epoch } = useSession();
    // `version` relit l'historique dès que la fiche a changé
    const key = 'correction-history:' + documentId + ':' + version + ':' + epoch;
    const q = useResource(signal => records!.corrections(documentId, signal), key);
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh}/>;
    const entries = q.data?.history ?? [];
    if (!entries.length) return null;
    return <section className="panel" aria-label="Corrections de la saisie">
        <div className="section-heading"><h3>Corrections de la saisie</h3></div>
        <div className="table-scroll"><table>
            <thead><tr><th>Date</th><th>Par</th><th>Ce qui a changé</th><th>Motif</th></tr></thead>
            <tbody>{entries.map(entry => <tr key={entry.id}>
                <td>{formatDate(entry.at)}</td>
                <td><EntityName kind="users" id={entry.actorId} fallback="Agent"/></td>
                <td>{entry.nature === 'ANNULATION'
                    ? <strong>Saisie annulée</strong>
                    : entry.changes.map(change => <div key={change.field}>
                        <strong>{correctionFieldText(change.field)}</strong>{' : '}
                        {historyValue(change.field, change.before, formatDay)}{' → '}
                        {historyValue(change.field, change.after, formatDay)}
                    </div>)}</td>
                <td>{entry.reason}</td>
            </tr>)}</tbody>
        </table></div>
    </section>;
}
