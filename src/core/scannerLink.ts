/**
 * Le lien que le connecteur de scanner ouvre tout seul quand un scanner est branché :
 * `/app/scanners#scanner-code=<code>&scanner-address=<adresse du connecteur>`.
 * Le code de jumelage et l'adresse sont derrière le « # » : cette partie de l'adresse ne part jamais vers un serveur. Elle est lue
 * dès le démarrage de la page et retirée de l'adresse aussitôt. Si la personne doit d'abord se connecter (la connexion peut
 * recharger la page), le code attend cinq minutes au plus dans l'onglet, puis il est oublié ; il ne sert qu'une fois.
 * L'adresse remplit le champ « Adresse du connecteur » : elle ne vise jamais que ce poste (127.0.0.1 avec un port).
 */
export const SCANNER_LINK_KEY = 'snae.scanner-link';
export const SCANNER_LINK_LIFETIME_MS = 5 * 60 * 1000;
const PREFIX = '#scanner-code=';
const CODE = /^[A-Za-z0-9_-]{40,100}$/;
const ADDRESS = /^https?:\/\/127\.0\.0\.1:\d{4,5}$/;

/** L'adresse du connecteur du poste : toujours 127.0.0.1, jamais un autre hôte. */
export const isConnectorAddress = (value: unknown): value is string => typeof value === 'string' && ADDRESS.test(value);

/** Ce que le connecteur a donné : le code, et son adresse si elle a la forme attendue (sinon l'écran garde l'adresse habituelle). */
export interface ScannerLink { code: string; address: string | null }

interface LinkWindow {
    location: { hash: string; pathname: string; search: string };
    history: { replaceState(data: null, unused: string, url: string): void };
    sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** Lit le code et l'adresse du connecteur, les met de côté et les retire de l'adresse. Toute autre adresse reste intacte. */
export function captureScannerLink(win: LinkWindow, now: number): boolean {
    const hash = win.location.hash;
    if (!hash.startsWith(PREFIX)) return false;
    win.history.replaceState(null, '', win.location.pathname + win.location.search);
    const params = new URLSearchParams(hash.slice(1));
    const code = params.get('scanner-code') ?? '';
    if (!CODE.test(code)) return false;
    const given = params.get('scanner-address') ?? '';
    const address = ADDRESS.test(given) ? given : null;
    try { win.sessionStorage.setItem(SCANNER_LINK_KEY, JSON.stringify({ code, address, at: now })); } catch { return false; }
    return true;
}

/** Le lien mis de côté, s'il est encore valable ; il reste en place jusqu'à `forgetScannerLink`. */
export function peekScannerLink(storage: Pick<Storage, 'getItem' | 'removeItem'>, now: number): ScannerLink | null {
    let saved: unknown;
    try { saved = JSON.parse(storage.getItem(SCANNER_LINK_KEY) ?? 'null'); } catch { saved = null; }
    const entry = saved as { code?: unknown; address?: unknown; at?: unknown } | null;
    if (entry && typeof entry.code === 'string' && typeof entry.at === 'number' && CODE.test(entry.code)
        && now >= entry.at && now - entry.at < SCANNER_LINK_LIFETIME_MS) {
        const address = typeof entry.address === 'string' && ADDRESS.test(entry.address) ? entry.address : null;
        return { code: entry.code, address };
    }
    storage.removeItem(SCANNER_LINK_KEY);
    return null;
}

export function forgetScannerLink(storage: Pick<Storage, 'removeItem'>): void {
    storage.removeItem(SCANNER_LINK_KEY);
}
