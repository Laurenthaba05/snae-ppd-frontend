import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import type { WorkflowTask, WorkflowTaskActions } from '../core/types';
import { IntentKey } from '../core/validation';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';

/** Terminer une étape : la suite se choisit parmi celles que le serveur propose, avec un commentaire facultatif. */
export function CompleteTaskDialog({ task, onClose, onDone, requireActions = false }: {
    task: Pick<WorkflowTask, 'taskId' | 'stepLabel'>;
    requireActions?: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const { workflow, epoch } = useSession();
    const completeIntent = useRef(new IntentKey());
    const submitting = useRef(false);
    const actionsQ = useResource<WorkflowTaskActions>(s => workflow!.taskActions(task.taskId, s),
        'task-actions:' + task.taskId + ':' + epoch);
    const actions = actionsQ.data;
    const [transitionCode, setTransitionCode] = useState('');
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [touched, setTouched] = useState(false);
    // Les suites possibles viennent du serveur ; s'il ne les donne pas (droit de lecture absent, serveur plus ancien),
    // le code se saisit comme avant.
    const manual = !requireActions && !actionsQ.loading && !actions;
    const needsChoice = Boolean(actions && !actions.canCompleteFinal);
    const chosen = actions?.options.some(o => o.transitionCode === transitionCode && o.enabled);
    const blocked = actionsQ.loading || (requireActions && !actions);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setTouched(true);
        if (submitting.current || busy || blocked || (needsChoice && !chosen)) return;
        submitting.current = true;
        setBusy(true);
        setError(null);
        try {
            const path = '/workflow-tasks/' + task.taskId + '/complete';
            const body = { transitionCode: transitionCode.trim() || null, comment: comment.trim() || null };
            await workflow!.command(path, body, completeIntent.current.forRequest('POST', path, body), 'POST');
            completeIntent.current.clear();
            onDone();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            submitting.current = false;
            setBusy(false);
        }
    };
    return <Modal title="Terminer la tâche" subtitle={actions?.stepLabel ?? task.stepLabel ?? undefined} onClose={onClose} locked={busy}>
        <form onSubmit={submit} noValidate>
            <div className="form-grid">
                {actionsQ.loading && <Busy />}
                {requireActions && actionsQ.error ? <ErrorNotice error={actionsQ.error} onRetry={actionsQ.refresh} /> : null}
                {actions?.canCompleteFinal && <p className="span2">Cette étape est la dernière : la terminer clôture le circuit.</p>}
                {needsChoice && <Field label="Suite à donner *" wide
                    error={touched && !transitionCode ? 'Choisissez la suite à donner.' : undefined}>
                    <select value={transitionCode} onChange={e => setTransitionCode(e.target.value)} disabled={busy}>
                        <option value="">Choisir</option>
                        {actions!.options.map(o => <option key={o.transitionCode} value={o.transitionCode} disabled={!o.enabled}>
                            {o.label}{o.enabled ? '' : ' (indisponible : condition non remplie)'}</option>)}
                    </select></Field>}
                {manual && <div className="span2">
                    <Notice tone="warning">
                        Les suites possibles de cette étape n’ont pas pu être lues : saisissez le code de la transition.
                    </Notice>
                </div>}
                {manual && <Field label="Code de transition" hint="Laisser vide si l’étape est finale">
                    <input value={transitionCode} onChange={e => setTransitionCode(e.target.value)} disabled={busy}/></Field>}
                <Field label="Commentaire" wide>
                    <textarea value={comment} onChange={e => setComment(e.target.value)} disabled={busy}/></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || blocked}>Terminer</button>
            </footer>
        </form>
    </Modal>;
}

/** Annulation motivée dans l’application, y compris les navigateurs sans window.prompt. */
export function CancelWorkflowDialog({ instanceId, onClose, onDone }: { instanceId: string; onClose: () => void; onDone: () => void }) {
    const { workflow } = useSession();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intent = useRef(new IntentKey());
    const submitting = useRef(false);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (submitting.current || !reason.trim()) return;
        submitting.current = true; setBusy(true); setError(null);
        const path = '/workflows/' + instanceId + '/cancel';
        const body = { reason: reason.trim() };
        try {
            await workflow!.command(path, body, intent.current.forRequest('POST', path, body), 'POST');
            intent.current.clear(); onDone(); onClose();
        } catch (e) { setError(e); }
        finally { submitting.current = false; setBusy(false); }
    };
    return <Modal title="Annuler le circuit" subtitle="Les tâches encore ouvertes seront annulées. Le motif reste dans l’historique."
        onClose={onClose} locked={busy}>
        <form onSubmit={submit}><div className="form-grid">
            <Field label="Motif d’annulation" wide>
                <textarea value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000} disabled={busy} /></Field>
        </div>{error ? <ErrorNotice error={error} /> : null}
        <footer className="modal-footer">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Revenir au circuit</button>
            <button type="submit" className="btn danger" disabled={busy || !reason.trim()}>Confirmer l’annulation</button>
        </footer></form>
    </Modal>;
}
