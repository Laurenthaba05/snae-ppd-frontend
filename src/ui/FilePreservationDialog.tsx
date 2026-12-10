import React, { useState } from 'react';
import { useSession } from '../auth/session';
import type { PreservationEvent } from '../core/types';
import { Badge, Busy, Empty, ErrorNotice, Field, formatDate, Modal, useResource } from './components';
import { OptionalFields, useOptionalFields } from './OptionalFields';
import { useWorkspace } from './workspace';

// une seule chaîne : la traduction reconnaît la phrase entière
const WHAT = 'Événements techniques consignés sur ce fichier (migration de format, rafraîchissement de support, vérification de fixité…).';

/** Le journal de préservation d'un fichier : ce qui lui a été fait, et la consignation d'une nouvelle intervention. */
export function PreservationDialog({ fileId, canManage, onClose }: { fileId: string; canManage: boolean; onClose: () => void }) {
    const { records, preservationPlanning } = useSession();
    const { scope } = useWorkspace();
    const extra = useOptionalFields('preservationDetails');
    const [agentId, setAgentId] = useState('');
    const agentsQ = useResource(s => canManage ? preservationPlanning!.agents(scope.institutionId, false, s) : Promise.resolve([]),
        'event-agents:' + scope.institutionId + ':' + canManage);
    const q = useResource<PreservationEvent[]>(s => records!.preservationEvents(fileId, s), 'preservation:' + fileId);
    const [typeEvenement, setTypeEvenement] = useState('MIGRATION_FORMAT');
    const [resultat, setResultat] = useState('SUCCES');
    const [outil, setOutil] = useState('');
    const [versionOutil, setVersionOutil] = useState('');
    const [description, setDescription] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true); setError(null);
        try {
            await records!.recordPreservationEvent(fileId, typeEvenement, resultat, outil.trim() || null, versionOutil.trim() || null,
                description.trim() || null, { ...extra.payload(), agentId: agentId || null });
            setOutil(''); setVersionOutil(''); setDescription(''); setAgentId(''); extra.reset();
            q.refresh();
        } catch (err) { setError(err); } finally { setBusy(false); }
    };
    const agentName = (id: string) => agentsQ.data?.find(a => a.id === id)?.name ?? id;
    return <Modal title="Journal de préservation" onClose={onClose} locked={busy}
        subtitle={WHAT}>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} /> : q.data?.length ?
            <div className="table-scroll"><table>
                <thead><tr><th>Type</th><th>Résultat</th><th>Outil</th><th>Date</th></tr></thead>
                <tbody>{q.data.map(ev => <tr key={ev.id}>
                    <td><Badge value={ev.typeEvenement} /></td>
                    <td><Badge value={ev.resultat} /></td>
                    <td>{ev.outil ?? '—'}{ev.versionOutil ? ' v' + ev.versionOutil : ''}</td>
                    <td>{formatDate(ev.dateEvenement)}
                        {(ev.description || ev.agentId || ev.source || ev.destination) && <details><summary>Détails</summary>
                            {ev.description && <p>{ev.description}</p>}
                            {ev.agentId && <p>Agent : {agentName(ev.agentId)}</p>}
                            {ev.source && <><strong>État source</strong><pre>{JSON.stringify(ev.source, null, 2)}</pre></>}
                            {ev.destination && <><strong>Destination</strong><pre>{JSON.stringify(ev.destination, null, 2)}</pre></>}
                        </details>}
                    </td>
                </tr>)}</tbody>
            </table></div> : <Empty title="Aucun événement de préservation" icon="archive" />}
        {canManage && <form onSubmit={submit} className="form-grid">
            <Field label="Type *"><select value={typeEvenement} onChange={e => setTypeEvenement(e.target.value)}>
                <option value="MIGRATION_FORMAT">Migration de format</option>
                <option value="RAFRAICHISSEMENT_SUPPORT">Rafraîchissement de support</option>
                <option value="VERIFICATION_FIXITE">Vérification de fixité</option>
                <option value="NORMALISATION">Normalisation</option>
                <option value="AUTRE">Autre</option>
            </select></Field>
            <Field label="Résultat *"><select value={resultat} onChange={e => setResultat(e.target.value)}>
                <option value="SUCCES">Succès</option><option value="ECHEC">Échec</option><option value="PARTIEL">Partiel</option>
            </select></Field>
            <Field label="Agent de préservation" hint="Logiciel, équipement ou organisme PREMIS responsable de cette intervention.">
                <select aria-label="Agent de préservation" value={agentId} onChange={e => setAgentId(e.target.value)}
                    disabled={agentsQ.loading || busy}>
                    <option value="">Non renseigné</option>
                    {agentsQ.data?.filter(a => a.status === 'ACTIF').map(a =>
                        <option key={a.id} value={a.id}>{a.name}{a.version ? ' · ' + a.version : ''}</option>)}
                </select>
                {agentsQ.error ? <ErrorNotice error={agentsQ.error} onRetry={agentsQ.refresh} /> : null}
            </Field>
            <OptionalFields form={extra} disabled={busy} />
            <Field label="Outil" hint="Optionnel."><input value={outil} onChange={e => setOutil(e.target.value)} maxLength={255} /></Field>
            <Field label="Version de l’outil" hint="Optionnelle.">
                <input value={versionOutil} onChange={e => setVersionOutil(e.target.value)} maxLength={100} /></Field>
            <Field label="Description" wide hint="Optionnelle.">
                <textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={4000} /></Field>
            {Boolean(error) && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose}>Fermer</button>
                <button type="submit" className="btn primary" disabled={busy}>
                    {busy ? <span className="spinner" /> : null} Consigner l’événement</button>
            </footer>
        </form>}
    </Modal>;
}
