import './HoldTargets.css';
import React from 'react';
import { Busy, ErrorNotice } from './components';
import { Icon } from './icons';

/** Une cible proposée : son nom, sa référence ou son code, et le libellé complet qui la désigne une fois choisie. */
export interface HoldTarget { id: string; label: string; name: string; code: string; cancelled?: boolean }

export function HoldTargetList({ items, loading, error, onRetry, isChosen, onToggle, page, hasMore, onPage }: {
    items: HoldTarget[] | undefined;
    loading: boolean;
    error: unknown;
    onRetry: () => void;
    isChosen: (id: string) => boolean;
    onToggle: (target: HoldTarget, chosen: boolean) => void;
    page: number;
    hasMore: boolean;
    onPage: (page: number) => void;
}) {
    return <>
        {loading ? <Busy /> : error ? <ErrorNotice error={error} onRetry={onRetry} />
            : <div className="hold-list" role="group" aria-label="Cibles disponibles">
                {items?.map(target => <label key={target.id} className={isChosen(target.id) ? 'hold-row chosen' : 'hold-row'}>
                    <input type="checkbox" aria-label={target.label} checked={isChosen(target.id)}
                        onChange={event => onToggle(target, event.target.checked)} />
                    <span>
                        <strong>{target.name}</strong>
                        <small>{target.code}{target.cancelled && <em> · Saisie annulée</em>}</small>
                    </span>
                </label>)}
                {!items?.length && <p className="hold-empty">Aucune cible sur cette page.</p>}
            </div>}
        {(page > 0 || hasMore) && <div className="hold-pages">
            <button type="button" className="btn secondary small" disabled={!page} onClick={() => onPage(page - 1)}>Précédente</button>
            <span>Page {page + 1}</span>
            <button type="button" className="btn secondary small" disabled={!hasMore} onClick={() => onPage(page + 1)}>Suivante</button>
        </div>}
    </>;
}

export function HoldSelection({ selected, onRemove }: {
    selected: Array<{ id: string; kind: string; label: string }>;
    onRemove: (target: { id: string; kind: string }) => void;
}) {
    return <div className="hold-selected">
        <strong>{selected.length} cible(s) sélectionnée(s)</strong>
        {!!selected.length && <ul>{selected.map(target => <li key={target.kind + target.id}>
            <span title={target.label}>{target.label}</span>
            <button type="button" aria-label={'Retirer ' + target.label}
                onClick={() => onRemove(target)}><Icon name="close" size={13} /></button>
        </li>)}</ul>}
    </div>;
}
