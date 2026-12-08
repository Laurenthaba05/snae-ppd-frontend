import React, { useState } from 'react';
import { useSession } from '../auth/session';
import type { ClassificationNode } from '../core/types';
import { ErrorNotice, Field, Modal } from './components';

/** « Modifier » une rubrique : intitulé, code, type, description, rang et dates de validité. Son rangement se change avec « Déplacer ». */
export function EditNodeButton({ node, onChanged }: { node: ClassificationNode; onChanged: () => void }) {
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="btn small secondary" onClick={() => setOpen(true)}>Modifier</button>
        {open && <EditNodeDialog node={node} onClose={() => setOpen(false)} onChanged={onChanged}/>}
    </>;
}

function EditNodeDialog({ node, onClose, onChanged }: { node: ClassificationNode; onClose: () => void; onChanged: () => void }) {
    const { classification } = useSession();
    const [draft, setDraft] = useState({
        libelle: node.libelle,
        code: node.code ?? '',
        typeNoeud: node.typeNoeud,
        description: node.description ?? '',
        ordre: node.ordre === null ? '' : String(node.ordre),
        dateDebutValidite: node.dateDebutValidite ?? '',
        dateFinValidite: node.dateFinValidite ?? ''
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const set = (values: Partial<typeof draft>) => setDraft(current => ({ ...current, ...values }));
    const datesReversed = !!draft.dateDebutValidite && !!draft.dateFinValidite && draft.dateFinValidite < draft.dateDebutValidite;
    const ready = !!draft.libelle.trim() && !!draft.typeNoeud.trim() && !datesReversed;

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError(null);
        try {
            await classification!.updateNode(node.id, {
                expectedVersion: node.versionLock,
                libelle: draft.libelle.trim(),
                code: draft.code.trim() || null,
                typeNoeud: draft.typeNoeud.trim(),
                description: draft.description.trim() || null,
                ordre: draft.ordre === '' ? null : Number(draft.ordre),
                dateDebutValidite: draft.dateDebutValidite || null,
                dateFinValidite: draft.dateFinValidite || null
            });
            onChanged();
            onClose();
        } catch (failure) {
            setError(failure);
        } finally {
            setBusy(false);
        }
    };

    return <Modal title="Modifier la rubrique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <fieldset disabled={busy} className="form-grid">
                <Field label="Intitulé" wide>
                    <input value={draft.libelle} onChange={e => set({ libelle: e.target.value })} required maxLength={500}/>
                </Field>
                <Field label="Code" hint="Les cotes déjà attribuées ne changent pas.">
                    <input value={draft.code} onChange={e => set({ code: e.target.value })} maxLength={100}/>
                </Field>
                <Field label="Type">
                    <input value={draft.typeNoeud} onChange={e => set({ typeNoeud: e.target.value })} required maxLength={40}/>
                </Field>
                <Field label="Description" wide>
                    <textarea value={draft.description} onChange={e => set({ description: e.target.value })} maxLength={4000}/>
                </Field>
                <Field label="Ordre d’affichage">
                    <input type="number" min={0} max={999999} value={draft.ordre} onChange={e => set({ ordre: e.target.value })}/>
                </Field>
                <Field label="Valable à partir du">
                    <input type="date" value={draft.dateDebutValidite} onChange={e => set({ dateDebutValidite: e.target.value })}/>
                </Field>
                <Field label="Valable jusqu’au" error={datesReversed ? 'La fin de validité doit suivre le début.' : undefined}>
                    <input type="date" value={draft.dateFinValidite} onChange={e => set({ dateFinValidite: e.target.value })}/>
                </Field>
            </fieldset>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !ready}>Enregistrer</button>
            </footer>
        </form>
    </Modal>;
}
