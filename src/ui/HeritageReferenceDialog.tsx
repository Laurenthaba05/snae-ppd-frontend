import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { VALUE_DOMAINS } from '../core/referentialList';
import type { HeritageReference } from '../core/types';
import { IntentKey } from '../core/validation';
import { ErrorNotice, Field, Modal } from './components';

/** Ce que la saisie change par rapport à la valeur d'origine : seuls les champs modifiés partent au serveur. */
function changes(reference: HeritageReference, input: { label: string; description: string; order: number; active: boolean }) {
    return {
        ...(input.label.trim() !== reference.libelle ? { libelle: input.label.trim() } : {}),
        ...(input.description !== (reference.description ?? '') ? { description: input.description.trim() } : {}),
        ...(input.order !== reference.ordre ? { ordre: input.order } : {}),
        ...(input.active !== reference.actif ? { actif: input.active } : {})
    };
}

/**
 * La fenêtre d'une valeur d'une liste administrable : on la modifie avec le droit de gérer les référentiels, sinon on la lit seulement.
 * Une valeur retirée reste lisible sur les fiches existantes.
 */
export function HeritageReferenceDialog({ reference, readOnly = false, onClose, onDone }: {
    reference: HeritageReference; readOnly?: boolean; onClose: () => void; onDone: () => void;
}) {
    const { heritage } = useSession();
    const [label, setLabel] = useState(reference.libelle);
    const [description, setDescription] = useState(reference.description ?? '');
    const [order, setOrder] = useState(reference.ordre);
    const [active, setActive] = useState(reference.actif);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const pending = useRef(false);
    const intent = useRef(new IntentKey());
    const body = changes(reference, { label, description, order, active });
    const ready = label.trim().length > 0 && Number.isInteger(order) && order >= 0 && order <= 10000 && Object.keys(body).length > 0;
    const locked = busy || readOnly;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready || pending.current || readOnly) return;
        pending.current = true; setBusy(true); setError(null);
        const path = '/references/' + encodeURIComponent(reference.domaine) + '/' + encodeURIComponent(reference.code);
        try { await heritage!.command(path, body, intent.current.forRequest('PUT', path, body), 'PUT'); onDone(); onClose(); }
        catch (e) { setError(e); }
        finally { pending.current = false; setBusy(false); }
    };
    return <Modal title={readOnly ? 'Une référence' : 'Modifier une référence'}
        subtitle={VALUE_DOMAINS[reference.domaine] + ' · ' + reference.code} onClose={onClose} locked={busy}>
        <form onSubmit={submit}><div className="form-grid">
            <Field label="Libellé" wide>
                <input value={label} onChange={e => setLabel(e.target.value)} required maxLength={255} disabled={locked} />
            </Field>
            <Field label="Description" wide>
                <textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={5000} disabled={locked} />
            </Field>
            <Field label="Ordre d’affichage">
                <input type="number" min={0} max={10000} step={1} value={Number.isFinite(order) ? order : ''} disabled={locked}
                    onChange={e => setOrder(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
            </Field>
            <label>
                <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} disabled={locked} /> Référence active
            </label>
            <p className="span2">
                Une référence retirée reste lisible sur les fiches existantes.
                {readOnly ? '' : ' Seuls les champs modifiés seront envoyés.'}
            </p>
        </div>{error ? <ErrorNotice error={error} /> : null}
        <footer className="modal-footer">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>{readOnly ? 'Fermer' : 'Annuler'}</button>
            {!readOnly && <button type="submit" className="btn primary" disabled={busy || !ready}>Enregistrer la référence</button>}
        </footer></form>
    </Modal>;
}
