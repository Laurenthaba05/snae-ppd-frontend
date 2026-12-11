import React from 'react';
import type { RetentionTab } from '../core/retentionPage';
import './RetentionRules.css';

export interface Figure { tab: RetentionTab; label: string; value: number | null; note?: string }

/** Les chiffres en tête de la page : chacun mène à son onglet. Un chiffre qui n'est pas encore connu s'écrit « — ». */
export function RetentionFigures({ figures, onOpen }: { figures: Figure[]; onOpen: (tab: RetentionTab) => void }) {
    if (!figures.length) return null;
    return <div className="rt-figures">{figures.map(figure => <button key={figure.tab} type="button" className="rt-figure"
        onClick={() => onOpen(figure.tab)}>
        <small>{figure.label}</small>
        <b>{figure.value ?? '—'}</b>
        {figure.note && figure.value ? <em>{figure.note}</em> : null}
    </button>)}</div>;
}
