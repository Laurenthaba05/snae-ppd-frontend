import { ContentSearchPanel } from '../ui/ContentSearchPanel';
import { FunctionSearch } from '../ui/FunctionSearch';
import { SearchElsewhere } from '../ui/SearchElsewhere';
import { SearchFilters } from '../ui/SearchFilters';
import { SearchOcrPreview } from '../ui/SearchOcrPreview';
import { SearchResults } from '../ui/SearchResults';
import { PersistentDocumentLookup } from '../ui/PersistentDocumentLookup';
import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Notice } from '../ui/components';
import { Icon } from '../ui/icons';
import { can, canAnywhere } from '../core/policy';
import { useWorkspace } from '../ui/workspace';
import { KeywordFilter } from '../ui/Vocabularies';
import type { SearchHit, SearchReindexReport, SearchStatus, SearchTargetType } from '../core/types';
import { activeFilters, applicableCriteria, NO_CRITERIA, periodReversed } from '../core/searchCriteria';

const statusMessages: Record<string, string> = {
    SEARCH_NOT_CONFIGURED: 'Le moteur de recherche n’est pas activé sur ce serveur : aucune recherche ne peut aboutir.',
    SEARCH_UNAVAILABLE: 'Le moteur de recherche est injoignable : les recherches échoueront tant qu’il ne répond pas.',
    SEARCH_INDEX_MISSING: 'Un index de recherche est absent : redémarrez le serveur pour le recréer, puis réindexez.',
    SEARCH_INDEX_RED: 'Un index de recherche est endommagé : une partie des résultats peut manquer.',
    SEARCH_INDEX_OUT_OF_SYNC: 'L’index n’est pas aligné sur la base : certains documents, dossiers ou archives physiques ne sont pas trouvables. Une réindexation le remet à jour.',
    SEARCH_REPLICAS_UNASSIGNED: 'Les copies de sécurité de l’index ne sont pas placées : la recherche fonctionne, mais sans redondance.'
};
const indexLabel = (name: string) => name.endsWith('snae-documents') ? 'Documents' : name.endsWith('snae-dossiers') ? 'Dossiers' : name.endsWith('snae-archives-physiques') ? 'Archives physiques' : name;

/** L'état du moteur, affiché seulement quand il appelle une action ; les volumes ne viennent que pour un détenteur de SEARCH_REINDEX. */
function SearchStatusNotice({ status }: { status: SearchStatus }) {
    if (status.status === 'OK') return null;
    const volumes = status.indexes.filter(i => i.indexed !== null || i.expected !== null);
    return <Notice tone="warning">{statusMessages[status.code ?? ''] ?? 'Le moteur de recherche est à vérifier.'}
        {volumes.length > 0 && <> {volumes.map(i => `${indexLabel(i.name)} : ${i.indexed ?? 0} indexé${(i.indexed ?? 0) > 1 ? 's' : ''} sur ${i.expected ?? '—'}`).join(' · ')}.</>}</Notice>;
}

const reindexErrors: Record<string, string> = {
    SEARCH_UNAVAILABLE: 'le moteur de recherche ne répondait plus',
    REINDEX_FAILED: 'une erreur inattendue s’est produite (voir le journal du serveur)',
    WORKER_INTERRUPTED: 'le serveur s’est arrêté pendant le travail'
};
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** La réindexation : en cours (avancement), terminée (bilan) ou arrêtée (reprise possible). Un ancien serveur rend un bilan sans état : il est définitif. */
function ReindexNotice({ run, busy, onResume }: { run: SearchReindexReport; busy: boolean; onResume: () => void }) {
    const counts = run.archives === undefined ? `${plural(run.documents, 'document', 'documents')} et ${plural(run.dossiers, 'dossier', 'dossiers')}`
        : `${plural(run.documents, 'document', 'documents')}, ${plural(run.dossiers, 'dossier', 'dossiers')} et ${plural(run.archives, 'archive physique', 'archives physiques')}`;
    if (run.state === 'RUNNING') {
        return <Notice tone="info">Réindexation en cours ({run.phase === 'ARCHIVES' ? 'archives physiques' : run.phase === 'DOSSIERS' ? 'dossiers' : 'documents'}) : {counts} traités{run.failures ? ` ; ${run.failures} en échec` : ''}. Le travail continue sur le serveur, vous pouvez quitter cette page.</Notice>;
    }
    if (run.state === 'FAILED' || run.state === 'INTERRUPTED') {
        const cause = reindexErrors[run.errorCode ?? ''] ?? 'la cause est dans le journal du serveur';
        return <Notice tone="warning">La réindexation s’est arrêtée : {cause}. {counts} sont déjà traités ; la reprise continue là où elle s’est arrêtée.{' '}
            <button type="button" className="btn small secondary" onClick={onResume} disabled={busy}>Reprendre la réindexation</button></Notice>;
    }
    return <Notice tone={run.failures ? 'warning' : 'info'}>Réindexation terminée : {counts} traités{run.failures ? ` ; ${run.failures} en échec (voir le journal du serveur), relancez la réindexation.` : '.'}</Notice>;
}

export function SearchPage() {
    const { me, search, epoch } = useSession();
    const { scope } = useWorkspace();
    const [keywords, setKeywords] = useState<Array<{ id: string; label: string }>>([]);
    const [metadataTerms, setMetadataTerms] = useState<Array<{ id: string; label: string }>>([]);
    const initialQuery = new URLSearchParams(location.search).get('q')?.trim().slice(0, 200) ?? '';
    const [input, setInput] = useState(initialQuery);
    const [query, setQuery] = useState(initialQuery);
    // « Dans le texte des documents » est une recherche à part : les documents, mais cherchés page par page dans leur texte
    // « Par fonction » est aussi à part : on choisit une mission, sans mots à taper (la fiche d’un document y mène directement)
    const asked = new URLSearchParams(location.search);
    const [mode, setMode] = useState<SearchTargetType | 'CONTENT' | 'FUNCTION'>(asked.get('fonction') ? 'FUNCTION' : 'ALL');
    const inContent = mode === 'CONTENT';
    const byFunction = mode === 'FUNCTION';
    const type: SearchTargetType = mode === 'CONTENT' || mode === 'FUNCTION' ? 'DOCUMENT' : mode;
    // « Tolérer les erreurs de lecture » : une ou deux lettres d'écart, car la lecture automatique d'un scan se trompe
    const [tolerant, setTolerant] = useState(false);
    // « Résultats vérifiés seulement » : écarte le texte reconnu par le moteur et pas encore validé par une personne
    const [verifiedOnly, setVerifiedOnly] = useState(false);
    const [page, setPage] = useState(0);
    const [criteria, setCriteria] = useState(NO_CRITERIA);
    const [reindexing, setReindexing] = useState(false);
    const [reindexError, setReindexError] = useState<unknown>(null);
    const [report, setReport] = useState<SearchReindexReport | null>(null);
    const size = 20;
    const [ocrPreview, setOcrPreview] = useState<{ id: string; title: string; query: string; unverified: boolean } | null>(null);
    const canPreviewOcr = ['DOCUMENT_READ', 'DIGITIZATION_READ', 'FILE_CONTENT_DOWNLOAD'].every(permission => can(me, permission, scope));
    const canReindex = can(me, 'SEARCH_REINDEX', {});
    // chercher dans le texte exige de pouvoir lire le texte des documents : sans ce droit, aucun document ne répondrait
    const canContent = canAnywhere(me, 'DIGITIZATION_READ');
    // les archives physiques ont leur propre droit de lecture ; elles n'ont ni mots-clés ni métadonnées
    const canArchives = canAnywhere(me, 'PHYSICALARCHIVES_READ');
    // les fonctions appartiennent à la description des fonds : elles se lisent avec ce droit
    const canFunctions = canAnywhere(me, 'ARCHIVAL_DESCRIPTION_READ');
    // venu d’une fiche, on cherche dans l’institution de son document, tant que le filtre de l’espace de travail ne change pas
    const [scopeOnArrival] = useState(scope.institutionId);
    const moved = scope.institutionId !== scopeOnArrival;
    const functionInstitution = moved ? scope.institutionId : asked.get('institution') ?? scope.institutionId;
    const keywordIds = keywords.map(k => k.id);
    const metadataTermIds = metadataTerms.map(k => k.id);
    // les métadonnées ont leur propre droit de lecture : le filtre par terme de métadonnée ne se propose qu'à qui peut les lire
    const canFilterMetadata = can(me, 'DOCUMENT_METADATA_READ', scope);
    // seuls les critères qui ont un sens pour le type de résultat choisi partent au serveur
    const applied = applicableCriteria(criteria, type);
    const refined = activeFilters(applied) > 0 || applied.sort !== 'PERTINENCE';
    const contentSize = 10;
    const cq = useResource(
        signal => inContent && query && !periodReversed(applied)
            ? search!.content(query, page, contentSize, signal, { verifiedOnly, tolerant, criteria: refined ? applied : undefined })
            : Promise.resolve({ hits: [], page: 0, size: contentSize, hasMore: false }),
        JSON.stringify(['search-content', inContent, query, page, verifiedOnly, tolerant, applied, epoch]));
    const q = useResource(
        signal => !inContent && !byFunction && query && !periodReversed(applied)
            ? search!.search(query, type, page, size, signal, type === 'ARCHIVE_PHYSIQUE' ? [] : keywordIds,
                type === 'ARCHIVE_PHYSIQUE' ? [] : metadataTermIds, verifiedOnly, refined ? applied : undefined)
            : Promise.resolve({ hits: [], page: 0, size, hasMore: false }),
        JSON.stringify(['search', inContent, byFunction, query, type, page, keywordIds, metadataTermIds, verifiedOnly, applied, epoch]));
    const showWord = (hit: SearchHit) => setOcrPreview(
        { id: hit.id, title: hit.titre ?? 'Sans titre', query, unverified: hit.texteNonVerifie === true });
    // l'état ne bloque jamais la page : en cas d'échec de la sonde, la recherche elle-même dira ce qui ne va pas
    const health = useResource(s => search!.status(s).catch(() => null), 'search-status:' + epoch);
    // la dernière exécution : visible au retour sur la page tant qu'elle tourne ou qu'elle attend une reprise
    const latest = useResource<SearchReindexReport | null>(s => canReindex ? search!.reindexStatus(s).then(r => r.run).catch(() => null) : Promise.resolve(null), 'search-reindex-latest:' + epoch);
    const latestRun = latest.data && latest.data.state && latest.data.state !== 'DONE' ? latest.data : null;
    const current = report ?? latestRun;
    const running = current?.state === 'RUNNING';
    useEffect(() => {
        if (!running) return;
        let stopped = false;
        const timer = setInterval(() => {
            search!.reindexStatus().then(r => {
                if (stopped || !r.run) return;
                setReport(r.run);
                if (r.run.state !== 'RUNNING') { health.refresh(); if (query) { q.refresh(); cq.refresh(); } }
            }).catch(() => { /* la prochaine échéance réessaie */ });
        }, 2000);
        return () => { stopped = true; clearInterval(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running, search]);
    const submit = (e: React.FormEvent) => { e.preventDefault(); setPage(0); setQuery(input.trim()); };
    const reindex = (resume = false) => {
        setReindexing(true);
        setReindexError(null);
        setReport(null);
        search!.reindex(crypto.randomUUID(), resume).then(r => { setReport(r); if (!r.state && query) { q.refresh(); cq.refresh(); } }).catch(setReindexError)
            .finally(() => { setReindexing(false); health.refresh(); });
    };
    const hits = q.data?.hits ?? [];
    // le bas de page (nombre de résultats, pages) suit la recherche en cours
    const paging = inContent ? { loading: cq.loading, error: cq.error, count: cq.data?.hits.length ?? 0, hasMore: cq.data?.hasMore }
        : { loading: q.loading, error: q.error, count: hits.length, hasMore: q.data?.hasMore };
    return <><PageHead eyebrow="RECHERCHE" title="Recherche" description="Recherche plein texte sur les documents, les dossiers et les archives physiques, filtrée par vos habilitations et le niveau de confidentialité. « Dans le texte des documents » retrouve un nom ou une expression, avec la page, la ligne et l’emplacement du papier.">{canReindex && <button className="btn secondary" onClick={() => reindex(false)} disabled={reindexing || running}><Icon name="refresh" size={18}/>{reindexing || running ? 'Réindexation…' : 'Réindexer'}</button>}</PageHead><PersistentDocumentLookup />
        {Boolean(reindexError) && <ErrorNotice error={reindexError}/>}
        {current && <ReindexNotice run={current} busy={reindexing} onResume={() => reindex(true)}/>}
        {health.data && <SearchStatusNotice status={health.data}/>}
        <div className="panel"><form onSubmit={submit} className="table-toolbar">{!byFunction && <div className="input-icon search-box"><Icon name="search"/><input aria-label="Rechercher" placeholder="Titre, référence, contenu…" value={input} onChange={e => setInput(e.target.value)}/></div>}<div className="toolbar-right"><select aria-label="Type" value={mode} onChange={e => { setMode(e.target.value as SearchTargetType | 'CONTENT' | 'FUNCTION'); setPage(0); }}><option value="ALL">Tous types</option><option value="DOCUMENT">Documents</option><option value="DOSSIER">Dossiers</option>{canArchives && <option value="ARCHIVE_PHYSIQUE">Archives physiques</option>}{canContent && <option value="CONTENT">Dans le texte des documents</option>}{canFunctions && <option value="FUNCTION">Par fonction</option>}</select>{inContent && <label className="check-field" title="Accepte une ou deux lettres d’écart : « Dialio » trouve « Diallo ». Les expressions entre guillemets restent exactes."><input type="checkbox" aria-label="Tolérer les erreurs de lecture" checked={tolerant} onChange={e => { setTolerant(e.target.checked); setPage(0); }}/> Tolérer les erreurs de lecture</label>}{type !== 'ARCHIVE_PHYSIQUE' && !byFunction && <label className="check-field" title="Écarte le texte reconnu par le moteur et pas encore validé par une personne."><input type="checkbox" aria-label="Résultats vérifiés seulement" checked={verifiedOnly} onChange={e => { setVerifiedOnly(e.target.checked); setPage(0); }}/> Résultats vérifiés seulement</label>}{!byFunction && <button type="submit" className="btn primary small">Rechercher</button>}</div></form>
        {type !== 'ARCHIVE_PHYSIQUE' && !inContent && !byFunction && <div className="panel-padding"><KeywordFilter institutionId={scope.institutionId ?? null} selected={keywords} onChange={next => { setKeywords(next); setPage(0); }} />{canFilterMetadata && <KeywordFilter kind="metadata" institutionId={scope.institutionId ?? null} selected={metadataTerms} onChange={next => { setMetadataTerms(next); setPage(0); }} />}{canArchives && type === 'ALL' && (keywords.length > 0 || metadataTerms.length > 0) && <p className="wf-note">Les archives physiques n’ont ni mots-clés ni métadonnées : elles ne figurent pas dans une recherche filtrée.</p>}</div>}
        {!byFunction && <SearchFilters criteria={criteria} type={type} institutionId={scope.institutionId ?? null}
            onChange={next => { setCriteria(next); setPage(0); }}/>}
        {byFunction ? <FunctionSearch institution={functionInstitution ?? null} initial={asked.get('fonction')}/>
            : periodReversed(criteria) ? null : !query
            ? inContent ? <Notice>
                Tapez un nom ou une expression, entre guillemets pour la lire telle quelle, pour la retrouver dans le texte des
                documents accessibles dans votre périmètre.</Notice>
            : <Notice>
                Tapez une recherche pour explorer les documents, dossiers et archives physiques accessibles dans votre périmètre.</Notice>
            : inContent ? <ContentSearchPanel state={cq} query={query} canOpen={canPreviewOcr}/>
            : q.loading ? <Busy />
            : q.error ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh}/></div>
            : hits.length ? <SearchResults hits={hits} onShowWord={canPreviewOcr ? showWord : undefined}/>
            : <Empty title="Aucun résultat" description="Essayez d’autres mots-clés, ou vérifiez que l’index a été alimenté (réindexation)."/>}
        {query && !byFunction && !paging.loading && !paging.error && <div className="pagination"><span>{paging.count} résultat{paging.count > 1 ? 's' : ''} sur cette page · page {page + 1}</span><div><button className="btn small secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Précédente</button><button className="btn small secondary" disabled={!paging.hasMore} onClick={() => setPage(p => p + 1)}>Suivante</button></div></div>}
        </div>
        {query && mode === 'ALL' && <SearchElsewhere query={query} institutionId={scope.institutionId ?? null}/>}
        {ocrPreview && !inContent && <SearchOcrPreview key={ocrPreview.id + ocrPreview.query} documentId={ocrPreview.id} title={ocrPreview.title} query={ocrPreview.query} unverified={ocrPreview.unverified} onClose={() => setOcrPreview(null)}/>}
        </>;
}
