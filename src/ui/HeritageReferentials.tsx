import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { can } from '../core/policy';
import { PAGE_SIZE, listTabs, matches, pageOf, valueDomain } from '../core/referentialList';
import type { ListKey } from '../core/referentialList';
import type { HeritageReference, HistoricalEvent, Place, Subject } from '../core/types';
import type { DetailResource } from '../api/resourceDetails';
import { StatusTabs } from './CatalogList';
import { Busy, Empty, ErrorNotice, Pagination, useResource } from './components';
import { FilterBar } from './FilterBar';
import { CreateHistoricalEventDialog, CreatePlaceDialog, CreateSubjectDialog } from './HeritageReferentialDialogs';
import { HeritageReferenceDialog } from './HeritageReferenceDialog';
import { EventRowItem, PlaceRowItem, SubjectRowItem, ValueRowItem } from './HeritageReferentialRow';
import { ResourceDetailsDialog } from './ResourceDetails';
import { useDebouncedValue } from './useDebouncedValue';

/** Ce qui distingue une liste d'une autre à l'écran : ses mots, et ce qu'elle dit quand elle est vide. */
interface Words { search: string; placeholder: string; one: string; many: string; emptyTitle: string; emptyHint: string }

/** Une liste lue en entier : la recherche, les lignes, le total et les pages se font ici, à l'écran. */
function ReferentialList<T>({ cacheKey, load, fields, idOf, words, create, row }: {
    cacheKey: string; load: (signal: AbortSignal) => Promise<T[]>; fields: (item: T) => Array<string | null>;
    idOf: (item: T) => string; words: Words; create?: { text: string; onClick: () => void }; row: (item: T) => React.ReactNode;
}) {
    const [text, setText] = useState('');
    const [page, setPage] = useState(0);
    const query = useDebouncedValue(text.trim(), 300);
    useEffect(() => setPage(0), [query]);
    const q = useResource<T[]>(load, cacheKey);
    const everything = q.data ?? [];
    const found = query ? everything.filter(item => matches(query, fields(item))) : everything;
    const shown = pageOf(found, page);
    const searchBar = <FilterBar search={{ name: words.search, placeholder: words.placeholder, value: text, onChange: setText }}
        filters={[]} chips={[]} onSet={() => undefined} onClear={() => undefined} create={create} />;
    return <>
        {searchBar}
        {q.loading && !q.data ? <Busy /> : q.error
            ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh} /></div>
            : found.length === 0
                ? <Empty title={words.emptyTitle} description={query ? 'Aucun résultat pour cette recherche.' : words.emptyHint} />
                : <>
                    <p className="list-count" role="status">{found.length} {found.length > 1 ? words.many : words.one}</p>
                    <ul className="catalog-list">
                        {shown.items.map(item => <React.Fragment key={idOf(item)}>{row(item)}</React.Fragment>)}
                    </ul>
                    {found.length > PAGE_SIZE && <div className="catalog-foot">
                        <Pagination page={page} hasMore={shown.hasMore} onChange={setPage} count={shown.items.length} />
                    </div>}
                </>}
    </>;
}

type Creating = 'place' | 'event' | 'subject' | null;
interface Viewing { resource: DetailResource; id: string; title: string }

const PLACES: Words = { search: 'Chercher un lieu', placeholder: 'Chercher un lieu…', one: 'lieu', many: 'lieux',
    emptyTitle: 'Aucun lieu', emptyHint: 'Créez le premier lieu du référentiel.' };
const EVENTS: Words = { search: 'Chercher un événement', placeholder: 'Chercher un événement…',
    one: 'événement', many: 'événements', emptyTitle: 'Aucun événement historique',
    emptyHint: 'Créez le premier événement du référentiel.' };
const SUBJECTS: Words = { search: 'Chercher un sujet', placeholder: 'Chercher un sujet…', one: 'sujet', many: 'sujets',
    emptyTitle: 'Aucun sujet', emptyHint: 'Créez le premier sujet du référentiel.' };
const VALUES: Words = { search: 'Chercher une valeur', placeholder: 'Chercher une valeur…', one: 'valeur', many: 'valeurs',
    emptyTitle: 'Aucune référence', emptyHint: 'Aucune valeur dans cette liste.' };

/** Les référentiels du patrimoine : une liste à la fois, choisie d'un clic, avec sa recherche, ses lignes et sa fenêtre. */
export function ReferentialsPanel() {
    const { me, heritage, epoch } = useSession();
    const [list, setList] = useState<ListKey>('LIEUX');
    const [creating, setCreating] = useState<Creating>(null);
    const [viewing, setViewing] = useState<Viewing | null>(null);
    const [editing, setEditing] = useState<HeritageReference | null>(null);
    const [revision, setRevision] = useState(0);
    const canManage = can(me, 'HERITAGE_CATALOG_MANAGE', {});
    const refresh = () => setRevision(n => n + 1);
    const key = `${list}:${epoch}:${revision}`;
    const domain = valueDomain(list);
    const view = (resource: DetailResource, id: string, title: string) => () => setViewing({ resource, id, title });
    const add = (text: string, what: Creating) => canManage ? { text, onClick: () => setCreating(what) } : undefined;
    return <section className="panel" aria-label="Référentiels">
        <div className="section-heading"><h3>Référentiels</h3></div>
        <p className="list-intro is-inside">
            Les listes que proposent les fiches des biens et des documents : lieux, événements historiques, sujets,
            puis les listes de valeurs.
        </p>
        <div className="list-status-bar">
            <StatusTabs tabs={listTabs()} value={list} label="Liste" onChange={next => setList(next as ListKey)} />
        </div>
        {list === 'LIEUX' && <ReferentialList<Place> key={list} cacheKey={'places:' + key} load={s => heritage!.places(s)}
            words={PLACES} idOf={p => p.id} fields={p => [p.nom, p.typeLieu, p.description]} create={add('Créer un lieu', 'place')}
            row={p => <PlaceRowItem row={p} onOpen={view('heritagePlace', p.id, p.nom)} />} />}
        {list === 'EVENEMENTS' && <ReferentialList<HistoricalEvent> key={list} cacheKey={'events:' + key}
            load={s => heritage!.historicalEvents(s)} words={EVENTS} idOf={e => e.id} fields={e => [e.titre, e.description]}
            create={add('Créer un événement', 'event')}
            row={e => <EventRowItem row={e} onOpen={view('heritageEvent', e.id, e.titre)} />} />}
        {list === 'SUJETS' && <ReferentialList<Subject> key={list} cacheKey={'subjects:' + key} load={s => heritage!.subjects(s)}
            words={SUBJECTS} idOf={s => s.id} fields={s => [s.terme, s.vocabulaire, s.definition]}
            create={add('Créer un sujet', 'subject')}
            row={s => <SubjectRowItem row={s} onOpen={view('heritageSubject', s.id, s.terme)} />} />}
        {domain && <ReferentialList<HeritageReference> key={list} cacheKey={'values:' + key} load={s => heritage!.references(domain, s)}
            words={VALUES} idOf={v => v.code} fields={v => [v.libelle, v.code, v.description]}
            row={v => <ValueRowItem row={v} onOpen={() => setEditing(v)} />} />}
        {creating === 'place' && <CreatePlaceDialog onClose={() => setCreating(null)} onCreated={refresh} />}
        {creating === 'event' && <CreateHistoricalEventDialog onClose={() => setCreating(null)} onCreated={refresh} />}
        {creating === 'subject' && <CreateSubjectDialog onClose={() => setCreating(null)} onCreated={refresh} />}
        {viewing && <ResourceDetailsDialog resource={viewing.resource} id={viewing.id} title={viewing.title}
            onClose={() => setViewing(null)} />}
        {editing && <HeritageReferenceDialog reference={editing} readOnly={!canManage}
            onClose={() => setEditing(null)} onDone={refresh} />}
    </section>;
}
