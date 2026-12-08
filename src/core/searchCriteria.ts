import type { SearchTargetType } from './types.js';

/** Ce qu'on précise en plus des mots cherchés, tel que l'écran le tient : une chaîne vide ne filtre rien. */

export type SearchSort = 'PERTINENCE' | 'RECENT' | 'ANCIEN';

export interface SearchCriteria {
    from: string;
    to: string;
    documentType: string;
    departmentId: string;
    classificationNode: string;
    sort: SearchSort;
}

export const NO_CRITERIA: SearchCriteria = {
    from: '', to: '', documentType: '', departmentId: '', classificationNode: '', sort: 'PERTINENCE'
};

export const SORT_LABELS: Record<SearchSort, string> = {
    PERTINENCE: 'Les plus pertinents', RECENT: 'Les plus récents', ANCIEN: 'Les plus anciens'
};

/** Le nombre de filtres posés ; le tri n'en est pas un. */
export function activeFilters(criteria: SearchCriteria): number {
    const period = criteria.from || criteria.to ? 1 : 0;
    return period + [criteria.documentType, criteria.departmentId, criteria.classificationNode].filter(Boolean).length;
}

/** Les critères qui ont un sens pour ce type de résultat : un dossier n'a pas de type de document, une archive physique pas de rubrique. */
export function applicableCriteria(criteria: SearchCriteria, type: SearchTargetType): SearchCriteria {
    if (type === 'DOSSIER') return { ...criteria, documentType: '' };
    if (type === 'ARCHIVE_PHYSIQUE') return { ...criteria, documentType: '', classificationNode: '' };
    return criteria;
}

export const periodReversed = (criteria: SearchCriteria): boolean =>
    !!criteria.from && !!criteria.to && criteria.to < criteria.from;

/** Les paramètres à ajouter à la demande ; rien tant que rien n'est précisé. */
export function criteriaParams(criteria: SearchCriteria | undefined): Record<string, string | undefined> {
    if (!criteria) return {};
    return {
        from: criteria.from || undefined,
        to: criteria.to || undefined,
        documentType: criteria.documentType || undefined,
        departmentId: criteria.departmentId || undefined,
        classificationNode: criteria.classificationNode || undefined,
        sort: criteria.sort === 'PERTINENCE' ? undefined : criteria.sort
    };
}

/** Ce que le serveur laisse de côté quand ce filtre est posé, dit à la personne avant qu'elle ne s'en étonne. */
export function leftOut(criteria: SearchCriteria): string | null {
    if (criteria.documentType) return 'Avec un type de document, seuls les documents sont cherchés.';
    if (criteria.classificationNode) return 'Avec une rubrique de classement, les archives physiques sont laissées de côté.';
    return null;
}
