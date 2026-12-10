import React from 'react';
import { currentStep, lifecycleSteps, type LifecycleStep, type StepAction, type StepState } from '../core/lifecycle';
import type { DocumentLifecycle } from '../core/types';
import { Icon } from './icons';
import './DocumentLifecycleBox.css';

const WORD: Record<StepState, string> = { DONE: 'Fait', TODO: 'À faire', BLOCKED: 'Bloqué', WAITING: 'En attente' };

export interface LifecycleBoxProps {
    lifecycle: DocumentLifecycle;
    /** Les actions que la personne a le droit de faire (le serveur revérifie tout). */
    can: Partial<Record<StepAction, boolean>>;
    onAction: (action: StepAction) => void;
    busy?: boolean;
}

/**
 * Le chemin du document, de « brouillon » à son échéance de conservation : une frise dit où l'on en est, l'étape à faire est
 * dite en toutes lettres avec son bouton, le détail des autres se déplie.
 */
export function DocumentLifecycleBox({ lifecycle, can, onAction, busy = false }: LifecycleBoxProps) {
    const steps = lifecycleSteps(lifecycle);
    const now = currentStep(steps);
    const buttons = (step: LifecycleStep, current: boolean) => {
        const actions = step.actions.filter(a => can[a.kind] !== false);
        if (!actions.length) return null;
        return <div className="table-actions">{actions.map((a, i) => <button key={a.kind + a.label} type="button" disabled={busy}
            className={'btn small ' + (current && i === 0 ? 'primary' : 'secondary')} onClick={() => onAction(a.kind)}>{a.label}</button>)}</div>;
    };
    return <section className="panel lifecycle" aria-label="Du brouillon à la conservation">
        <ol className="lifecycle-track">
            {steps.map((step, index) => <li key={step.key} className={step.state.toLowerCase()}
                aria-current={step.key === now?.key ? 'step' : undefined}>
                <span className="lifecycle-dot" aria-hidden="true">
                    {step.state === 'DONE' ? <Icon name="check" size={15} /> : step.state === 'BLOCKED' ? '!' : index + 1}</span>
                <span>{step.short}</span>
                <span className="sr-only">{WORD[step.state]}</span>
            </li>)}
        </ol>
        {now ? <div className={'lifecycle-now ' + now.state.toLowerCase()}>
            <div><strong>Prochaine étape : {now.next}</strong><p>{now.text}</p></div>
            {buttons(now, true)}
        </div> : <p className="lifecycle-now done">Toutes les étapes sont faites.</p>}
        <details className="lifecycle-details">
            <summary>Voir le détail des étapes</summary>
            <ol>{steps.map(step => <li key={step.key}>
                <strong>{step.title}</strong> <small>{WORD[step.state]}</small>
                {step.key !== now?.key && <><p>{step.text}</p>{buttons(step, false)}</>}
            </li>)}</ol>
        </details>
    </section>;
}
