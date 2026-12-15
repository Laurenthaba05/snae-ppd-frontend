import React from 'react';
import { STEP_LABEL, type AddStep } from '../core/addDocument';
import { Icon } from './icons';
import type { AddState } from './useAddDocument';
import './AddDocument.css';

function StepMark({ done, failed, active }: { done: boolean; failed: boolean; active: boolean }) {
    if (done) return <Icon name="check" size={16} />;
    if (failed) return <Icon name="alert" size={16} />;
    return active ? <span className="spinner" /> : <span className="add-dot" />;
}

/** Les étapes d'un ajout de document, avec celle qui est faite, celle qui tourne et celle qui a échoué. */
export function AddSteps({ steps, state }: { steps: AddStep[]; state: AddState }) {
    const stopped = !state.busy && (state.error != null || state.halt !== null);
    const failing = stopped ? steps.find(step => !state.done.includes(step)) : undefined;
    // le lien avec l'original et la lecture du texte peuvent échouer sans rien arrêter
    const refused = (step: AddStep) => (step === 'LINK' && state.linkProblem != null) || (step === 'TEXT' && state.textProblem != null);
    return <ol className="add-steps">{steps.map(step => {
        const done = state.done.includes(step);
        const active = state.step === step;
        const failed = failing === step || refused(step);
        const kind = done ? 'is-done' : failed ? 'is-failed' : active ? 'is-active' : 'is-todo';
        return <li key={step} className={kind} aria-current={active ? 'step' : undefined}>
            <StepMark done={done} failed={failed} active={active} />
            <span>{STEP_LABEL[step]}</span>{' '}
            <span className="sr-only">{done ? ': terminé' : failed ? ': échec' : active ? ': en cours' : ': à faire'}</span>
        </li>;
    })}</ol>;
}
