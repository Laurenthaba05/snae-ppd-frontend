import React from 'react';
import './PageFigures.css';

/** Un chiffre en tête de page. `open: false` en fait une simple vignette ; un chiffre pas encore connu s'écrit « — ». */
export interface Figure<K extends string = string> { key: K; label: string; value: number | null; note?: string; open?: boolean }

/** Les chiffres en tête d'une page : chacun mène, d'un clic, à ce qu'il compte ; sans `onOpen`, ce sont de simples chiffres. */
export function PageFigures<K extends string>({ figures, onOpen }: { figures: Array<Figure<K>>; onOpen?: (key: K) => void }) {
    if (!figures.length) return null;
    return <div className="page-figures">{figures.map(figure => {
        const content = <>
            <small>{figure.label}</small>
            <b>{figure.value ?? '—'}</b>
            {figure.note && figure.value ? <em>{figure.note}</em> : null}
        </>;
        return figure.open === false || !onOpen
            ? <div key={figure.key} className="page-figure">{content}</div>
            : <button key={figure.key} type="button" className="page-figure" onClick={() => onOpen(figure.key)}>{content}</button>;
    })}</div>;
}
