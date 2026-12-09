import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { ErrorNotice, Field, Modal } from './components';
import { Icon } from './icons';
import type { DocumentType } from '../core/types';

/** Créer un type de document sans quitter ce que l'on était en train de faire. */
export function CreateDocumentTypeDialog({ onClose, onCreated }: {
    onClose: () => void;
    onCreated: (type: DocumentType) => void;
}) {
    const { records } = useSession();
    const [code, setCode] = useState('');
    const [label, setLabel] = useState('');
    const [family, setFamily] = useState('');
    const [description, setDescription] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            const type = await records!.createDocumentType(
                code.trim(), label.trim(), family.trim() || null, description.trim() || null, crypto.randomUUID());
            onCreated(type);
            onClose();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un type de document" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Code *">
                    <input value={code} onChange={e => setCode(e.target.value)} required maxLength={100} disabled={busy} />
                </Field>
                <Field label="Libellé *" wide>
                    <input value={label} onChange={e => setLabel(e.target.value)} required maxLength={255} disabled={busy} />
                </Field>
                <Field label="Description du type" wide>
                    <textarea aria-label="Description du type" value={description} onChange={e => setDescription(e.target.value)}
                        maxLength={2000} disabled={busy} />
                </Field>
                <Field label="Famille" hint="Optionnelle.">
                    <input value={family} onChange={e => setFamily(e.target.value)} maxLength={100} disabled={busy} />
                </Field>
            </div>
            {Boolean(error) && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>
                    {busy ? <span className="spinner" /> : <Icon name="arrow" size={17} />} Créer
                </button>
            </footer>
        </form>
    </Modal>;
}
