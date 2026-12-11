import type { Catalog, Department, Institution, RecordEntity, Role, User, UserOverview } from './types.js';

/* Les listes d'administration (utilisateurs, institutions, départements, rôles) : ce qui part au serveur, les pastilles, les onglets. */

/** Les réglages de recherche d'une liste ; une valeur vide n'est pas envoyée au serveur. */
export interface CatalogFilters { q: string; status: string; accountType: string; accountScope: string; completeness: string }
export const NO_FILTERS: CatalogFilters = { q: '', status: '', accountType: '', accountScope: '', completeness: '' };

export interface CatalogScope { institutionId?: string | null; departmentId?: string | null }
export type Params = Record<string, string | number | null | undefined>;

/** Les trois filtres propres aux comptes, avec le texte qu'on lit dans la liste déroulante et dans la pastille. */
export const ACCOUNT_TYPES: Record<string, string> = { USER: 'Comptes nominatifs', SERVICE: 'Comptes techniques' };
export const ACCOUNT_SCOPES: Record<string, string> = {
    NATIONAL: 'Nationale', INSTITUTION: 'Institution', DEPARTEMENT: 'Département', SERVICE: 'Technique'
};
export const COMPLETENESS: Record<string, string> = {
    MISSING_EMAIL: 'Sans adresse e-mail', MISSING_SSO: 'Sans identifiant SSO', MISSING_NAME: 'Sans nom'
};
export const STATUSES: Record<string, string> = { ACTIF: 'Actifs', SUSPENDU: 'Suspendus', INACTIF: 'Inactifs', ARCHIVE: 'Archivés' };

const userOnly = (filters: CatalogFilters): Params => ({
    ...(filters.accountType ? { accountType: filters.accountType } : {}),
    ...(filters.accountScope ? { accountScope: filters.accountScope } : {}),
    ...(filters.completeness ? { completeness: filters.completeness } : {})
});

const sent = (kind: Catalog, filters: CatalogFilters, withStatus: boolean): Params => ({
    ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
    ...(withStatus && filters.status ? { status: filters.status } : {}),
    ...(kind === 'users' ? userOnly(filters) : {})
});

/** Les paramètres de lecture d'une page : les rôles sont nationaux, les institutions gardent la leur, le reste suit le périmètre. */
export function catalogParams(kind: Catalog, scope: CatalogScope, filters: CatalogFilters, page: number, size: number): Params {
    const chosen = sent(kind, filters, true);
    if (kind === 'roles') return { page, size, ...chosen };
    if (kind === 'institutions') return { page, size, institutionId: scope.institutionId, ...chosen };
    return { page, size, ...scope, ...chosen };
}

/** Les paramètres des compteurs de comptes : les mêmes filtres, sauf le statut, puisque chaque onglet de statut est compté. */
export const overviewParams = (scope: CatalogScope, filters: CatalogFilters): Params => ({ ...scope, ...sent('users', filters, false) });

/** Y a-t-il un réglage de recherche à effacer ? */
export const hasFilters = (filters: CatalogFilters): boolean => Object.values(filters).some(value => value.trim() !== '');

/** Une pastille de filtre actif : le réglage qu'elle retire, son texte et ce qui le précède (« Portée : ») : deux morceaux. */
export interface FilterChip { key: 'accountType' | 'accountScope' | 'completeness'; prefix?: string; text: string }

/** Les filtres de compte actifs, un par pastille ; le statut se voit dans les onglets et la recherche dans sa zone. */
export function activeFilterChips(filters: CatalogFilters): FilterChip[] {
    const chips: FilterChip[] = [];
    if (filters.accountType) chips.push({ key: 'accountType', text: ACCOUNT_TYPES[filters.accountType] ?? filters.accountType });
    if (filters.accountScope) {
        chips.push({ key: 'accountScope', prefix: 'Portée :', text: ACCOUNT_SCOPES[filters.accountScope] ?? filters.accountScope });
    }
    if (filters.completeness) chips.push({ key: 'completeness', text: COMPLETENESS[filters.completeness] ?? filters.completeness });
    return chips;
}

/** Le nom d'un compte (prénom puis nom), ou rien s'il n'en a aucun. */
export const userName = (user: Pick<User, 'prenom' | 'nom'>): string => [user.prenom, user.nom].filter(Boolean).join(' ').trim();

/** Ce qui manque à un compte, dit seulement quand cela manque : jamais une mention sur chaque ligne. */
export function userWarnings(user: Pick<User, 'prenom' | 'nom' | 'ssoId'>): string[] {
    const warnings: string[] = [];
    if (!userName(user)) warnings.push('Nom manquant');
    if (!user.ssoId?.trim()) warnings.push('Sans identifiant de connexion');
    return warnings;
}

/** Un onglet de statut : la valeur du filtre (vide pour « Tous »), son texte et le nombre de comptes (absent tant qu'il n'est pas lu). */
export interface StatusTab { value: string; text: string; count: number | null }

/** Les onglets restent utilisables sans compteurs : un compteur qui ne se charge pas ne retire pas le filtre. */
export function statusTabs(overview: UserOverview | null): StatusTab[] {
    const counts: Record<string, number | undefined> = {
        '': overview?.total, ACTIF: overview?.active, SUSPENDU: overview?.suspended,
        INACTIF: overview?.inactive, ARCHIVE: overview?.archived
    };
    return [['', 'Tous'], ...Object.entries(STATUSES)].map(([value = '', text = '']) => ({ value, text, count: counts[value] ?? null }));
}

/** Quel genre de ressource est cette ligne ? L'API renvoie les quatre mêmes listes sous un seul type. */
export const isUser = (item: RecordEntity): item is User => 'accountType' in item;
export const isInstitution = (item: RecordEntity): item is Institution => 'typeInstitution' in item;
export const isDepartment = (item: RecordEntity): item is Department => 'typeUnite' in item;
export const isRole = (item: RecordEntity): item is Role => !isUser(item) && !isInstitution(item) && !isDepartment(item);

/**
 * La ligne sous le titre des utilisateurs : l'effectif du périmètre (les actifs se lisent dans les onglets). Quand une recherche
 * ou des filtres réduisent la liste, elle dit combien de comptes y correspondent. `total` ne compte pas le statut choisi.
 * Le nombre vient en premier : « 11 comptes » se traduit en gardant le nombre.
 */
export function userCountLine(total: number, narrowed: boolean): string {
    if (!total) return narrowed ? 'Aucun compte ne correspond à la recherche' : 'Aucun compte dans ce périmètre';
    return `${total} ${total > 1 ? 'comptes' : 'compte'}` + (narrowed ? ' correspondant à la recherche' : '');
}
