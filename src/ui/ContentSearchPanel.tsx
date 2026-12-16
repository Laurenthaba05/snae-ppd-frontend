import React, { useState } from 'react';
import type { ContentHit, ContentPassage, ContentResultPage } from '../core/types';
import { Busy, Empty, ErrorNotice } from './components';
import { ContentPassageOpen } from './ContentPassageOpen';
import { ContentSearchResults } from './ContentSearchResults';

const NOTHING_FOUND = 'Essayez moins de mots, ou cochez « Tolérer les erreurs de lecture ». Seul le texte lu ou validé est cherché.';

/** Les résultats de la recherche dans le contenu, et la page ouverte à la demande. `canOpen` : la personne peut ouvrir le fichier. */
export function ContentSearchPanel({ state, query, canOpen }: {
    state: { loading: boolean; error?: unknown; data?: ContentResultPage; refresh: () => void };
    query: string;
    canOpen: boolean;
}) {
    const [opened, setOpened] = useState<{ hit: ContentHit; passage: ContentPassage } | null>(null);
    if (state.loading) return <Busy/>;
    if (state.error) return <div className="panel-padding"><ErrorNotice error={state.error} onRetry={state.refresh}/></div>;
    const hits = state.data?.hits ?? [];
    if (!hits.length) return <Empty title="Aucun passage trouvé" description={NOTHING_FOUND}/>;
    return <>
        <ContentSearchResults hits={hits} onOpen={canOpen ? (hit, passage) => setOpened({ hit, passage }) : undefined}/>
        {opened && <ContentPassageOpen key={`${opened.passage.resultatId}:${opened.passage.page}`} documentId={opened.hit.documentId}
            title={opened.hit.titre ?? 'Sans titre'} passage={opened.passage} query={query} onClose={() => setOpened(null)}/>}
    </>;
}
