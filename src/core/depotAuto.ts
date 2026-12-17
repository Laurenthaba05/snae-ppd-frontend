/**
 * Le dépôt automatique : les dossiers surveillés (les sources) et les fichiers qu'ils ont reçus, tels que l'écran les montre.
 * Un fichier reçu n'est pas encore un document : une personne l'archive ou l'écarte. Voir docs/DEPOT-AUTOMATIQUE.md du serveur.
 */

export type ReceivedState = 'PRET' | 'DOUBLON' | 'REFUSE' | 'ARCHIVE' | 'ECARTE';
export type SourceState = 'ACTIVE' | 'PAUSE';

export interface DepotSource {
    id: string; code: string; nom: string; dossierNom: string; institutionId: string; departementId: string | null;
    typeDocumentId: string | null; noeudClassementId: string | null; etat: SourceState; pauseMotif: string | null;
    maxFichiersHeure: number; derniereLectureLe: string | null; dernierRecuLe: string | null; derniereErreur: string | null;
    aTrier: number; version: number;
}

export interface DepotSourceBody {
    code?: string | null; nom: string; institutionId: string; dossierNom?: string | null; departementId: string | null;
    typeDocumentId: string | null; noeudClassementId: string | null; maxFichiersHeure: number | null; version?: number;
}

/** L'état du dossier d'une source : où déposer, et ce qui y attend. */
export interface DepotSourceCheck {
    cheminDossier: string; dossierPret: boolean; fichiersEnAttente: number; fichiersTraites: number; fichiersRefuses: number;
}

export interface DepotReceived {
    id: string; sourceId: string; sourceCode: string; sourceNom: string; institutionId: string; departementId: string | null;
    nomFichier: string; taille: number; typeMedia: string | null; etat: ReceivedState; motifCode: string | null;
    doublonDeId: string | null; recuLe: string; traiteParId: string | null; traiteLe: string | null; documentId: string | null;
    ecarteMotif: string | null; typeDocumentId: string | null; noeudClassementId: string | null; version: number;
}

export interface DepotReceivedPage { items: DepotReceived[]; total: number; aTrier: number }

/** Ce qu'une lecture immédiate d'une source a fait. */
export interface DepotPassReport {
    sources: number; received: number; duplicates: number; refused: number; postponed: number; paused: number;
}

export const STATE_LABELS: Record<ReceivedState, string> = {
    PRET: 'À trier', DOUBLON: 'Déjà reçu', REFUSE: 'Refusé', ARCHIVE: 'Archivé', ECARTE: 'Écarté',
};

/** Les listes qu'on peut ouvrir, dans l'ordre où on les cherche. */
export const STATE_TABS: ReceivedState[] = ['PRET', 'ARCHIVE', 'ECARTE', 'DOUBLON', 'REFUSE'];

/** Pourquoi un fichier a été refusé, en mots de tous les jours. */
export function refusalText(code: string | null): string {
    switch (code) {
        case 'FILE_TOO_LARGE': return 'Le fichier est trop volumineux.';
        case 'ANTIVIRUS_INFECTED': return 'L’analyse antivirus y a trouvé un programme malveillant.';
        case 'FILE_SIGNATURE_MISMATCH': return 'Le contenu ne correspond pas à son extension (un faux PDF, par exemple).';
        case 'INVALID_FILENAME': return 'Le nom du fichier n’est pas admissible (caractères interdits ou invisibles).';
        case 'UNSUPPORTED_FILE_FORMAT': return 'Ce format de fichier n’est pas accepté par l’institution.';
        default: return 'Le fichier n’est pas admissible.';
    }
}

/** Ce que dit la dernière erreur de lecture d'une source : un arrêt provisoire, les fichiers attendent. */
export function sourceErrorText(code: string | null): string | null {
    switch (code) {
        case null: return null;
        case 'SCANNER_UNAVAILABLE': return 'L’analyse antivirus est indisponible : les fichiers attendent dans le dossier.';
        case 'STORAGE_DISK_FULL': return 'Le serveur manque de place : les fichiers attendent dans le dossier.';
        case 'STORED_CONTENT_MISMATCH': return 'Un fichier n’a pas pu être rangé correctement : il sera repris.';
        default: return 'Un fichier n’a pas pu être lu : il sera repris à la lecture suivante.';
    }
}

/** Le résumé d'une lecture immédiate, en une phrase. */
export function readReportText(report: DepotPassReport): string {
    const parts: string[] = [];
    if (report.received) parts.push(plural(report.received, 'fichier reçu', 'fichiers reçus'));
    if (report.duplicates) parts.push(plural(report.duplicates, 'déjà reçu', 'déjà reçus'));
    if (report.refused) parts.push(plural(report.refused, 'refusé', 'refusés'));
    if (report.postponed) parts.push(plural(report.postponed, 'laissé pour plus tard', 'laissés pour plus tard'));
    if (report.paused) parts.push('source mise en pause (trop de fichiers en une heure)');
    if (parts.length) return parts.join(', ') + '.';
    return 'Aucun nouveau fichier : le dossier est vide, ou les fichiers sont encore en cours d’écriture.';
}

function plural(count: number, one: string, many: string): string { return count + ' ' + (count > 1 ? many : one); }

/** Un nom de dossier proposé pour un code de source : minuscules, chiffres et tirets. */
export function folderFor(code: string): string {
    return code.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '').slice(0, 40);
}

/** Ce qui empêche d'enregistrer une source ; vide quand tout va bien. */
export function sourceProblems(form: { code: string; nom: string; maxFichiersHeure: string }, creating: boolean): string[] {
    const problems: string[] = [];
    if (creating && !/^[A-Z0-9][A-Z0-9-]{1,29}$/.test(form.code.trim().toUpperCase()))
        problems.push('Le code compte de 2 à 30 caractères : majuscules, chiffres et tirets.');
    if (!form.nom.trim()) problems.push('Donnez un nom à la source.');
    const max = Number(form.maxFichiersHeure);
    if (form.maxFichiersHeure.trim() && !(Number.isInteger(max) && max >= 1 && max <= 10_000))
        problems.push('Le nombre de fichiers par heure va de 1 à 10 000.');
    return problems;
}
