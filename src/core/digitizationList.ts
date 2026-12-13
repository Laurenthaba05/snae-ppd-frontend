import type { DigitizationOrderRow } from './types.js';
import type { StatusTab } from './catalogList.js';
import type { AlertTone } from './placementList.js';
import { STATUS_FILTERS, stageTone } from './digitizationOrders.js';
import { lateText } from './movements.js';

/* La liste des commandes de numérisation : pastilles d'étape, réglage, ce que dit la ligne d'une commande. */

/** Les réglages de la liste. `mine` vaut « true » ou rien : il part tel quel au serveur. */
export interface OrderListFilters { statut: string; q: string; mine: string }

/** Au départ, les commandes ouvertes : celles qui attendent quelqu'un ou que l'atelier traite. */
export const NO_ORDER_FILTERS: OrderListFilters = { statut: 'OUVERTES', q: '', mine: '' };

/** Les commandes ouvertes, celles à prendre en charge, chaque statut, puis « Toutes ». Sans nombre : le serveur ne compte pas. */
export function stageTabs(): StatusTab[] {
    return [...STATUS_FILTERS.map(([value, text]) => ({ value, text, count: null })), { value: '', text: 'Toutes', count: null }];
}

/** Ce qui alerte sur une commande : le retard avec son nombre de jours, puis, en discret, une numérisation refaite. */
export function rowAlerts(
    row: Pick<DigitizationOrderRow, 'enRetard' | 'joursRetard' | 'reprise'>
): Array<{ text: string; tone: AlertTone }> {
    const alerts: Array<{ text: string; tone: AlertTone }> = [];
    if (row.enRetard) alerts.push({ text: lateText(row), tone: 'bad' });
    if (row.reprise) alerts.push({ text: 'Nouvelle numérisation', tone: 'quiet' });
    return alerts;
}

/** La couleur du repère : rouge en retard, ambre tant que la commande attend quelqu'un, neutre quand l'atelier travaille. */
export function rowTone(row: Pick<DigitizationOrderRow, 'enRetard' | 'etape'>): 'bad' | 'warn' | undefined {
    const tone = stageTone(row.etape, row.enRetard);
    return tone === 'bad' || tone === 'warn' ? tone : undefined;
}

/** L'unique réglage de la liste : toutes les commandes, ou les miennes. */
export function orderSettings(filters: OrderListFilters): Array<{ key: 'mine'; name: string; all: string; options: Array<[string, string]>;
    value: string }> {
    return [{ key: 'mine', name: 'Commandes', all: 'Toutes les commandes', options: [['true', 'Mes commandes']], value: filters.mine }];
}

/** Vrai dès qu'un réglage s'écarte du départ : la liste vide ne dit pas la même chose. */
export const hasOrderFilters = (filters: OrderListFilters): boolean =>
    filters.statut !== NO_ORDER_FILTERS.statut || Boolean(filters.q || filters.mine);
