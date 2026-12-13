import type { HeritageReference } from './types.js';
import type { StatusTab } from './catalogList.js';
import { formatDay } from './format.js';

/* Les référentiels du patrimoine : les trois listes nationales (lieux, événements, sujets) et les cinq listes de valeurs. */

export type ValueDomain = HeritageReference['domaine'];
export type ListKey = 'LIEUX' | 'EVENEMENTS' | 'SUJETS' | ValueDomain;

/** Les cinq listes de valeurs que l'institution administre, dans l'ordre où les fiches les utilisent. */
export const VALUE_DOMAINS: Record<ValueDomain, string> = {
    CATEGORIE: 'Catégories de biens', CRITERE_VALEUR: 'Critères de valeur', ALTERATION: 'Altérations',
    CATEGORIE_LECTEUR: 'Catégories de lecteurs', MOTIF_SORTIE: 'Motifs de sortie'
};

/** Combien d'éléments une page montre : les listes sont lues en entier, le découpage se fait à l'écran. */
export const PAGE_SIZE = 25;

/** Huit pastilles, une par liste. Sans nombre : les listes de valeurs ne se chargent qu'à l'ouverture. */
export function listTabs(): StatusTab[] {
    const tabs: Array<[string, string]> = [['LIEUX', 'Lieux'], ['EVENEMENTS', 'Événements historiques'], ['SUJETS', 'Sujets'],
        ...(Object.entries(VALUE_DOMAINS) as Array<[string, string]>)];
    return tabs.map(([value, text]) => ({ value, text, count: null }));
}

/** Le domaine d'une liste de valeurs, ou null pour les trois listes nationales. */
export const valueDomain = (key: ListKey): ValueDomain | null => key in VALUE_DOMAINS ? key as ValueDomain : null;

const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Vrai quand chaque mot cherché figure quelque part dans les champs, sans tenir compte des accents ni des majuscules. */
export function matches(query: string, fields: ReadonlyArray<string | null | undefined>): boolean {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const haystack = plain(fields.filter(Boolean).join(' '));
    return words.every(word => haystack.includes(word));
}

/** La page demandée d'une liste lue en entier, et s'il en reste une après. */
export function pageOf<T>(items: readonly T[], page: number): { items: T[]; hasMore: boolean } {
    const start = page * PAGE_SIZE;
    return { items: items.slice(start, start + PAGE_SIZE), hasMore: items.length > start + PAGE_SIZE };
}

/** « 9,64 / −13,57 » : les deux coordonnées à la française, ou rien si l'une manque. */
export function coordinates(latitude: string | null, longitude: string | null): string | null {
    if (!latitude || !longitude) return null;
    const french = (value: string): string => value.trim().replace('.', ',').replace(/^-/, '−');
    return french(latitude) + ' / ' + french(longitude);
}

/** Les dates d'un événement : une période, un seul jour, une fin seule, ou rien. Une date incomplète (année, mois) reste telle. */
export type EventPeriod =
    | { kind: 'RANGE'; from: string; to: string }
    | { kind: 'DAY'; from: string }
    | { kind: 'UNTIL'; to: string }
    | { kind: 'NONE' };

export function eventPeriod(from: string | null, to: string | null): EventPeriod {
    if (from && to && from !== to) return { kind: 'RANGE', from: formatDay(from), to: formatDay(to) };
    if (from || to) return from ? { kind: 'DAY', from: formatDay(from) } : { kind: 'UNTIL', to: formatDay(to) };
    return { kind: 'NONE' };
}
