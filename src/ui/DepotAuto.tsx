import React, { useState } from 'react';
import { useSession } from '../auth/session';
import {
    STATE_LABELS, STATE_TABS, refusalText, type DepotReceived, type DepotSource, type ReceivedState,
} from '../core/depotAuto';
import { saveBlob } from '../core/download';
import { formatBytes } from '../core/format';
import { can } from '../core/policy';
import { AddDocumentDialog } from './AddDocumentDialog';
import { Badge, Busy, Empty, ErrorNotice, Field, Modal, Notice, PageHead, formatDate, useResource } from './components';
import { DepotSources } from './DepotSources';
import { navigate } from './navigation';
import { useWorkspace } from './workspace';

const PAGE_SIZE = 25;

/**
 * Le dépôt automatique : les fichiers que les scanners et les photocopieurs ont déposés dans leur dossier partagé. Le serveur
 * les a lus, contrôlés (nom, format, antivirus) et rangés dans la zone de réception ; ils n'y deviennent des documents que par
 * un geste : « Archiver » ou « Écarter ».
 */
export function DepotAutoPage() {
    const { me, depotAuto, epoch } = useSession();
    const { scope } = useWorkspace();
    const institutionId = scope.institutionId;
    const canSort = !!institutionId && can(me, 'DEPOT_AUTO_SORT', scope);
    const canManage = !!institutionId && can(me, 'DEPOT_AUTO_MANAGE', scope);
    const [tab, setTab] = useState<'recus' | 'sources'>('recus');
    const active = canSort && tab === 'recus' ? 'recus' : canManage ? 'sources' : 'recus';
    const sources = useResource<DepotSource[]>(
        signal => institutionId && (canSort || canManage) ? depotAuto!.sources(institutionId, signal) : Promise.resolve([]),
        `depot-sources:${institutionId}:${canSort}:${canManage}:${epoch}`);
    return <>
        <PageHead eyebrow="COLLECTE" title="Fichiers reçus"
            description="Les fichiers déposés par les scanners et les photocopieurs : triez-les, archivez-les ou écartez-les." />
        {!institutionId
            ? <Notice tone="warning">
                Choisissez une institution dans le périmètre de travail : les fichiers reçus sont ceux d’une institution.
            </Notice>
            : !canSort && !canManage
                ? <Notice tone="warning">
                    Cette section exige l’habilitation de trier les fichiers reçus ou de gérer les sources de dépôt.
                </Notice>
                : <>
                    {canSort && canManage &&
                        <div role="tablist" className="asset-tabs page-tabs" aria-label="Sections du dépôt automatique">
                            <button role="tab" type="button" aria-selected={active === 'recus'}
                                className={active === 'recus' ? 'active' : ''} onClick={() => setTab('recus')}>Fichiers reçus</button>
                            <button role="tab" type="button" aria-selected={active === 'sources'}
                                className={active === 'sources' ? 'active' : ''} onClick={() => setTab('sources')}>Sources de dépôt</button>
                        </div>}
                    {active === 'recus'
                        ? <Received institutionId={institutionId} sources={sources.data ?? []} />
                        : <DepotSources institutionId={institutionId} q={sources} />}
                </>}
    </>;
}

function Received({ institutionId, sources }: { institutionId: string; sources: DepotSource[] }) {
    const { depotAuto, epoch } = useSession();
    const [state, setState] = useState<ReceivedState>('PRET');
    const [sourceId, setSourceId] = useState('');
    const [offset, setOffset] = useState(0);
    const [preparing, setPreparing] = useState<string | null>(null);
    const [problem, setProblem] = useState<unknown>(null);
    const [archiving, setArchiving] = useState<{ item: DepotReceived; file: File } | null>(null);
    const [discarding, setDiscarding] = useState<DepotReceived | null>(null);
    const q = useResource(
        signal => depotAuto!.received(institutionId, { etat: state, sourceId: sourceId || undefined }, offset, PAGE_SIZE, signal),
        `depot-received:${institutionId}:${state}:${sourceId}:${offset}:${epoch}`);
    const items = q.data?.items ?? [];
    const total = q.data?.total ?? 0;
    const choose = (next: ReceivedState) => { setState(next); setOffset(0); };
    /** Le fichier reçu est téléchargé du serveur, puis proposé à « Ajouter un document » comme fichier du nouveau document. */
    const archive = async (item: DepotReceived) => {
        setPreparing(item.id); setProblem(null);
        try {
            const blob = await depotAuto!.content(item.id);
            setArchiving({ item, file: new File([blob], item.nomFichier, { type: item.typeMedia ?? blob.type }) });
        } catch (error) { setProblem(error); } finally { setPreparing(null); }
    };
    const download = async (item: DepotReceived) => {
        setPreparing(item.id); setProblem(null);
        try {
            saveBlob(await depotAuto!.content(item.id), item.nomFichier);
        } catch (error) { setProblem(error); } finally { setPreparing(null); }
    };
    return <section className="panel" aria-label="Fichiers reçus">
        <div className="table-toolbar">
            <div role="tablist" className="asset-tabs" aria-label="État des fichiers reçus">
                {STATE_TABS.map(value => <button key={value} role="tab" type="button" aria-selected={state === value}
                    className={state === value ? 'active' : ''} onClick={() => choose(value)}>
                    {STATE_LABELS[value]}{value === 'PRET' && q.data ? ' (' + q.data.aTrier + ')' : ''}</button>)}
            </div>
            <div className="field"><label htmlFor="depot-filter-source">Source</label>
                <select id="depot-filter-source" value={sourceId} onChange={event => { setSourceId(event.target.value); setOffset(0); }}>
                    <option value="">Toutes les sources</option>
                    {sources.map(source => <option key={source.id} value={source.id}>{source.nom}</option>)}
                </select></div>
        </div>
        {!!problem && <ErrorNotice error={problem} />}
        {q.loading && !q.data ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : items.length === 0 ? <Empty title={state === 'PRET' ? 'Rien à trier' : 'Aucun fichier'}
                description={state === 'PRET' ? 'Les fichiers déposés par les scanners apparaîtront ici dès que le serveur les aura lus.'
                    : 'Aucun fichier dans cet état.'} />
                : <>
                    <div className="table-scroll"><table>
                        <thead><tr><th>Reçu le</th><th>Fichier</th><th>Source</th><th>État</th>
                            <th><span className="sr-only">Actions</span></th></tr></thead>
                        <tbody>{items.map(item => <tr key={item.id}>
                            <td>{formatDate(item.recuLe)}</td>
                            <td><strong translate="no">{item.nomFichier}</strong>
                                <small className="cell-sub">{formatBytes(item.taille)}</small></td>
                            <td>{item.sourceNom}</td>
                            <td><Badge value={item.etat} label={STATE_LABELS[item.etat]} />
                                <small className="cell-sub">{detail(item)}</small></td>
                            <td><div className="table-actions">
                                {item.etat === 'PRET' && <>
                                    <button type="button" className="btn small primary" disabled={preparing === item.id}
                                        onClick={() => void archive(item)} aria-label={'Archiver ' + item.nomFichier}>
                                        {preparing === item.id ? 'Préparation…' : 'Archiver'}</button>
                                    <button type="button" className="btn small secondary" disabled={preparing === item.id}
                                        onClick={() => void download(item)}
                                        aria-label={'Télécharger ' + item.nomFichier}>Télécharger</button>
                                    <button type="button" className="btn small secondary" onClick={() => setDiscarding(item)}
                                        aria-label={'Écarter ' + item.nomFichier}>Écarter</button>
                                </>}
                                {item.etat === 'ARCHIVE' && item.documentId &&
                                    <button type="button" className="btn small secondary"
                                        onClick={() => navigate('/app/documents/' + item.documentId)}>Ouvrir le document</button>}
                            </div></td>
                        </tr>)}</tbody>
                    </table></div>
                    <div className="pager">
                        <button type="button" className="btn small secondary" disabled={offset === 0}
                            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Précédente</button>
                        <span>{offset + 1} à {offset + items.length} sur {total}</span>
                        <button type="button" className="btn small secondary" disabled={offset + items.length >= total}
                            onClick={() => setOffset(offset + PAGE_SIZE)}>Suivante</button>
                    </div>
                </>}
        {archiving && <AddDocumentDialog onClose={() => { setArchiving(null); q.refresh(); }} onChanged={() => undefined}
            received={{
                ...archiving,
                onArchived: documentId => depotAuto!.archive(archiving.item.id, archiving.item.version, documentId, crypto.randomUUID())
                    .then(done => { q.refresh(); return done; }),
            }} />}
        {discarding && <DiscardDialog item={discarding} onClose={() => setDiscarding(null)} onDone={q.refresh} />}
    </section>;
}

/** Ce que la ligne dit de plus que son état : pourquoi un fichier est refusé ou écarté, d'où vient un doublon. */
function detail(item: DepotReceived): string {
    switch (item.etat) {
        case 'REFUSE': return refusalText(item.motifCode);
        case 'ECARTE': return item.ecarteMotif ?? '';
        case 'DOUBLON': return 'Ce contenu avait déjà été reçu : il n’est pas gardé une seconde fois.';
        default: return '';
    }
}

function DiscardDialog({ item, onClose, onDone }: { item: DepotReceived; onClose: () => void; onDone: () => void }) {
    const { depotAuto } = useSession();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const valid = reason.trim().length >= 3;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || !valid) return;
        setBusy(true); setError(null);
        try {
            await depotAuto!.discard(item.id, item.version, reason.trim(), crypto.randomUUID());
            onDone(); onClose();
        } catch (failure) { setError(failure); } finally { setBusy(false); }
    };
    return <Modal title="Écarter ce fichier" subtitle={item.nomFichier} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <Notice>
                Le fichier n’est pas détruit : il reste conservé dans la zone de réception, mais il ne sera plus proposé au tri.
            </Notice>
            <Field label="Pourquoi l’écarter ? *" hint="Par exemple : mauvais dossier, page blanche, hors du périmètre de l’institution.">
                <input value={reason} onChange={event => setReason(event.target.value)} maxLength={300} disabled={busy} required />
            </Field>
            {!!error && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !valid}>Écarter le fichier</button>
            </footer>
        </form>
    </Modal>;
}
