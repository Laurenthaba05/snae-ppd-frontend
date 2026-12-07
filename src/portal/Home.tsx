import React, { useEffect, useState } from 'react';
import { PublicDocumentsApi, type PublicDocument } from '../api/publicDocuments';
import { navigate, usePath } from '../ui/navigation';
import { Icon } from '../ui/icons';
import { Busy, Empty, ErrorNotice, useResource } from '../ui/components';
import { documentsText, portalPath } from '../core/portal';
import type { PortalCategory, PortalNoticeFilters, PortalNoticeSummary, PortalPage } from '../core/types';
import { usePortal } from './context';
import { PLink } from './Shell';

const PAGE_SIZE = 12;
const defaultDocuments = new PublicDocumentsApi();

function Pager({ label, page, hasMore, onChange }: { label: string; page: number; hasMore: boolean; onChange: (page: number) => void }) {
    if (page === 0 && !hasMore) return null;
    return <nav className="portal-pager" aria-label={label}>
        <button className="btn small secondary" disabled={page === 0} onClick={() => onChange(page - 1)}>Précédente</button>
        <span>Page {page + 1}</span>
        <button className="btn small secondary" disabled={!hasMore} onClick={() => onChange(page + 1)}>Suivante</button>
    </nav>;
}

function DocumentCard({ doc, term }: { doc: PublicDocument; term: string }) {
    return <li><article>
        <h3><PLink to={'/documents/' + doc.id} params={{ q: term }}>{doc.title}</PLink></h3>
        <p className="portal-meta">{doc.reference}{doc.date ? ` · ${doc.date}` : ''}</p>
        <p className="portal-docs"><Icon name="document" size={15} />Premières pages gratuites</p>
        {!!doc.matches?.length && <ul className="portal-matches" aria-label="Pages trouvées">{doc.matches.map(m => <li key={m.fileId + ':' + m.page}>
            <PLink to={'/documents/' + doc.id} params={{ file: m.fileId, page: m.page, q: term }}>Voir « {term} » — page {m.page}</PLink>
        </li>)}</ul>}
        {doc.matchesTruncated && <p className="portal-meta">Les 20 premières correspondances sont affichées. Précisez votre recherche.</p>}
    </article></li>;
}

function NoticeCard({ notice }: { notice: PortalNoticeSummary }) {
    return <li><article>
        <h3><PLink to={'/notices/' + notice.id}>{notice.intitule}</PLink></h3>
        <p className="portal-meta">{[notice.categorieLibelle, notice.dateTexte].filter(Boolean).join(' · ') || 'Notice'}</p>
        {notice.extrait && <p>{notice.extrait}</p>}
        <p className="portal-docs"><Icon name="document" size={15} />{documentsText(notice)}</p>
        {notice.documents + notice.surDemande > 0 && <p className="portal-meta">Lecture avec un abonnement</p>}
    </article></li>;
}

/**
 * L'accueil du portail : une seule recherche, qui interroge les deux fonds ouverts au public (les documents publiés et les fiches du patrimoine). Chaque résultat
 * dit ce qui se lit gratuitement et ce qui est réservé ; les deux listes gardent leur propre pagination, et l'échec de l'une laisse l'autre utilisable.
 */
export function HomePage({ documents: client = defaultDocuments }: { documents?: PublicDocumentsApi }) {
    const { api } = usePortal();
    const path = usePath();
    const url = new URL(path, location.origin);
    const params = url.searchParams;
    const q = params.get('q') ?? '';
    const categorie = params.get('categorie') ?? '';
    const page = Math.max(0, Number(params.get('page')) || 0);
    const docsPage = Math.max(0, Number(params.get('docs')) || 0);
    const [term, setTerm] = useState(q);
    useEffect(() => setTerm(q), [q]);

    const filters: PortalNoticeFilters = { q: q || undefined, categorie: categorie || undefined, page, size: PAGE_SIZE };
    const notices = useResource<PortalPage<PortalNoticeSummary>>(signal => api.notices(filters, signal), 'home-notices:' + JSON.stringify(filters));
    const documents = useResource(signal => client.list(q, docsPage, signal), `home-documents:${q}:${docsPage}`);
    const categories = useResource<PortalCategory[]>(signal => api.categories(signal), 'home-categories');

    const go = (next: Record<string, string | number | null>) => {
        const merged: Record<string, string | number | null> = { q, categorie, page: page || null, docs: docsPage || null, ...next };
        navigate(portalPath('', { ...merged, page: merged.page || null, docs: merged.docs || null }));
    };
    const submit = (event: React.FormEvent) => { event.preventDefault(); go({ q: term.trim(), page: null, docs: null }); };

    const found = documents.data?.items ?? [];
    const fiches = notices.data?.items ?? [];
    const showDocuments = !!documents.error || found.length > 0 || docsPage > 0;
    const showNotices = !!notices.error || fiches.length > 0 || page > 0 || !!categorie;
    const loading = documents.loading || notices.loading;

    return <div className="portal-page">
        <section className="portal-hero" aria-labelledby="home-title">
            <h1 id="home-title">Chercher dans les archives</h1>
            <form className="portal-search" role="search" onSubmit={submit}>
                <label className="sr-only" htmlFor="portal-q">Rechercher dans les archives</label>
                <Icon name="search" size={20} />
                <input id="portal-q" type="search" value={term} minLength={2} maxLength={100} placeholder="Un titre, un lieu, un sujet…" onChange={event => setTerm(event.target.value)} />
                <button className="btn primary">Rechercher</button>
            </form>
            <dl className="portal-rules">
                <div><dt>Sans compte</dt><dd>Chercher, lire les descriptions et les premières pages des documents publiés.</dd></div>
                <div><dt>Avec un compte lecteur</dt><dd>Lire en entier, après un abonnement ou l’achat du document. Sans téléchargement.</dd></div>
                <div><dt>Sur demande</dt><dd>Certains documents exigent en plus l’accord de l’institution.</dd></div>
            </dl>
        </section>

        {loading && <Busy label="Recherche en cours…" />}
        {!loading && !showDocuments && !showNotices && <Empty icon="search" title={q ? 'Aucun résultat' : 'Rien n’est encore publié'}
            description={q ? 'Essayez d’autres mots, plus courts ou plus généraux.' : 'Les institutions n’ont pas encore ouvert de document au public. Revenez plus tard.'} />}

        {!documents.loading && showDocuments && <section aria-labelledby="home-documents" className="portal-block">
            <h2 id="home-documents">Documents publiés</h2>
            {documents.error ? <ErrorNotice error={documents.error} onRetry={documents.refresh} />
                : <ul className="portal-results">{found.map(doc => <DocumentCard key={doc.id} doc={doc} term={q} />)}</ul>}
            {!documents.error && <Pager label="Pages des documents" page={docsPage} hasMore={!!documents.data?.hasMore} onChange={next => go({ docs: next })} />}
        </section>}

        {!notices.loading && showNotices && <section aria-labelledby="home-notices" className="portal-block">
            <h2 id="home-notices">Fiches du patrimoine</h2>
            {!!categories.data?.length && <div className="portal-chips" role="group" aria-label="Catégories">
                <button className={'portal-chip' + (!categorie ? ' active' : '')} aria-pressed={!categorie} onClick={() => go({ categorie: null, page: null })}>Toutes</button>
                {categories.data.map(c => <button key={c.code} className={'portal-chip' + (categorie === c.code ? ' active' : '')} aria-pressed={categorie === c.code} onClick={() => go({ categorie: c.code, page: null })}>{c.libelle}</button>)}
            </div>}
            {notices.error ? <ErrorNotice error={notices.error} onRetry={notices.refresh} />
                : fiches.length === 0 ? <p className="portal-muted">Aucune fiche ne correspond. Essayez une autre catégorie ou d’autres mots.</p>
                : <>
                    <p className="portal-count" aria-live="polite">{notices.data!.total} notice{notices.data!.total > 1 ? 's' : ''}</p>
                    <ul className="portal-results">{fiches.map(n => <NoticeCard key={n.id} notice={n} />)}</ul>
                </>}
            {!notices.error && <Pager label="Pages des fiches" page={page} hasMore={!!notices.data?.hasMore} onChange={next => go({ page: next })} />}
        </section>}
    </div>;
}
