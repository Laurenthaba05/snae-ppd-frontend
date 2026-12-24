import React, { useMemo, useState } from 'react';
import { ArchivesApi } from '../api/archives';
import { useSession } from '../auth/session';
import { VIA_TEXT, functionPath, type FunctionDocumentPage, type FunctionView } from '../core/archivalFunctions';
import { can } from '../core/policy';
import { Badge, Busy, Empty, ErrorNotice, Field, Notice, useResource } from './components';
import { navigate } from './navigation';
import './FunctionSearch.css';

/** Les documents d'une mission : ceux que décrivent les fonds, dossiers et pièces reliés à la fonction ou à ses sous-fonctions. */
export function FunctionSearch({ institution, initial }: { institution: string | null; initial: string | null }) {
    const { me } = useSession();
    if (!institution) return <div className="panel-padding"><Notice>
        Sélectionnez une institution dans le filtre de l’espace de travail pour chercher par fonction.</Notice></div>;
    if (!can(me, 'ARCHIVAL_DESCRIPTION_READ', { institutionId: institution })) return <div className="panel-padding">
        <Notice tone="warning">Une habilitation de lecture des fonds de cette institution est nécessaire.</Notice></div>;
    return <FunctionDocuments key={institution} institution={institution} initial={initial} />;
}

function FunctionDocuments({ institution, initial }: { institution: string; initial: string | null }) {
    const { records, epoch } = useSession();
    const api = useMemo(() => new ArchivesApi(records!.transport), [records]);
    const [selected, setSelected] = useState(initial ?? '');
    const [page, setPage] = useState(0);
    const functions = useResource<FunctionView[]>(signal => api.functions(institution, signal), `search-functions:${institution}:${epoch}`);
    const choices = useMemo(() => (functions.data ?? []).map(f => ({ id: f.id, name: functionPath(f, functions.data!) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr')), [functions.data]);
    const chosen = choices.some(f => f.id === selected) ? selected : '';
    const q = useResource<FunctionDocumentPage | null>(
        signal => chosen ? api.functionDocuments(chosen, page, signal) : Promise.resolve(null),
        `search-function-documents:${chosen}:${page}:${epoch}`);
    if (functions.loading) return <Busy />;
    if (functions.error) return <div className="panel-padding"><ErrorNotice error={functions.error} onRetry={functions.refresh} /></div>;
    if (!choices.length) return <Empty title="Aucune fonction dans cette institution"
        description="Les fonctions se créent dans « Fonds et producteurs », onglet « Fonctions »." />;
    const items = q.data?.items ?? [];
    return <div className="function-search">
        <div className="form-grid">
            <Field label="Fonction" wide hint="La mission dont relèvent les documents ; ses sous-fonctions sont comprises.">
                <select value={chosen} onChange={e => { setSelected(e.target.value); setPage(0); }}>
                    <option value="">Choisir une fonction</option>
                    {choices.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select></Field>
        </div>
        {!chosen ? null : q.loading ? <Busy />
            : q.error ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh} /></div>
            : !items.length ? <Empty title="Aucun document pour cette fonction"
                description="Reliez la fonction à un fonds, un dossier ou une pièce dans « Fonds et producteurs »." />
            : <>
                <div className="table-scroll"><table>
                    <thead><tr><th>Document</th><th>État</th><th>Rattaché</th></tr></thead>
                    <tbody>{items.map(d => <tr key={d.id}>
                        <td><button type="button" className="record-name" onClick={() => navigate('/app/documents/' + d.id)}>
                            <strong>{d.title}</strong></button><small className="cell-sub">{d.reference}</small></td>
                        <td><Badge value={d.businessStatus} /></td>
                        <td>{VIA_TEXT[d.viaLevel](d.viaTitle)}</td>
                    </tr>)}</tbody>
                </table></div>
                <div className="pagination"><span>Page {page + 1}</span><div>
                    <button type="button" className="btn small secondary" disabled={page === 0}
                        onClick={() => setPage(p => p - 1)}>Précédente</button>
                    <button type="button" className="btn small secondary" disabled={!q.data?.hasMore}
                        onClick={() => setPage(p => p + 1)}>Suivante</button>
                </div></div>
            </>}
    </div>;
}
