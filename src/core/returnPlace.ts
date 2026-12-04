import { canonicalStaffPath, isReaderManagementPath, readerManagementSection } from './staffRoutes.js';

/**
 * Revenir à la page quittée après une reconnexion (session expirée, rechargement, lien ouvert sans être connecté). Seule l'adresse est gardée, dans l'onglet :
 * aucun jeton, aucune donnée saisie. Elle est liée au compte quand on le connaît : une autre personne qui se connecte ensuite arrive à l'accueil.
 */
const KEY = 'snae.retour';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const store = (): Store | null => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

/** Une page de travail de l'application, jamais la connexion ni une adresse extérieure. */
export function isWorkPath(path: string): boolean {
    if (/[\\\r\n]/.test(path)) return false;
    if (/^\/app(?:[/?#]|$)/.test(path)) return true;
    return isReaderManagementPath(path) && readerManagementSection(path) !== null;
}

export function rememberPlace(path: string, userId: string | null = null): void {
    const place = canonicalStaffPath(path);
    if (!isWorkPath(place) || place === '/app') return;
    try { store()?.setItem(KEY, JSON.stringify({ place, userId })); } catch { /* stockage refusé : on arrivera à l'accueil */ }
}

export function forgetPlace(): void {
    try { store()?.removeItem(KEY); } catch { /* rien à oublier */ }
}

/** Où aller après la connexion de ce compte. La lecture ne consomme rien : l'adresse s'oublie une fois la page atteinte. */
export function placeAfterSignIn(userId: string): string {
    try {
        const saved = JSON.parse(store()?.getItem(KEY) ?? 'null') as { place?: unknown; userId?: unknown } | null;
        if (saved && typeof saved.place === 'string' && isWorkPath(saved.place) && (saved.userId === null || saved.userId === userId)) return saved.place;
    }
    catch { /* valeur illisible : l'accueil */ }
    return '/app';
}
