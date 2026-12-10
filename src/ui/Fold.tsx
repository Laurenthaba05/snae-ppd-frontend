import React from 'react';
import { Icon } from './icons';
import './Fold.css';

export interface FoldProps { title: string; hint?: string; status?: string[]; children: React.ReactNode }

/**
 * Une rubrique repliée d'une fiche : un titre, une indication, des repères sur ce qui reste à faire.
 * Son contenu reste monté (il se charge comme avant) ; seul l'affichage est replié.
 */
export function Fold({ title, hint, status = [], children }: FoldProps) {
    return <details className="fold">
        <summary>
            <Icon name="chevron" size={15} />
            <span>{title}</span>
            {hint && <small>{hint}</small>}
            {status.map(label => <em key={label}>{label}</em>)}
        </summary>
        <div className="fold-body">{children}</div>
    </details>;
}
