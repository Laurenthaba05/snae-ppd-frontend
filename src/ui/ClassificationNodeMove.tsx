import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { branchOf, parentChoices } from '../core/classificationPlan';
import type { ClassificationNode } from '../core/types';
import { ErrorNotice, Field, Modal, Notice } from './components';
import { classificationLabel } from './DocumentClassification';

/** « Déplacer » une rubrique, avec tout ce qui est rangé sous elle. */
export function MoveNodeButton({ node, nodes, onChanged }: {
    node: ClassificationNode;
    nodes: ClassificationNode[];
    onChanged: () => void;
}) {
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="btn small secondary" onClick={() => setOpen(true)}>Déplacer</button>
        {open && <MoveNodeDialog node={node} nodes={nodes} onClose={() => setOpen(false)} onChanged={onChanged}/>}
    </>;
}

function MoveNodeDialog({ node, nodes, onClose, onChanged }: {
    node: ClassificationNode;
    nodes: ClassificationNode[];
    onClose: () => void;
    onChanged: () => void;
}) {
    const { classification } = useSession();
    const [parentId, setParentId] = useState(node.parentId ?? '');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const below = branchOf(nodes, node.id).size - 1;
    const ready = parentId !== (node.parentId ?? '') && !!reason.trim();

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError(null);
        try {
            await classification!.moveNode(node.id, {
                expectedVersion: node.versionLock, parentId: parentId || null, reason: reason.trim()
            });
            onChanged();
            onClose();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };

    return <Modal title="Déplacer la rubrique" subtitle={classificationLabel(node)} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            {below > 0 && <Notice>
                {below} {below > 1 ? 'rubriques rangées sous elle la suivent.' : 'rubrique rangée sous elle la suit.'}
            </Notice>}
            <fieldset disabled={busy} className="form-grid">
                <Field label="Ranger sous" wide>
                    <select value={parentId} onChange={e => setParentId(e.target.value)}>
                        <option value="">Aucune rubrique (premier niveau)</option>
                        {parentChoices(nodes, node).map(({ node: choice, depth }) =>
                            <option key={choice.id} value={choice.id}>{'  '.repeat(depth) + classificationLabel(choice)}</option>)}
                    </select>
                </Field>
                <Field label="Motif du déplacement" wide>
                    <textarea value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000}/>
                </Field>
            </fieldset>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !ready}>Déplacer la rubrique</button>
            </footer>
        </form>
    </Modal>;
}
