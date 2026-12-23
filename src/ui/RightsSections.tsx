import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { LEVEL_LABELS } from '../core/communicability';
import { label } from '../core/format';
import { can } from '../core/policy';
import type { AccessRestriction, LegalSource, LegalStatus } from '../core/types';
import { Badge, Busy, CopyId, ErrorNotice, Field, Modal, Notice, formatDate, useResource } from './components';
import { OptionalFields, useOptionalFields } from './OptionalFields';
import { ResourceDetailsButton } from './ResourceDetails';
import { useWorkspace } from './workspace';

/** Les statuts juridiques d'un document et ses restrictions d'accès : deux rubriques de l'onglet « Accès & diffusion ». */
function useSources() {
    const { rights, epoch } = useSession();
    return useResource<LegalSource[]>(s => rights!.sources(s), 'rights-sources:' + epoch).data ?? [];
}

export function LegalStatuses({ documentId, onList }: { documentId: string; onList?: (list: LegalStatus[]) => void }) {
    const { me, rights, epoch } = useSession();
    const { scope } = useWorkspace();
    const [adding, setAdding] = useState(false);
    const sources = useSources();
    const q = useResource<LegalStatus[]>(s => rights!.documentStatuses(documentId, s), 'legal-statuses:' + documentId + epoch);
    useEffect(() => { if (q.data) onList?.(q.data); }, [q.data, onList]);
    return <div className="access-section">
        {can(me, 'RIGHTS_STATUS_MANAGE', scope) && <div className="access-actions">
            <button type="button" className="btn small secondary" onClick={() => setAdding(true)}>Ajouter un statut</button>
        </div>}
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/>
            : q.data?.length ? <div className="table-scroll"><table>
                <thead><tr><th>Type</th><th>Titulaire</th><th>Justification</th></tr></thead>
                <tbody>{q.data.map(s => <tr key={s.id}>
                    <td>{label('legalStatus', s.typeStatut)}<ResourceDetailsButton resource="legalStatus" id={s.id} /></td>
                    <td>{s.titulaire ?? '—'}</td><td>{s.justification ?? '—'}</td>
                </tr>)}</tbody>
            </table></div> : <p className="access-empty">Aucun statut juridique</p>}
        {adding && <CreateStatusDialog documentId={documentId} sources={sources} onClose={() => setAdding(false)} onCreated={q.refresh}/>}
    </div>;
}

export function AccessRestrictions({ documentId, reload = 0, onList }: {
    documentId: string;
    /** Change quand un autre geste (un délai appliqué) a pu poser ou annuler une restriction. */
    reload?: number;
    onList?: (list: AccessRestriction[]) => void;
}) {
    const { me, rights, epoch } = useSession();
    const { scope } = useWorkspace();
    const canManage = can(me, 'RIGHTS_RESTRICTION_MANAGE', scope);
    const [opening, setOpening] = useState(false);
    const [releasing, setReleasing] = useState<AccessRestriction | null>(null);
    const sources = useSources();
    const q = useResource<AccessRestriction[]>(s => rights!.documentRestrictions(documentId, s),
        'access-restrictions:' + documentId + epoch + ':' + reload);
    useEffect(() => { if (q.data) onList?.(q.data); }, [q.data, onList]);
    return <div className="access-section">
        {canManage && <div className="access-actions">
            <button type="button" className="btn small secondary" onClick={() => setOpening(true)}>Ouvrir une restriction</button>
        </div>}
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/>
            : q.data?.length ? <div className="table-scroll"><table>
                <thead><tr><th>Niveau</th><th>Statut</th><th>Motif</th><th>Ouverte le</th>
                    <th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{q.data.map(r => <tr key={r.id}>
                    <td>{LEVEL_LABELS[r.niveau] ?? r.niveau}<ResourceDetailsButton resource="restriction" id={r.id} /></td>
                    <td><Badge value={r.statut}/></td><td>{r.motif}</td><td>{formatDate(r.dateDebut)}</td>
                    <td>{r.statut === 'ACTIF' && canManage
                        && <button type="button" className="btn small danger-outline" onClick={() => setReleasing(r)}>Lever</button>}</td>
                </tr>)}</tbody>
            </table></div> : <p className="access-empty">Aucune restriction d’accès</p>}
        {opening && <OpenRestrictionDialog documentId={documentId} sources={sources} onClose={() => setOpening(false)}
            onCreated={q.refresh}/>}
        {releasing && <ReleaseRestrictionDialog restriction={releasing} onClose={() => setReleasing(null)} onReleased={q.refresh}/>}
    </div>;
}

function SourceField({ sources, value, busy, onChange }: {
    sources: LegalSource[]; value: string; busy: boolean; onChange: (id: string) => void;
}) {
    return <Field label="Source juridique" wide hint="Optionnelle">
        <select value={value} onChange={e => onChange(e.target.value)} disabled={busy}>
            <option value="">Aucune</option>
            {sources.map(s => <option key={s.id} value={s.id}>{s.reference}</option>)}
        </select>
    </Field>;
}

interface DocumentDialogProps {
    documentId: string;
    sources: LegalSource[];
    onClose: () => void;
    onCreated: () => void;
}

function CreateStatusDialog({ documentId, sources, onClose, onCreated }: DocumentDialogProps) {
    const { rights } = useSession();
    const [typeStatut, setTypeStatut] = useState('');
    const [titulaire, setTitulaire] = useState('');
    const [sourceJuridiqueId, setSourceJuridiqueId] = useState('');
    const [justification, setJustification] = useState('');
    const [receipt, setReceipt] = useState<{ id: string; fichierId: string | null } | null>(null);
    const extra = useOptionalFields('status');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = {
                ...extra.payload(), documentId: extra.values.fichierId?.trim() ? null : documentId, typeStatut: typeStatut.trim(),
                titulaire: titulaire.trim() || null, sourceJuridiqueId: sourceJuridiqueId || null,
                justification: justification.trim() || null
            };
            const saved = await rights!.command<{ id: string; fichierId: string | null }>('/statuses', body, crypto.randomUUID(), 'POST');
            onCreated();
            setReceipt(saved);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    if (receipt) return <Modal title="Statut juridique enregistré" onClose={onClose}>
        <Notice>Le statut a été enregistré pour {receipt.fichierId ? 'le fichier ' + receipt.fichierId : 'ce document'}.
            {' '}{receipt.fichierId
                ? 'Les statuts de fichiers ne figurent pas dans la liste des statuts du document ; conservez cet identifiant.'
                : ''}</Notice>
        <CopyId value={receipt.id}/>
        <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose}>Fermer</button></footer>
    </Modal>;
    return <Modal title="Ajouter un statut juridique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Type de statut" hint="Ex. DROIT_AUTEUR, DOMAINE_PUBLIC">
                    <input value={typeStatut} onChange={e => setTypeStatut(e.target.value)} required maxLength={50}
                        disabled={busy}/></Field>
                <Field label="Titulaire" hint="Optionnel">
                    <input value={titulaire} onChange={e => setTitulaire(e.target.value)} maxLength={255} disabled={busy}/></Field>
                <SourceField sources={sources} value={sourceJuridiqueId} busy={busy} onChange={setSourceJuridiqueId}/>
                <Field label="Justification" wide>
                    <textarea value={justification} onChange={e => setJustification(e.target.value)} disabled={busy}/></Field>
                <details className="span2"><summary>Informations complémentaires</summary>
                    <div className="form-grid"><OptionalFields form={extra} disabled={busy}/></div></details>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Ajouter</button>
            </footer>
        </form>
    </Modal>;
}

function OpenRestrictionDialog({ documentId, sources, onClose, onCreated }: DocumentDialogProps) {
    const { rights } = useSession();
    const [niveau, setNiveau] = useState('RESTREINT');
    const [motif, setMotif] = useState('');
    const [autorite, setAutorite] = useState('');
    const [sourceJuridiqueId, setSourceJuridiqueId] = useState('');
    const extra = useOptionalFields('restriction');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = {
                ...extra.payload(), niveau, motif: motif.trim(), autorite: autorite.trim() || null,
                sourceJuridiqueId: sourceJuridiqueId || null
            };
            await rights!.command(`/documents/${documentId}/restrictions`, body, crypto.randomUUID(), 'POST');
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
    return <Modal title="Ouvrir une restriction d’accès" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Niveau"><select value={niveau} onChange={e => setNiveau(e.target.value)} disabled={busy}>
                    <option value="RESTREINT">Restreint</option><option value="CONFIDENTIEL">Confidentiel</option>
                    <option value="SECRET">Secret</option>
                </select></Field>
                <Field label="Autorité" hint="Optionnelle">
                    <input value={autorite} onChange={e => setAutorite(e.target.value)} maxLength={255} disabled={busy}/></Field>
                <SourceField sources={sources} value={sourceJuridiqueId} busy={busy} onChange={setSourceJuridiqueId}/>
                <Field label="Motif" wide>
                    <textarea value={motif} onChange={e => setMotif(e.target.value)} required maxLength={4000} disabled={busy}/></Field>
                <details className="span2"><summary>Informations complémentaires</summary>
                    <div className="form-grid"><OptionalFields form={extra} disabled={busy}/></div></details>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Ouvrir</button>
            </footer>
        </form>
    </Modal>;
}

export function ReleaseRestrictionDialog({ restriction, onClose, onReleased }: {
    restriction: AccessRestriction;
    onClose: () => void;
    onReleased: () => void;
}) {
    const { rights } = useSession();
    const [releaseReference, setReleaseReference] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const body = { releaseReference: releaseReference.trim() };
            await rights!.command(`/restrictions/${restriction.id}/release`, body, crypto.randomUUID(), 'POST');
            onReleased();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Lever la restriction" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Référence de levée" wide>
                    <input value={releaseReference} onChange={e => setReleaseReference(e.target.value)} required maxLength={255}
                        disabled={busy}/></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy}>Lever</button>
            </footer>
        </form>
    </Modal>;
}
