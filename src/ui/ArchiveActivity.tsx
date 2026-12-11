import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Badge, Busy, ErrorNotice, Field, Modal, formatDate, useResource } from './components';
import { ResourceDetailsButton } from './ResourceDetails';
import { display } from '../core/format';
import type { ArchiveMovement, RestorationIntervention } from '../core/types';

type Loaded<T> = ReturnType<typeof useResource<T>>;

/** Les mouvements d'une archive. Une sortie née d'une demande se rend par la demande : elle dit dans quel état l'archive revient. */
export function ArchiveMovements({ movements, canManage, viaRequest, onReturned }: {
    movements: Loaded<ArchiveMovement[]>;
    canManage: boolean;
    viaRequest: ReadonlySet<string | null>;
    onReturned: () => void;
}) {
    const { physicalArchives } = useSession();
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState<unknown>(null);
    const checkin = async (movement: ArchiveMovement) => {
        setPending(movement.id);
        setError(null);
        try {
            await physicalArchives!.command(`/movements/${movement.id}/checkin`, {}, crypto.randomUUID(), 'POST');
            movements.refresh();
            onReturned();
        } catch (e) {
            setError(e);
        } finally {
            setPending(null);
        }
    };
    const items = movements.data ?? [];
    return <div className="fiche-block">
        <h4>Mouvements</h4>
        {Boolean(error) && <ErrorNotice error={error} />}
        {movements.loading ? <Busy />
            : movements.error ? <ErrorNotice error={movements.error} onRetry={movements.refresh} />
            : items.length ? <ul className="fiche-list">{items.map(m => <li key={m.id}>
                <div>
                    <strong>{display(m.typeMouvement)}</strong> <Badge value={m.statut} />
                    <small>{m.motif}</small>
                    <small>Sortie le {formatDate(m.dateSortie)}</small>
                    {viaRequest.has(m.id) && <small>Se rend par la demande de sortie</small>}
                </div>
                {canManage && m.statut === 'EN_COURS' && !viaRequest.has(m.id) && <button type="button" className="btn small secondary"
                    disabled={pending === m.id} onClick={() => checkin(m)}>Réintégrer</button>}
                <ResourceDetailsButton resource="physicalMovement" id={m.id} />
            </li>)}</ul>
            : <p className="fiche-none">Cette archive n’a jamais quitté son unité de stockage.</p>}
    </div>;
}

/** Les interventions de restauration : on les déclare, on les fait avancer, on les clôt avec un compte rendu. */
export function ArchiveRestorations({ archiveId, restorations, canManage }: {
    archiveId: string;
    restorations: Loaded<RestorationIntervention[]>;
    canManage: boolean;
}) {
    const { physicalArchives } = useSession();
    const [creating, setCreating] = useState(false);
    const [completing, setCompleting] = useState<string | null>(null);
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState<unknown>(null);
    const advance = async (restoration: RestorationIntervention) => {
        if (restoration.statut === 'EN_COURS') {
            setCompleting(restoration.id);
            return;
        }
        setPending(restoration.id);
        setError(null);
        try {
            await physicalArchives!.command(`/restorations/${restoration.id}/advance`, {}, crypto.randomUUID(), 'POST');
            restorations.refresh();
        } catch (e) {
            setError(e);
        } finally {
            setPending(null);
        }
    };
    const items = restorations.data ?? [];
    return <div className="fiche-block">
        {Boolean(error) && <ErrorNotice error={error} />}
        {restorations.loading ? <Busy />
            : restorations.error ? <ErrorNotice error={restorations.error} onRetry={restorations.refresh} />
            : items.length ? <ul className="fiche-list">{items.map(r => <li key={r.id}>
                <div>
                    <strong>{r.intitule}</strong> <Badge value={r.statut} />
                    <small>Diagnostic le {formatDate(r.dateDiagnostic)}</small>
                </div>
                {canManage && r.statut !== 'TERMINEE' && <button type="button" className="btn small secondary" disabled={pending === r.id}
                    onClick={() => advance(r)}>{r.statut === 'EN_COURS' ? 'Clore' : 'Étape suivante'}</button>}
                <ResourceDetailsButton resource="restoration" id={r.id} title={r.intitule} />
            </li>)}</ul>
            : <p className="fiche-none">Aucune intervention de restauration déclarée pour cette archive.</p>}
        {canManage && <div className="table-actions fiche-actions">
            <button type="button" className="btn small secondary" onClick={() => setCreating(true)}>Déclarer une intervention</button>
        </div>}
        {creating && <CreateRestorationDialog archiveId={archiveId} onClose={() => setCreating(false)} onCreated={restorations.refresh} />}
        {completing
            && <CompleteRestorationDialog restorationId={completing} onClose={() => setCompleting(null)} onDone={restorations.refresh} />}
    </div>;
}

function CreateRestorationDialog({ archiveId, onClose, onCreated }: { archiveId: string; onClose: () => void; onCreated: () => void }) {
    const { physicalArchives } = useSession();
    const [intitule, setIntitule] = useState('');
    const [constat, setConstat] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command(`/archives/${archiveId}/restorations`, { intitule, constat }, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(false);
        }
    };
    return <Modal title="Déclarer une intervention de restauration" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Intervention *" wide>
                    <input value={intitule} onChange={e => setIntitule(e.target.value)} required maxLength={500} />
                </Field>
                <Field label="Constat et intervention envisagée *" wide>
                    <textarea value={constat} onChange={e => setConstat(e.target.value)} required maxLength={4000} />
                </Field>
            </div>
            {Boolean(error) && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>
                    {busy ? <span className="spinner" /> : null} Déclarer
                </button>
            </footer>
        </form>
    </Modal>;
}

function CompleteRestorationDialog({ restorationId, onClose, onDone }: { restorationId: string; onClose: () => void; onDone: () => void }) {
    const { physicalArchives } = useSession();
    const [compteRendu, setCompteRendu] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command(`/restorations/${restorationId}/advance`, { compteRendu }, crypto.randomUUID(), 'POST');
            onDone();
            onClose();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(false);
        }
    };
    return <Modal title="Clore l’intervention" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Compte rendu *" wide hint="Requis pour clore l’intervention.">
                    <textarea value={compteRendu} onChange={e => setCompteRendu(e.target.value)} required maxLength={4000} />
                </Field>
            </div>
            {Boolean(error) && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>{busy ? <span className="spinner" /> : null} Clore</button>
            </footer>
        </form>
    </Modal>;
}
