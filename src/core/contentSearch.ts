import { formatDay } from './format.js';
import { CURRENT_LABELS, GAP_LABELS, placeText } from './placement.js';
import type { ContentLine, ContentPassage, PhysicalPlace, PhysicalPlaceLine } from './types.js';

/** « ligne 4 », « lignes 4 à 5 » ; rien pour un texte que le système ne sait pas découper en lignes. */
export function lineLabel(line: ContentLine): string {
    if (line.ligne === null) return '';
    return line.ligneFin !== null && line.ligneFin !== line.ligne ? `lignes ${line.ligne} à ${line.ligneFin}` : `ligne ${line.ligne}`;
}

export const pageLabel = (passage: ContentPassage): string => passage.page === null ? 'Page non repérée' : `Page ${passage.page}`;

// Chaque phrase est écrite en entier (nombre compris) : la traduction anglaise change l'ordre des mots, elle ne se fait pas par morceaux.
/** Ce que dit le titre d'un document trouvé : le nombre de pages où l'expression se lit. */
export const foundLabel = (pages: number): string => pages > 1 ? `Trouvé sur ${pages} pages` : 'Trouvé sur 1 page';
export const moreLinesLabel = (count: number): string =>
    count > 1 ? `+ ${count} autres lignes sur cette page` : '+ 1 autre ligne sur cette page';
export const morePagesLabel = (count: number): string => count > 1
    ? `+ ${count} autres pages dans ce document : précisez la recherche pour les voir.`
    : '+ 1 autre page dans ce document : précisez la recherche pour les voir.';
/** Des archives physiques existent pour ce document sans que la personne ait le droit d'en lire l'emplacement. */
export const hiddenPlacesLabel = (count: number): string => count > 1
    ? `${count} autres archives physiques existent pour ce document, mais vous n’avez pas le droit de lire leur emplacement.`
    : 'Une autre archive physique existe pour ce document, mais vous n’avez pas le droit de lire son emplacement.';

/** « Dépôt central › Salle 3 · RAY-B » : les lieux du plus large au plus fin, puis l'unité, comme partout dans l'application. */
export const placePath = (line: PhysicalPlaceLine): string => placeText({ cote: line.unite, localisation: line.chemin });

export const LINK_LABELS: Record<PhysicalPlace['lien'], string> = {
    DIRECT: 'Archive reliée au document',
    NUMERISATION: 'Archive numérisée pour produire ce document',
    DOSSIER: 'Dossier papier qui contient ce document'
};
export const INEXACT_PLACE = 'La boîte exacte n’est pas connue.';

export interface PlaceState {
    label: string;
    tone: 'ok' | 'warning' | 'danger';
    /** Où est le papier en ce moment, quand ce n'est pas son rangement habituel. */
    now: string | null;
    /** Quand il doit revenir. */
    due: string | null;
    /** Ce que le système sait de plus, en une phrase. */
    note: string | null;
}

/** Où est le papier, en clair, et si cela demande de l'attention (`tone`). Les mots sont ceux des fiches d'archives physiques. */
export function placeState(place: PhysicalPlace): PlaceState {
    const now = place.actuel ? `En ce moment : ${placePath(place.actuel)}` : null;
    switch (place.etat) {
        case 'EN_PLACE': {
            const note = place.verifieLe ? null : GAP_LABELS.NON_VERIFIEE;
            return { label: CURRENT_LABELS.HABITUEL, tone: 'ok', now: null, due: null, note };
        }
        case 'SORTIE': {
            const due = place.retourPrevu ? `Retour prévu le ${formatDay(place.retourPrevu)}` : null;
            return { label: CURRENT_LABELS.EN_SORTIE, tone: 'warning', now, due, note: null };
        }
        case 'CONSTATE_AILLEURS':
            return { label: CURRENT_LABELS.CONSTATE_AILLEURS, tone: 'warning', now, due: null, note: null };
        case 'INTROUVABLE': {
            const note = 'Elle n’a pas été retrouvée lors du dernier contrôle.';
            return { label: CURRENT_LABELS.INTROUVABLE, tone: 'danger', now: null, due: null, note };
        }
    }
}

/** La date du dernier constat de présence, ou rien. */
export const verifiedLabel = (place: PhysicalPlace): string | null =>
    place.verifieLe ? `Présence vérifiée le ${formatDay(place.verifieLe)}` : null;

/** Une boîte exacte n'est connue que pour une archive reliée au document : le lien par le dossier ne la précise pas. */
export const isExactPlace = (place: PhysicalPlace): boolean => place.lien !== 'DOSSIER';

/** Les mots que la personne a cherchés, sans les guillemets : c'est ce que l'aperçu du fichier surligne. */
export const plainWords = (query: string): string => query.replace(/["“”«»]/g, ' ').replace(/\s+/g, ' ').trim();
