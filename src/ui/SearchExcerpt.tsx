import React from 'react';
import type { SearchExcerpt as Excerpt } from '../core/types';

const SOURCES: Record<Excerpt['origine'], string> = {
    TEXTE: 'Dans le texte',
    TEXTE_NON_VERIFIE: 'Dans le texte reconnu, non vérifié',
    METADONNEES: 'Dans les métadonnées',
    DESCRIPTION: 'Dans la description',
    OBJET: 'Dans l’objet'
};

/** Le passage où les mots cherchés ont été trouvés, mots surlignés. */
export function SearchExcerpt({ excerpt }: { excerpt: Excerpt }) {
    return <p className="search-excerpt">
        <span className="muted">{SOURCES[excerpt.origine]}</span>
        <span> : « </span>
        <span translate="no">
            {excerpt.segments.map((segment, index) => segment.trouve
                ? <mark key={index}>{segment.texte}</mark>
                : <React.Fragment key={index}>{segment.texte}</React.Fragment>)}
        </span>
        <span> »</span>
    </p>;
}
