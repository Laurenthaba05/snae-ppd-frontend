import type { GrayImage } from './barcodeImage.js';
import { formatRanges } from './pageNumbering.js';

/**
 * Découper un scan en documents : une pile de papiers numérisée d'un seul passage donne un seul PDF, où chaque document est séparé du
 * suivant par une page blanche, par une feuille séparatrice SNAE, ou commence par une page qui porte un code-barres.
 * Ici les règles, sans écran ni navigateur : reconnaître une page blanche, proposer le rôle de chaque page, en tirer les documents.
 * Rien n'est jamais découpé sans que la personne ait revu la proposition page par page.
 */

/** Le code imprimé sur la feuille séparatrice SNAE : toujours le même, il ne désigne aucun document. */
export const SEPARATOR_CODE = 'SNAE:S:DOC';

/** Au plus 300 pages par scan à découper : au-delà, l'analyse est longue et la proposition trop longue à relire. */
export const MAX_SPLIT_PAGES = 300;

/**
 * Comment reconnaître le début d'un document :
 * - `BLANK` : une page blanche sépare deux documents ;
 * - `SHEET` : une feuille séparatrice SNAE sépare deux documents ;
 * - `BOTH` : l'un ou l'autre ;
 * - `CODE` : la première page de chaque document porte un code-barres (la page est gardée).
 */
export type SplitMode = 'BLANK' | 'SHEET' | 'BOTH' | 'CODE';

/**
 * Le rôle d'une page dans la proposition :
 * - `PAGE` : une page du document en cours ;
 * - `START` : la première page d'un nouveau document ;
 * - `SEPARATOR` : une page qui sépare deux documents, non gardée ;
 * - `REMOVED` : une page non gardée, qui ne coupe pas le document (un verso vide, par exemple).
 */
export type PageRole = 'PAGE' | 'START' | 'SEPARATOR' | 'REMOVED';

/** Ce que l'analyse a vu sur une page. */
export interface PageFacts {
    /** Le rang de la page dans le scan, à partir de 1. */
    number: number;
    blank: boolean;
    /** Les textes des codes lus sur la page. */
    codes: string[];
}

/**
 * Les codes à chercher sur les pages : aucun, ceux de SNAE (QR et Code 128, vite) ou tous les formats usuels (plus long).
 * Un scan analysé à un niveau convient à tous les modes qui n'en demandent pas davantage.
 */
export type CodeLevel = 'NONE' | 'OURS' | 'ALL';
const LEVELS: readonly CodeLevel[] = ['NONE', 'OURS', 'ALL'];

export const codeLevel = (mode: SplitMode): CodeLevel => mode === 'BLANK' ? 'NONE' : mode === 'CODE' ? 'ALL' : 'OURS';
export const levelCovers = (done: CodeLevel, wanted: CodeLevel) => LEVELS.indexOf(done) >= LEVELS.indexOf(wanted);

export const isSeparatorCode = (text: string) => text.trim().toUpperCase() === SEPARATOR_CODE;
export const hasSeparatorSheet = (page: PageFacts) => page.codes.some(isSeparatorCode);
/** Les codes lus qui ne sont pas ceux de la feuille séparatrice : ceux qui marquent le début d'un document en mode `CODE`. */
export const startCodes = (page: PageFacts) => page.codes.filter(code => !isSeparatorCode(code));

/** La marge ignorée sur chaque bord : l'ombre du scanner, les trous du classeur et les bords noirs n'ont rien d'une écriture. */
const MARGIN = 0.05;
/** Un point est de l'encre s'il est plus sombre que le fond de plus de 50 niveaux sur 255. */
const INK_DROP = 50;
/** Une page est blanche si l'encre couvre moins de 0,2 % de sa surface : la poussière du scanner n'y change rien. */
export const BLANK_INK = 0.002;
/** Un fond plus sombre que cela n'est pas du papier blanc : une page noire (capot ouvert) n'est pas « blanche ». */
const MIN_BACKGROUND = 100;
/** Le fond est le niveau sous lequel se trouvent 80 % des points : il résiste à une page couverte à moins de 20 %. */
const BACKGROUND_SHARE = 0.8;

/**
 * Ce que l'image montre de la page : la part de points d'encre (de 0 à 1) et le niveau du fond (0 noir, 255 blanc).
 * La page est lue sans ses marges ; l'encre se mesure par rapport au fond, pas à un blanc absolu (papier jauni, scan grisé).
 */
export function inkRatio(gray: GrayImage): { ink: number; background: number } {
    const { width, height, data } = gray;
    const left = Math.floor(width * MARGIN), right = width - left;
    const top = Math.floor(height * MARGIN), bottom = height - top;
    const histogram = new Uint32Array(256);
    let total = 0;
    for (let y = top; y < bottom; y++) {
        for (let x = left, at = y * width + left; x < right; x++, at++) { histogram[data[at]!]!++; total++; }
    }
    if (!total) return { ink: 0, background: 255 };
    let seen = 0, background = 255;
    for (let level = 0; level < 256; level++) {
        seen += histogram[level]!;
        if (seen >= total * BACKGROUND_SHARE) { background = level; break; }
    }
    const darker = background - INK_DROP;
    let ink = 0;
    for (let level = 0; level < darker; level++) ink += histogram[level]!;
    return { ink: ink / total, background };
}

/** La page est blanche : presque aucune encre sur un fond clair. */
export function isBlank(gray: GrayImage): boolean {
    const { ink, background } = inkRatio(gray);
    return ink < BLANK_INK && background >= MIN_BACKGROUND;
}

/**
 * Le rôle proposé pour chaque page. Les pages qui séparent ne sont pas gardées ; la première page gardée, et chaque page gardée qui suit
 * un séparateur, commencent un document. Une page blanche qui ne sépare pas (mode feuille ou code) reste une page du document :
 * retirer une page d'un original est une décision de la personne.
 */
export function proposeRoles(pages: readonly PageFacts[], mode: SplitMode): PageRole[] {
    const separates = (page: PageFacts) =>
        ((mode === 'BLANK' || mode === 'BOTH') && page.blank) || ((mode === 'SHEET' || mode === 'BOTH') && hasSeparatorSheet(page));
    const roles = pages.map((page): PageRole => {
        if (separates(page)) return 'SEPARATOR';
        return mode === 'CODE' && startCodes(page).length > 0 ? 'START' : 'PAGE';
    });
    let opening = true;
    return roles.map(role => {
        if (role === 'SEPARATOR') { opening = true; return role; }
        if (role === 'START') { opening = false; return role; }
        if (opening) { opening = false; return 'START'; }
        return role;
    });
}

/**
 * Les documents que les rôles donnent : pour chacun, le rang des pages gardées (à partir de 1), dans l'ordre du scan.
 * Un séparateur ferme le document en cours ; une page qui suit un séparateur, même sans être marquée « début », en ouvre un.
 * Plusieurs séparateurs de suite ne font pas de document vide.
 */
export function documentsOf(roles: readonly PageRole[]): number[][] {
    const documents: number[][] = [];
    let current: number[] | null = null;
    roles.forEach((role, index) => {
        const number = index + 1;
        if (role === 'SEPARATOR') { current = null; return; }
        if (role === 'REMOVED') return;
        if (role === 'START' || !current) { current = []; documents.push(current); }
        current.push(number);
    });
    return documents;
}

/** Ce qui empêche d'analyser ce scan : trop de pages pour être relues d'un coup. `null` s'il peut l'être. */
export function analysisProblem(pages: number): string | null {
    return pages > MAX_SPLIT_PAGES ? `Ce scan compte plus de ${MAX_SPLIT_PAGES} pages : refaites-le en plusieurs scans plus courts.` : null;
}

/**
 * Ce qui empêche de découper avec ces rôles, dit en clair ; `null` si le découpage peut avoir lieu. `room` est le nombre de documents
 * que la série peut encore recevoir à la place de ce scan.
 */
export function splitProblem(documents: readonly number[][], room: number): string | null {
    if (documents.length < 2) return 'Avec ces réglages, il n’y a qu’un seul document : il n’y a rien à découper.';
    if (documents.length > room)
        return `La série ne peut recevoir que ${room} documents ici : corrigez la proposition ou rangez d’abord une partie de la série.`;
    return null;
}

const DUPLEX_WARNING =
    'Plus de la moitié des pages sont blanches : en recto-verso, les versos vides coupent la pile. Préférez la feuille séparatrice SNAE.';

/** Ce que la proposition a de suspect, dit en clair : à relire avant de découper. Aucun avertissement si tout est ordinaire. */
export function splitWarnings(pages: readonly PageFacts[], mode: SplitMode, roles: readonly PageRole[]): string[] {
    const warnings: string[] = [];
    const blanks = pages.filter(page => page.blank).length;
    if ((mode === 'BLANK' || mode === 'BOTH') && pages.length >= 4 && blanks * 2 > pages.length)
        warnings.push(DUPLEX_WARNING);
    if (mode === 'SHEET' && !pages.some(hasSeparatorSheet))
        warnings.push('Aucune feuille séparatrice SNAE n’a été reconnue dans ce scan.');
    if (mode === 'CODE' && !pages.some(page => startCodes(page).length > 0))
        warnings.push('Aucun code-barres n’a été reconnu dans ce scan.');
    if (mode === 'BLANK' && blanks === 0) warnings.push('Aucune page blanche n’a été reconnue dans ce scan.');
    if (roles.length && roles.every(role => role === 'SEPARATOR' || role === 'REMOVED')) warnings.push('Aucune page n’est gardée.');
    return warnings;
}

const ROLE_LABELS: Record<PageRole, string> = {
    PAGE: 'Page du document',
    START: 'Début d’un document',
    SEPARATOR: 'Séparateur (non gardée)',
    REMOVED: 'Non gardée',
};
export const roleLabel = (role: PageRole) => ROLE_LABELS[role];
export const PAGE_ROLES: readonly PageRole[] = ['PAGE', 'START', 'SEPARATOR', 'REMOVED'];

/** « pages 1-3 », « page 4 », « pages 2, 5 » : les pages d'un document. */
export function pagesOfDocument(pages: readonly number[]): string {
    return `${pages.length > 1 ? 'pages' : 'page'} ${formatRanges([...pages])}`;
}

/** « 3 documents », « 1 document » : ce que la proposition donne. */
export const documentsLabel = (count: number) => `${count} ${count > 1 ? 'documents' : 'document'}`;

/** Le rang du document de chaque page gardée (`0` pour une page non gardée) : de quoi dire à quel document appartient une page. */
export function documentRanks(roles: readonly PageRole[]): number[] {
    const ranks = new Array<number>(roles.length).fill(0);
    documentsOf(roles).forEach((pages, index) => pages.forEach(page => { ranks[page - 1] = index + 1; }));
    return ranks;
}

/** « Page 4 » : le nom d'une page dans la proposition. */
export const pageName = (number: number) => `Page ${number}`;

/** « Document 2 » : le nom d'un document de la proposition. */
export const documentName = (rank: number) => `Document ${rank}`;

/** « Code lu : DOSSIER-42 » : ce que la page porte comme code-barres, pour que la personne voie pourquoi elle commence un document. */
export const codeRead = (text: string) => `Code lu sur la page : ${text}`;
