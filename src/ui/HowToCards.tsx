import React from 'react';
import { GLOSSARY } from '../core/glossary';
import { HOW_TOS, startOf, startPath } from '../core/howTo';
import { useLocale } from './i18n';
import { navigate } from './navigation';
import './HowTo.css';

/**
 * Les gestes de tous les jours, pas à pas. Chaque fiche se déplie ;
 * le bouton mène à l'écran où commencer, s'il est ouvert à la personne.
 */
export function HowToCards({ canGo = () => true }: { canGo?: (route: string) => boolean }) {
    const { tr } = useLocale();
    return <section className="howto-list" aria-label={tr('Comment faire')}>
        {HOW_TOS.map((howTo, index) => {
            const start = startOf(howTo, canGo);
            return <details key={howTo.id} className="howto" open={index === 0}>
                <summary><strong>{tr(howTo.title)}</strong><span>{tr(howTo.summary)}</span></summary>
                <ol>{howTo.steps.map(step => <li key={step}>{tr(step)}</li>)}</ol>
                {start && <button type="button" className="btn small primary" onClick={() => navigate(startPath(start))}>
                    {tr(start.label)}
                </button>}
            </details>;
        })}
    </section>;
}

/** Les mots courants : le terme français, le sigle entre parenthèses, puis ce que cela veut dire. */
export function Glossary() {
    const { tr } = useLocale();
    return <dl className="glossary">
        {GLOSSARY.map(entry => <div key={entry.term}><dt>{tr(entry.term)}</dt><dd>{tr(entry.meaning)}</dd></div>)}
    </dl>;
}
