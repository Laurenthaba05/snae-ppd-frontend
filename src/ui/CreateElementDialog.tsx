import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { emptyElementForm, elementRequest, formWithArchive, hasSource, type ElementForm } from '../core/digitizationElement';
import type { ScanLot } from '../core/types';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { ErrorNotice, Field, Modal, useResource } from './components';
import { OptionalFields, useOptionalFields } from './OptionalFields';
import { PaperOriginalPicker } from './PaperOriginalPicker';

/**
 * Créer un élément à numériser : on choisit l'original papier et/ou le document par leur nom, jamais par un identifiant.
 * La recherche est limitée à l'institution (et au service) du projet : le serveur n'accepte pas de source d'une autre origine.
 */
export function CreateElementDialog({ projectId, scope, onClose, onCreated }: {
    projectId: string;
    /** D'où vient le projet ; vide pour un ancien projet national, où toutes les sources lisibles sont proposées. */
    scope: { institutionId: string | null; departmentId: string | null };
    onClose: () => void;
    onCreated: () => void;
}) {
    const extra = useOptionalFields('elementOrder');
    const { digitization, epoch } = useSession();
    const [form, setForm] = useState<ElementForm>(emptyElementForm);
    const change = (patch: Partial<ElementForm>) => setForm(previous => ({ ...previous, ...patch }));
    const lotsQ = useResource<ScanLot[]>(s => digitization!.lotsByProject(projectId, s), 'element-lots:' + projectId + ':' + epoch);
    const openLots = (lotsQ.data ?? []).filter(l => l.statut === 'OUVERT');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = { ...extra.payload(), ...elementRequest(projectId, form) };
            await digitization!.command('/elements', body, crypto.randomUUID(), 'POST');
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
    const chooseLot = (lotId: string) => {
        const lot = openLots.find(l => l.id === lotId);
        change(lot ? { lotId, rectoVerso: lot.rectoVerso } : { lotId });
    };
    return <Modal title="Créer un élément à numériser" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <PaperOriginalPicker value={form.archive} institutionId={scope.institutionId ?? ''} departmentId={scope.departmentId}
                    disabled={busy} unlinkedOnly={false} onChange={archive => setForm(previous => formWithArchive(previous, archive))} />
                <ArchiveRecordPicker kind="documents" label="Document numérique" institution={scope.institutionId ?? ''}
                    department={scope.departmentId} value={form.documentId} disabled={busy}
                    onChange={documentId => change({ documentId })} />
                <p className="page-note span2">Choisissez l’original papier, le document numérique, ou les deux.</p>
                <Field label="Description de la source" wide>
                    <textarea value={form.descriptionSource} disabled={busy}
                        onChange={e => change({ descriptionSource: e.target.value })} />
                </Field>
                <Field label="Lot de numérisation" hint="Optionnel : réglages communs et suivi des pages">
                    <select value={form.lotId} onChange={e => chooseLot(e.target.value)} disabled={busy}>
                        <option value="">Aucun lot</option>
                        {openLots.map(l => <option key={l.id} value={l.id}>{l.code}{l.nom ? ' · ' + l.nom : ''}</option>)}
                    </select>
                </Field>
                <Field label="Pages attendues" hint="Optionnel : permet de détecter les pages manquantes">
                    <input type="number" min={1} max={100000} value={form.pagesAttendues} disabled={busy}
                        onChange={e => change({ pagesAttendues: e.target.value })} />
                </Field>
                <OptionalFields form={extra} disabled={busy} />
                <Field label="Faces">
                    <select value={form.rectoVerso ? 'oui' : 'non'} disabled={busy}
                        onChange={e => change({ rectoVerso: e.target.value === 'oui' })}>
                        <option value="non">Recto seul</option>
                        <option value="oui">Recto-verso</option>
                    </select>
                </Field>
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !hasSource(form)}>Créer</button>
            </footer>
        </form>
    </Modal>;
}
