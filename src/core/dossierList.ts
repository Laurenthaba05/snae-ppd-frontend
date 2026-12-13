import type { DossierNature, DossierRow, DossierStage, DossierSummary } from './types.js';
import type { StatusTab } from './catalogList.js';
import type { AlertTone } from './placementList.js';
import { NATURE_LABELS, STAGE_LABELS, lateText, natureLabel } from './dossiers.js';

/* La liste des prêts et expositions : pastilles d'étape avec ce que le serveur compte, réglages, ce que dit la ligne d'un dossier. */

/** Les réglages de la liste. `mine` vaut « true » ou rien : il part tel quel au serveur. */
export interface DossierListFilters { statut: string; nature: string; q: string; mine: string }
export type DossierSetting = 'nature' | 'mine';

/** Au départ, les dossiers ouverts : ceux qui attendent une décision, une préparation, un retour, une clôture. */
export const NO_DOSSIER_FILTERS: DossierListFilters = { statut: 'OUVERTS', nature: '', q: '', mine: '' };

/** Les étapes dans l'ordre de la vie d'un dossier, « En retard » après les originaux sortis, puis les issues closes. */
const STAGES: Array<[DossierStage | 'EN_RETARD', keyof DossierSummary | null]> = [
    ['EN_INSTRUCTION', 'aDecider'], ['A_PREPARER', 'aPreparer'], ['EN_PREPARATION', 'enPreparation'], ['EN_COURS', 'enCours'],
    ['EN_RETARD', 'enRetard'], ['A_CLORE', 'aClore'], ['CLOS', null], ['REFUSE', null], ['ANNULE', null]
];

/**
 * « Dossiers ouverts », chaque étape avec son nombre quand le serveur le compte, puis « Toutes ». Sans le résumé, les pastilles
 * restent utilisables sans nombre : un nombre qui ne se charge pas ne retire pas le filtre.
 */
export function stageTabs(summary: DossierSummary | null): StatusTab[] {
    const tabs = STAGES.map(([value, counted]) => ({
        value, text: value === 'EN_RETARD' ? 'En retard' : STAGE_LABELS[value], count: summary && counted ? summary[counted] : null
    }));
    return [{ value: 'OUVERTS', text: 'Dossiers ouverts', count: null }, ...tabs, { value: '', text: 'Toutes', count: null }];
}

/** Ce qui alerte sur un dossier : seulement le retard, avec son nombre de jours. */
export function rowAlerts(row: Pick<DossierRow, 'enRetard' | 'joursRetard'>): Array<{ text: string; tone: AlertTone }> {
    return row.enRetard ? [{ text: lateText(row), tone: 'bad' }] : [];
}

/** La couleur du repère : rouge en retard, ambre tant que le dossier attend une décision, une préparation ou une clôture. */
export function rowTone(row: Pick<DossierRow, 'enRetard' | 'etape'>): 'bad' | 'warn' | undefined {
    if (row.enRetard) return 'bad';
    return row.etape === 'EN_INSTRUCTION' || row.etape === 'A_PREPARER' || row.etape === 'A_CLORE' ? 'warn' : undefined;
}

/** L'icône de la ligne : un prêt part, une exposition s'accroche. */
export const rowIcon = (nature: DossierNature): 'send' | 'landmark' => nature === 'EXPOSITION' ? 'landmark' : 'send';

/** Les réglages actifs, un par pastille : on voit ce qui filtre la liste et on le retire d'un clic. */
export function dossierChips(filters: DossierListFilters): Array<{ key: DossierSetting; prefix?: string; text: string }> {
    const chips: Array<{ key: DossierSetting; prefix?: string; text: string }> = [];
    if (filters.nature) chips.push({ key: 'nature', prefix: 'Nature :', text: natureLabel(filters.nature) });
    if (filters.mine) chips.push({ key: 'mine', text: 'Mes dossiers' });
    return chips;
}

/** Les deux listes déroulantes repliées sous « Filtres » : la nature du dossier, puis le demandeur. */
export function dossierSettings(filters: DossierListFilters): Array<{ key: DossierSetting; name: string; all: string;
    options: Array<[string, string]>; value: string }> {
    return [
        { key: 'nature', name: 'Nature', all: 'Toutes les natures', options: Object.entries(NATURE_LABELS), value: filters.nature },
        { key: 'mine', name: 'Auteur', all: 'Tous les dossiers', options: [['true', 'Mes dossiers']], value: filters.mine }
    ];
}

/** Vrai dès qu'un réglage s'écarte du départ : la liste vide ne dit pas la même chose. */
export const hasDossierFilters = (filters: DossierListFilters): boolean =>
    filters.statut !== NO_DOSSIER_FILTERS.statut || Boolean(filters.nature || filters.q || filters.mine);
