import React, { useState } from 'react';
import { COUNTED_FOLDERS, MAX_LEVEL, ancestorsOf, emptyHint, folderCount, isClosed } from '../core/dossierContents';
import { formatBytes } from '../core/format';
import { volumetrySummary, type Volumetry } from '../core/recordInfo';
import type { Dossier, Page, RecordDocument } from '../core/types';
import { Badge, Busy, ErrorNotice, Pagination, useResource } from './components';
import { Icon } from './icons';
import { navigate } from './navigation';
import './DossierContents.css';

/** Les quatre lectures dont la page a besoin ; `RecordsApi` les fournit. */
export interface DossierReader {
    dossier(id: string, signal?: AbortSignal): Promise<Dossier>;
    dossierChildren(id: string, signal?: AbortSignal): Promise<Dossier[]>;
    dossierDocuments(id: string, params: { page: number; size: number }, signal?: AbortSignal): Promise<Page<RecordDocument>>;
    dossierVolumetry(id: string, signal?: AbortSignal): Promise<Volumetry>;
}

const PAGE_SIZE = 20;
const openDossier = (id: string) => navigate('/app/dossiers/' + id);

function Path({ dossier: d, reader, session }: { dossier: Dossier; reader: DossierReader; session: number }) {
    const path = useResource(signal => ancestorsOf(d.parentId, id => reader.dossier(id, signal)),
        `dossier-path:${d.id}:${d.parentId ?? ''}:${session}`);
    return <nav className="dossier-path" aria-label="Emplacement du dossier">
        {path.data?.truncated && <span>…<Icon name="chevron" size={13} /></span>}
        {(path.data?.items ?? []).map(a => <span key={a.id}>
            <button type="button" className="text-link" translate="no" onClick={() => openDossier(a.id)}>{a.title}</button>
            <Icon name="chevron" size={13} />
        </span>)}
        <span aria-current="page" translate="no">{d.title}</span>
    </nav>;
}

function DocumentRow({ document: x }: { document: RecordDocument }) {
    return <li><div className="dossier-row">
        <span className="dossier-toggle" />
        <span className="dossier-icon document"><Icon name="document" size={18} /></span>
        <button type="button" className="dossier-name" onClick={() => navigate('/app/documents/' + x.id)}>
            <strong translate="no">{x.title}</strong> <small translate="no">{x.reference}</small>
        </button>
        <span className="dossier-count" />
        <Badge value={x.archivalStatus} />
    </div></li>;
}

interface FolderProps { folder: Dossier; reader: DossierReader; session: number; counted: boolean }

function FolderRow({ folder: f, reader, session, counted }: FolderProps) {
    const [open, setOpen] = useState(false);
    const volumetry = useResource(signal => counted ? reader.dossierVolumetry(f.id, signal) : Promise.resolve(null),
        `dossier-count:${f.id}:${counted}:${session}`);
    return <li>
        <div className="dossier-row">
            <button type="button" className="dossier-toggle" aria-expanded={open} onClick={() => setOpen(!open)}
                aria-label={open ? `Replier ${f.reference}` : `Déplier ${f.reference}`}>
                <Icon name={open ? 'chevronDown' : 'chevron'} size={15} />
            </button>
            <span className="dossier-icon folder"><Icon name="folder" size={19} /></span>
            <button type="button" className="dossier-name" onClick={() => openDossier(f.id)}>
                <strong translate="no">{f.title}</strong> <small translate="no">{f.reference}</small>
            </button>
            <span className="dossier-count">
                {volumetry.data && folderCount(volumetry.data).map(part => <span key={part}>{part}</span>)}</span>
            <Badge value={f.businessStatus} />
        </div>
        {open && <FolderPreview folder={f} reader={reader} session={session} />}
    </li>;
}

/** Ce que montre un sous-dossier déplié : ses sous-dossiers et ses premiers documents. */
function FolderPreview({ folder: f, reader, session }: { folder: Dossier; reader: DossierReader; session: number }) {
    const folders = useResource(signal => reader.dossierChildren(f.id, signal), `dossier-children:${f.id}:${session}`);
    const documents = useResource(signal => reader.dossierDocuments(f.id, { page: 0, size: PAGE_SIZE }, signal),
        `dossier-preview:${f.id}:${session}`);
    if (folders.error) return <ErrorNotice error={folders.error} onRetry={folders.refresh} />;
    if (documents.error) return <ErrorNotice error={documents.error} onRetry={documents.refresh} />;
    if (!folders.data || !documents.data) return <Busy />;
    const empty = folders.data.length === 0 && documents.data.items.length === 0;
    return <ul className="dossier-tree nested">
        {folders.data.map((c, i) =>
            <FolderRow key={c.id} folder={c} reader={reader} session={session} counted={i < COUNTED_FOLDERS} />)}
        {documents.data.items.map(x => <DocumentRow key={x.id} document={x} />)}
        {empty && <li className="dossier-nothing">Rien à voir dans ce sous-dossier.</li>}
        {documents.data.hasMore && <li className="dossier-nothing">
            <button type="button" className="text-link" onClick={() => openDossier(f.id)}>
                Voir tous les documents de ce sous-dossier</button>
        </li>}
    </ul>;
}

export interface DossierContentsProps {
    dossier: Dossier;
    reader: DossierReader;
    /** Change à chaque session : les lectures repartent de zéro. */
    session: number;
    mayAddDocument: boolean;
    mayAddFolder: boolean;
    onAddDocument: () => void;
    onCreateFolder: () => void;
}

/** Le contenu d'un dossier : son emplacement, les gestes utiles, puis ses sous-dossiers (dépliables) et ses documents. */
export function DossierContents(props: DossierContentsProps) {
    const { dossier: d, reader, session, mayAddDocument, mayAddFolder, onAddDocument, onCreateFolder } = props;
    const [selection, setSelection] = useState({ dossierId: d.id, page: 0 });
    const page = selection.dossierId === d.id ? selection.page : 0;
    const folders = useResource(signal => reader.dossierChildren(d.id, signal), `dossier-children:${d.id}:${session}`);
    const documents = useResource(signal => reader.dossierDocuments(d.id, { page, size: PAGE_SIZE }, signal),
        `dossier-documents:${d.id}:${page}:${session}`);
    const volumetry = useResource(signal => reader.dossierVolumetry(d.id, signal), `dossier-total:${d.id}:${session}`);
    const closed = isClosed(d);
    const document = mayAddDocument && !closed, folder = mayAddFolder && !closed && (d.level ?? 1) < MAX_LEVEL;
    const empty = folders.data?.length === 0 && documents.data?.items.length === 0 && page === 0;
    // pas de bouton en tête tant qu'on ne sait pas si le dossier est vide : il changerait de place sous la main
    const known = page > 0 || ((!!folders.data || !!folders.error) && (!!documents.data || !!documents.error));
    const actions = (document || folder) && <div className="table-actions">
        {document && <button type="button" className="btn small primary" onClick={onAddDocument}>
            <Icon name="plus" size={15} />Ajouter un document</button>}
        {folder && <button type="button" className={'btn small ' + (document ? 'secondary' : 'primary')} onClick={onCreateFolder}>
            <Icon name="folderPlus" size={15} />Créer un sous-dossier</button>}
    </div>;
    return <section className="panel dossier-contents" aria-label="Contenu du dossier">
        <div className="section-heading"><h3>Contenu du dossier</h3>{known && !empty && actions}</div>
        <div className="dossier-body">
            {d.parentId && <Path dossier={d} reader={reader} session={session} />}
            {folders.error ? <ErrorNotice error={folders.error} onRetry={folders.refresh} />
                : documents.error ? <ErrorNotice error={documents.error} onRetry={documents.refresh} />
                : !folders.data || !documents.data ? <Busy />
                : empty ? <div className="dossier-empty">
                    <span className="dossier-empty-icon"><Icon name="folder" size={30} /></span>
                    <h4>Ce dossier est vide</h4>
                    <p>{emptyHint(closed, document, folder)}</p>
                    {actions}
                </div>
                : <>
                    <p className="dossier-summary">
                        {volumetry.data && <span>{volumetrySummary(volumetry.data)}</span>}
                        {!!volumetry.data?.totalBytes && <span>{formatBytes(volumetry.data.totalBytes)}</span>}
                        {closed && <span>Dossier clos : on n’y ajoute plus rien.</span>}
                    </p>
                    <ul className="dossier-tree">
                        {folders.data.map((c, i) =>
                            <FolderRow key={c.id} folder={c} reader={reader} session={session} counted={i < COUNTED_FOLDERS} />)}
                        {documents.data.items.map(x => <DocumentRow key={x.id} document={x} />)}
                    </ul>
                    {(page > 0 || documents.data.hasMore) && <Pagination page={page} hasMore={documents.data.hasMore}
                        count={documents.data.items.length} onChange={next => setSelection({ dossierId: d.id, page: next })} />}
                </>}
            <p className="dossier-note">Seul ce que vous avez le droit de voir est affiché.</p>
        </div>
    </section>;
}
