import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { ErrorNotice, Field, Modal } from './components';
import { OptionalFields, useOptionalFields } from './OptionalFields';

/* Les trois fenêtres qui créent un élément des référentiels nationaux : un lieu, un événement historique, un sujet. */

export function CreatePlaceDialog({ onClose, onCreated }: {
    onClose: () => void;
    onCreated: () => void;
}) {
    const { heritage } = useSession();
    const [nom, setNom] = useState('');
    const [typeLieu, setTypeLieu] = useState('');
    const [description, setDescription] = useState('');
    const extra = useOptionalFields('place');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = {
                ...extra.payload(),
                nom: nom.trim(),
                typeLieu: typeLieu.trim() || null,
                description: description.trim() || null
            };
            await heritage!.command('/places', body, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un lieu" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Nom" wide>
                    <input value={nom} onChange={e => setNom(e.target.value)} required maxLength={255} disabled={busy} />
                </Field>
                <Field label="Type" hint="Optionnel">
                    <input value={typeLieu} onChange={e => setTypeLieu(e.target.value)} maxLength={80} disabled={busy} />
                </Field>
                <Field label="Description" wide>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy} />
                </Field>
                <details className="span2"><summary>Informations complémentaires</summary>
                    <div className="form-grid"><OptionalFields form={extra} disabled={busy} /></div>
                </details>
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Créer</button>
            </footer>
        </form>
    </Modal>;
}

export function CreateHistoricalEventDialog({ onClose, onCreated }: {
    onClose: () => void;
    onCreated: () => void;
}) {
    const { heritage } = useSession();
    const [titre, setTitre] = useState('');
    const [dateDebut, setDateDebut] = useState('');
    const [dateFin, setDateFin] = useState('');
    const [description, setDescription] = useState('');
    const extra = useOptionalFields('event');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = {
                ...extra.payload(),
                titre: titre.trim(),
                dateDebut: dateDebut || null,
                dateFin: dateFin || null,
                description: description.trim() || null
            };
            await heritage!.command('/historical-events', body, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un événement historique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Titre" wide>
                    <input value={titre} onChange={e => setTitre(e.target.value)} required maxLength={500} disabled={busy} />
                </Field>
                <Field label="Date de début" hint="Optionnelle">
                    <input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)} disabled={busy} />
                </Field>
                <Field label="Date de fin" hint="Optionnelle">
                    <input type="date" value={dateFin} onChange={e => setDateFin(e.target.value)} disabled={busy} />
                </Field>
                <Field label="Description" wide>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy} />
                </Field>
                <details className="span2"><summary>Informations complémentaires</summary>
                    <div className="form-grid"><OptionalFields form={extra} disabled={busy} /></div>
                </details>
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Créer</button>
            </footer>
        </form>
    </Modal>;
}

export function CreateSubjectDialog({ onClose, onCreated }: {
    onClose: () => void;
    onCreated: () => void;
}) {
    const { heritage } = useSession();
    const [terme, setTerme] = useState('');
    const [vocabulaire, setVocabulaire] = useState('');
    const [definition, setDefinition] = useState('');
    const extra = useOptionalFields('subject');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = {
                ...extra.payload(),
                terme: terme.trim(),
                vocabulaire: vocabulaire.trim() || null,
                definition: definition.trim() || null
            };
            await heritage!.command('/subjects', body, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un sujet" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Terme" wide>
                    <input value={terme} onChange={e => setTerme(e.target.value)} required maxLength={255} disabled={busy} />
                </Field>
                <Field label="Vocabulaire" hint="Optionnel">
                    <input value={vocabulaire} onChange={e => setVocabulaire(e.target.value)} maxLength={255} disabled={busy} />
                </Field>
                <Field label="Définition" wide>
                    <textarea value={definition} onChange={e => setDefinition(e.target.value)} disabled={busy} />
                </Field>
                <details className="span2"><summary>Informations complémentaires</summary>
                    <div className="form-grid"><OptionalFields form={extra} disabled={busy} /></div>
                </details>
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Créer</button>
            </footer>
        </form>
    </Modal>;
}
