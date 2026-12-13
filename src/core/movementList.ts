import type { MovementRequestStatus, MovementRow } from './types.js';
import type { StatusTab } from './catalogList.js';
import type { AlertTone } from './placementList.js';
import { NEXT_STEPS, PURPOSE_LABELS, STATUS_LABELS, isOpen, lateText, purposeLabel } from './movements.js';

/* La liste des demandes de sortie : les pastilles d'étape, les réglages, ce que dit la ligne d'une demande. */

/** Les réglages de la liste. `enRetard` et `mine` valent « true » ou rien : ils partent tels quels au serveur. */
export interface MovementListFilters { statut: string; objet: string; q: string; enRetard: string; mine: string }
export type MovementSetting = 'objet' | 'enRetard' | 'mine';

/** Au départ, les demandes ouvertes : celles qui attendent une décision, une remise ou un retour. */
export const NO_MOVEMENT_FILTERS: MovementListFilters = { statut: 'OUVERTES', objet: '', q: '', enRetard: '', mine: '' };

/** Les étapes dans l'ordre de la vie d'une demande, puis les deux issues sans sortie. */
const STAGES: MovementRequestStatus[] = ['DEMANDEE', 'AUTORISEE', 'REMISE', 'RECUE', 'RETOURNEE', 'REFUSEE', 'ANNULEE'];

/** Deux regroupements, chaque étape, puis « Toutes ». Le serveur ne compte pas par étape : pas de nombre. */
export function stageTabs(): StatusTab[] {
    const stages = STAGES.map(stage => ({ value: stage, text: STATUS_LABELS[stage], count: null }));
    return [{ value: 'OUVERTES', text: 'Demandes ouvertes', count: null }, { value: 'DEHORS', text: 'Originaux sortis', count: null },
        ...stages, { value: '', text: 'Toutes', count: null }];
}

/** Ce qui alerte sur une demande : seulement le retard, avec son nombre de jours. */
export function rowAlerts(row: Pick<MovementRow, 'enRetard' | 'joursRetard'>): Array<{ text: string; tone: AlertTone }> {
    return row.enRetard ? [{ text: lateText(row), tone: 'bad' }] : [];
}

/** La couleur du repère : rouge en retard, ambre tant que la demande attend une décision ou une remise. */
export function rowTone(row: Pick<MovementRow, 'enRetard' | 'statut'>): 'bad' | 'warn' | undefined {
    if (row.enRetard) return 'bad';
    return row.statut === 'DEMANDEE' || row.statut === 'AUTORISEE' ? 'warn' : undefined;
}

/** Ce que la demande attend ensuite ; rien quand elle est close. */
export const nextStep = (status: MovementRequestStatus): string | null => isOpen(status) ? NEXT_STEPS[status] : null;

/** Les réglages actifs, un par pastille : on voit ce qui filtre la liste et on le retire d'un clic. */
export function movementChips(filters: MovementListFilters): Array<{ key: MovementSetting; prefix?: string; text: string }> {
    const chips: Array<{ key: MovementSetting; prefix?: string; text: string }> = [];
    if (filters.objet) chips.push({ key: 'objet', prefix: 'Pour quoi :', text: purposeLabel(filters.objet) });
    if (filters.enRetard) chips.push({ key: 'enRetard', text: 'Sorties en retard' });
    if (filters.mine) chips.push({ key: 'mine', text: 'Mes demandes' });
    return chips;
}

/** Les trois listes déroulantes repliées sous « Filtres » : l'objet de la sortie, le retard, le demandeur. */
export function movementSettings(filters: MovementListFilters): Array<{ key: MovementSetting; name: string; all: string;
    options: Array<[string, string]>; value: string }> {
    return [
        { key: 'objet', name: 'Pour quoi', all: 'Tous les objets', options: Object.entries(PURPOSE_LABELS), value: filters.objet },
        { key: 'enRetard', name: 'Retard', all: 'Toutes les sorties', options: [['true', 'Sorties en retard']], value: filters.enRetard },
        { key: 'mine', name: 'Demandeur', all: 'Toutes les demandes', options: [['true', 'Mes demandes']], value: filters.mine }
    ];
}

/** Vrai dès qu'un réglage s'écarte du départ : la liste vide ne dit pas la même chose. */
export const hasMovementFilters = (filters: MovementListFilters): boolean =>
    filters.statut !== NO_MOVEMENT_FILTERS.statut || Boolean(filters.objet || filters.q || filters.enRetard || filters.mine);
