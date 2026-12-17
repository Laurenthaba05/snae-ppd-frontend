/**
 * Une série de scans : plusieurs numérisations que l'on réunit avant de les ranger. Ici les règles, sans écran : l'ordre de la liste,
 * les limites, la façon de ranger la série (un seul document ou un par scan), les titres et les références des documents.
 */

/** Ce que la liste retient de chaque scan. */
export interface SeriesEntry {
    id: string;
    pages: number;
    bytes: number;
}

/** Au plus 30 scans et 200 Mio en mémoire : au-delà, le navigateur ralentit et l'assemblage devient long. */
export const MAX_SCANS = 30;
export const MAX_SERIES_BYTES = 200 * 1024 * 1024;

export function seriesTotals(scans: readonly SeriesEntry[]) {
    return {
        scans: scans.length,
        pages: scans.reduce((sum, scan) => sum + scan.pages, 0),
        bytes: scans.reduce((sum, scan) => sum + scan.bytes, 0),
    };
}

/** Ce qui empêche d'ajouter ce scan à la série, dit en clair ; `null` s'il peut l'être. */
export function addProblem(scans: readonly SeriesEntry[], added: { id: string; bytes: number }): string | null {
    if (scans.some(scan => scan.id === added.id)) return 'Ce scan est déjà dans la série.';
    if (scans.length >= MAX_SCANS) return 'La série compte déjà 30 scans. Rangez-la avant d’en ajouter d’autres.';
    if (seriesTotals(scans).bytes + added.bytes > MAX_SERIES_BYTES)
        return 'La série dépasse 200 Mio. Rangez-la avant d’en ajouter d’autres.';
    return null;
}

/** Déplace l'élément d'un cran vers le haut (`-1`) ou vers le bas (`1`) ; hors de la liste, rien ne bouge. */
export function moveEntry<T>(list: readonly T[], index: number, offset: -1 | 1): T[] {
    const target = index + offset;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
    const next = [...list];
    [next[index], next[target]] = [next[target]!, next[index]!];
    return next;
}

export const removeEntry = <T extends { id: string }>(list: readonly T[], id: string): T[] => list.filter(entry => entry.id !== id);

/** Le nom d'un scan dans la liste : son rang, pas un identifiant. */
export const scanName = (position: number) => 'Scan ' + position;

/** Comment ranger la série : un seul document de toutes les pages, ou un document par scan. */
export type FilingMode = 'ONE' | 'EACH';

/** Un document à créer : le rang des scans qui le composent et son titre. */
export interface PlannedDocument {
    scans: number[];
    title: string;
}

const TITLE_MAX = 500;
const REFERENCE_MAX = 150;

/** « Contrat (2/3) » : le titre commun, suivi du rang du document ; il reste dans la limite de 500 signes. */
export function numberedTitle(title: string, position: number, total: number): string {
    if (total <= 1) return title;
    const suffix = ' (' + position + '/' + total + ')';
    return title.slice(0, TITLE_MAX - suffix.length) + suffix;
}

/** « REF-1-2 » : la référence de base, suivie du rang du document, quand le modèle de codification n'en propose pas. */
export function numberedReference(base: string, position: number): string {
    const suffix = '-' + position;
    return base.slice(0, REFERENCE_MAX - suffix.length) + suffix;
}

/**
 * Les documents que la série va produire. Une série d'un seul scan donne toujours un seul document.
 * Un document par scan : le titre écrit pour ce scan (`own`, dans l'ordre des scans) ; à défaut, le titre commun suivi du rang.
 */
export function documentPlan(mode: FilingMode, count: number, title: string, own: readonly string[] = []): PlannedDocument[] {
    const ranks = Array.from({ length: count }, (_, index) => index);
    if (mode === 'ONE' || count <= 1) return [{ scans: ranks, title }];
    return ranks.map(rank => {
        const given = (own[rank] ?? '').trim();
        return { scans: [rank], title: given ? given.slice(0, TITLE_MAX) : numberedTitle(title, rank + 1, count) };
    });
}

/** Le titre commun n'est exigé que si un document au moins doit le reprendre ; si chaque scan a son titre, il devient inutile. */
export function commonTitleNeeded(mode: FilingMode, count: number, own: readonly string[]): boolean {
    if (mode === 'ONE' || count <= 1) return true;
    return Array.from({ length: count }, (_, rank) => (own[rank] ?? '').trim()).some(title => !title);
}

/** Ce que le champ d'un scan montre tant qu'il est vide : le titre que le document recevra. */
export function titleHint(common: string, rank: number, count: number): string {
    return common.trim() ? numberedTitle(common.trim(), rank + 1, count) : 'Titre du document ' + (rank + 1);
}

/**
 * La clé qui rend un dépôt rejouable sans doublon. Un scan seul garde celle du scan ; une série en prend une à elle,
 * fixée à sa création : elle ne change pas tant que la série garde la même composition.
 */
export function seriesKey(scans: readonly SeriesEntry[], seriesId: string): string {
    return scans.length === 1 ? 'scanner:' + scans[0]!.id : 'scanner:' + seriesId;
}

/** Ce qui empêche de ranger la série telle quelle, dit en clair : sans scan, ou un document par scan sans dossier où les réunir. */
export function filingProblem(input: { count: number; mode: FilingMode; dossierId: string }): string | null {
    if (input.count < 1) return 'Ajoutez d’abord un scan à la série.';
    if (input.mode === 'EACH' && input.count > 1 && !input.dossierId)
        return 'Choisissez le dossier où ranger ces documents : ils y seront réunis.';
    return null;
}

export const pagesLabel = (count: number) => count + (count > 1 ? ' pages' : ' page');

/** « 3 scans · 5 pages » : ce que contient la série, dit d'un coup d'œil. */
export function seriesSummary(scans: readonly SeriesEntry[]): string {
    const totals = seriesTotals(scans);
    return totals.scans + (totals.scans > 1 ? ' scans' : ' scan') + ' · ' + pagesLabel(totals.pages);
}

/** Ce que dit la fin du déroulé : combien de documents sont ajoutés sur ceux qui étaient prévus. */
export function runOutcome(added: number, planned: number): string {
    if (added === 0) return 'Aucun document n’a été ajouté.';
    if (added === planned) return planned === 1 ? 'Le document est ajouté.' : 'Les ' + planned + ' documents sont ajoutés.';
    return added + (added > 1 ? ' documents sur ' : ' document sur ') + planned + (added > 1 ? ' ont été ajoutés.' : ' a été ajouté.');
}

/** Le bouton qui scelle et clôt : « Terminer » pour un document, « Terminer les 3 documents » pour plusieurs. */
export const finishLabel = (count: number) => count > 1 ? 'Terminer les ' + count + ' documents' : 'Terminer';

/** « Un seul document de 5 pages » : le premier choix de rangement, avec le nombre de pages réunies. */
export const oneDocumentLabel = (pages: number) => 'Un seul document de ' + pagesLabel(pages);

/** « 3 documents, tous rangés dans le même dossier » : le second choix, avec le nombre de documents créés. */
export const eachDocumentNote = (scans: number) => scans + ' documents, tous rangés dans le même dossier.';

/** Remplace un scan par ceux qui en sont issus (le découpage), à la même place dans la liste ; un scan inconnu ne change rien. */
export function replaceEntry<T extends { id: string }>(list: readonly T[], id: string, parts: readonly T[]): T[] {
    const at = list.findIndex(entry => entry.id === id);
    return at < 0 ? [...list] : [...list.slice(0, at), ...parts, ...list.slice(at + 1)];
}

/** Combien de documents la série peut recevoir à la place de ce scan (au plus 30 scans en tout). */
export function splitRoom(scans: readonly SeriesEntry[], id: string): number {
    return Math.max(0, MAX_SCANS - scans.filter(scan => scan.id !== id).length);
}

/** Ce qui empêche de remplacer ce scan par ces documents : la série dépasserait la limite de mémoire. `null` si le découpage tient. */
export function splitSizeProblem(scans: readonly SeriesEntry[], id: string, partBytes: readonly number[]): string | null {
    const others = seriesTotals(scans.filter(scan => scan.id !== id)).bytes;
    return others + partBytes.reduce((sum, bytes) => sum + bytes, 0) > MAX_SERIES_BYTES
        ? 'Les documents découpés feraient dépasser 200 Mio à la série. Rangez d’abord une partie de la série.' : null;
}
