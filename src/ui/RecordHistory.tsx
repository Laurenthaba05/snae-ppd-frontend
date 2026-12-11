import './RecordHistory.css';
import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { AuditDetailDialog } from '../pages/Audit';
import {
    historyDays, historyIcon, historyNote, historyOutcome, historyPhrase, historyThemes, historyTime,
} from '../core/recordHistory';
import type { AuditEvent, HistoryRecordType, HistoryTheme, RecordHistoryEntry } from '../core/types';
import { Busy, Empty, ErrorNotice } from './components';
import { Icon } from './icons';

const SIZE = 30;
interface Filter { theme: HistoryTheme | null; routine: boolean; page: number }
interface Read { key: string; items: RecordHistoryEntry[]; hasMore: boolean }

/** Une action ajoutée entre deux lectures décale les pages : une ligne déjà montrée ne s'ajoute pas deux fois. */
function append(shown: RecordHistoryEntry[], older: RecordHistoryEntry[]): RecordHistoryEntry[] {
    const known = new Set(shown.map(entry => entry.event.id));
    return [...shown, ...older.filter(entry => !known.has(entry.event.id))];
}

/** Les pages lues s'ajoutent les unes aux autres ; changer de rubrique repart de la plus récente. */
function useHistory(recordType: HistoryRecordType, recordId: string) {
    const { audit, epoch } = useSession();
    const [filter, setFilter] = useState<Filter>({ theme: null, routine: false, page: 0 });
    const [read, setRead] = useState<Read>({ key: '', items: [], hasMore: false });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);
    const [attempt, setAttempt] = useState(0);
    // Les lignes d'un autre filtre que celui affiché ne se montrent jamais, même le temps de lire les nouvelles
    const key = `${recordType}|${recordId}|${filter.theme}|${filter.routine}`;
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        audit!.recordHistory(recordType, recordId, { ...filter, size: SIZE }, controller.signal)
            .then(page => {
                if (controller.signal.aborted) return;
                setRead(before => ({ key, items: filter.page ? append(before.items, page.items) : page.items, hasMore: page.hasMore }));
                setLoading(false);
            })
            .catch(reason => {
                if (controller.signal.aborted) return;
                setError(reason);
                setLoading(false);
            });
        return () => controller.abort();
    }, [audit, recordType, recordId, filter, key, attempt, epoch]);
    const fresh = read.key === key;
    return {
        items: fresh ? read.items : [],
        hasMore: fresh && read.hasMore,
        fresh, filter, loading, error,
        retry: () => setAttempt(value => value + 1),
        choose: (change: Partial<Omit<Filter, 'page'>>) => setFilter(before => ({ ...before, ...change, page: 0 })),
        more: () => setFilter(before => ({ ...before, page: before.page + 1 })),
    };
}

function Row({ entry, onDetail }: { entry: RecordHistoryEntry; onDetail: () => void }) {
    const outcome = historyOutcome(entry.event.result);
    const note = historyNote(entry);
    const actor = entry.actorName ?? (entry.event.actorType === 'USER' ? 'Un agent' : 'Le système');
    return <li className={outcome ? 'refused' : undefined}>
        <time dateTime={entry.event.occurredAt}>{historyTime(entry.event.occurredAt)}</time>
        <Icon name={historyIcon(entry)} size={16}/>
        <span className="history-what" id={`history-${entry.event.id}`}>
            {outcome && <strong className="history-outcome">{outcome}. </strong>}
            <span>{actor}</span> <span>{historyPhrase(entry)}</span>
            {note && <small>{note}</small>}
        </span>
        <button type="button" className="history-detail" aria-describedby={`history-${entry.event.id}`} onClick={onDetail}>Détail</button>
    </li>;
}

/** Qui a fait quoi, et quand, sur ce document ou ce dossier. Le détail technique reste à un clic, pour un contrôle. */
export function RecordHistory({ recordType, recordId }: { recordType: HistoryRecordType; recordId: string }) {
    const history = useHistory(recordType, recordId);
    const [selected, setSelected] = useState<AuditEvent | null>(null);
    const { filter, items, fresh, loading, error } = history;
    return <section className="panel history" aria-label="Historique">
        <div className="history-themes" role="group" aria-label="Rubriques de l’historique">
            {historyThemes(recordType).map(theme => <button key={theme.label} type="button" aria-pressed={filter.theme === theme.value}
                onClick={() => history.choose({ theme: theme.value })}>{theme.label}</button>)}
        </div>
        <label className="history-routine">
            <input type="checkbox" checked={filter.routine} onChange={event => history.choose({ routine: event.target.checked })}/>
            Montrer aussi les consultations et les étapes techniques
        </label>
        {historyDays(items, new Date()).map(day => <div key={day.key}>
            <h4>{day.label}</h4>
            <ul>{day.entries.map(entry => <Row key={entry.event.id} entry={entry} onDetail={() => setSelected(entry.event)}/>)}</ul>
        </div>)}
        {fresh && !loading && !error && !items.length && <Empty title="Aucun événement journalisé" icon="clock"/>}
        {(loading || (!fresh && !error)) && <Busy />}
        {!!error && <ErrorNotice error={error} onRetry={history.retry}/>}
        {history.hasMore && !loading && !error && <div className="history-more">
            <button type="button" className="btn secondary" onClick={history.more}>Voir les actions plus anciennes</button>
        </div>}
        {selected && <AuditDetailDialog event={selected} onClose={() => setSelected(null)}/>}
    </section>;
}
