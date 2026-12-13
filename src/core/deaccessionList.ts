import type { ExitStatus } from './deaccessions.js';
import type { StatusTab } from './catalogList.js';
import { STATUS_LABELS, waitingFor } from './deaccessions.js';

/* La liste des dossiers de sortie de collection : pastilles d'état, repère de la ligne, ce que le dossier attend. */

/** Les états encore ouverts : le dossier attend une personne (examiner, décider, exécuter). */
const OPEN: readonly ExitStatus[] = ['PROPOSEE', 'EXAMINEE', 'APPROUVEE'];

/** « Tous », puis chaque état dans l'ordre de la vie d'un dossier. Sans nombre : le serveur ne compte pas les dossiers. */
export function statusTabs(): StatusTab[] {
    const tabs = (Object.keys(STATUS_LABELS) as ExitStatus[]).map(value => ({ value, text: STATUS_LABELS[value], count: null }));
    return [{ value: '', text: 'Tous', count: null }, ...tabs];
}

/** Ambre tant que le dossier attend une personne ; neutre une fois exécuté, refusé ou annulé. */
export const rowTone = (status: ExitStatus): 'warn' | undefined => OPEN.includes(status) ? 'warn' : undefined;

/** Ce que le dossier attend et de qui ; rien quand il est clos : le badge de l'état suffit. */
export const nextStep = (status: ExitStatus): string | null => OPEN.includes(status) ? waitingFor(status) : null;
