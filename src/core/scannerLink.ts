/**
 * Le lien que le connecteur de scanner ouvre tout seul quand un scanner est branché : `/app/scanners#scanner-code=<code>`.
 * Le code de jumelage est derrière le « # » : cette partie de l'adresse ne part jamais vers un serveur. Elle est lue dès le
 * démarrage de la page et retirée de l'adresse aussitôt. Si la personne doit d'abord se connecter (la connexion peut recharger
 * la page), le code attend cinq minutes au plus dans l'onglet, puis il est oublié ; il ne sert qu'une fois.
 */
export const SCANNER_LINK_KEY = 'snae.scanner-link';
export const SCANNER_LINK_LIFETIME_MS = 5 * 60 * 1000;
const PREFIX = '#scanner-code=';
const CODE = /^[A-Za-z0-9_-]{40,100}$/;

interface LinkWindow {
    location: { hash: string; pathname: string; search: string };
    history: { replaceState(data: null, unused: string, url: string): void };
    sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** Lit le code dans l'adresse, le met de côté et le retire de l'adresse. Une adresse qui n'est pas ce lien n'est pas touchée. */
export function captureScannerLink(win: LinkWindow, now: number): boolean {
    const hash = win.location.hash;
    if (!hash.startsWith(PREFIX)) return false;
    win.history.replaceState(null, '', win.location.pathname + win.location.search);
    const code = hash.slice(PREFIX.length);
    if (!CODE.test(code)) return false;
    try { win.sessionStorage.setItem(SCANNER_LINK_KEY, JSON.stringify({ code, at: now })); } catch { return false; }
    return true;
}

/** Le code mis de côté, s'il est encore valable ; il reste en place jusqu'à `forgetScannerLink`. */
export function peekScannerLink(storage: Pick<Storage, 'getItem' | 'removeItem'>, now: number): string | null {
    let saved: unknown;
    try { saved = JSON.parse(storage.getItem(SCANNER_LINK_KEY) ?? 'null'); } catch { saved = null; }
    const entry = saved as { code?: unknown; at?: unknown } | null;
    if (entry && typeof entry.code === 'string' && typeof entry.at === 'number' && CODE.test(entry.code)
        && now >= entry.at && now - entry.at < SCANNER_LINK_LIFETIME_MS) return entry.code;
    storage.removeItem(SCANNER_LINK_KEY);
    return null;
}

export function forgetScannerLink(storage: Pick<Storage, 'removeItem'>): void {
    storage.removeItem(SCANNER_LINK_KEY);
}
