import { ruleState } from './retentionRule.js';
import type { LegalHold, RetentionEvent, RetentionRuleListItem } from './types.js';

/**
 * La page de la rétention, rangée par tâche : les règles, les échéances, les gels légaux, puis tout ce qui mène au sort final
 * (bordereaux, tris, transferts, certificats). Chaque onglet n'apparaît qu'à qui a l'habilitation ; le serveur reste seul juge.
 */
export type RetentionTab = 'rules' | 'due' | 'holds' | 'disposal';

export const RETENTION_TABS: ReadonlyArray<readonly [RetentionTab, string]> = [
    ['rules', 'Règles'], ['due', 'Échéances'], ['holds', 'Gels légaux'], ['disposal', 'Éliminations et versements']
];

export type TabAccess = Record<RetentionTab, boolean>;

/** Les onglets que la personne peut voir, dans l'ordre de la page. */
export const visibleTabs = (access: TabAccess): RetentionTab[] => RETENTION_TABS.map(([key]) => key).filter(key => access[key]);

/** L'onglet où mène une entrée du menu : « Gel légal » ouvre les gels, « Éliminations » les bordereaux. */
export function routeTab(path: string): RetentionTab | null {
    const segments = path.split('?')[0]!.split('/').filter(Boolean);
    if (segments.includes('gel-legal')) return 'holds';
    if (segments.includes('eliminations')) return 'disposal';
    return null;
}

/** L'onglet ouvert à l'arrivée : celui de l'entrée de menu si la personne le voit, sinon le premier qu'elle voit. */
export function initialTab(path: string, tabs: readonly RetentionTab[]): RetentionTab | null {
    const wanted = routeTab(path);
    return wanted && tabs.includes(wanted) ? wanted : tabs[0] ?? null;
}

/** Les règles qui ont une version en vigueur. */
export const rulesInForce = (rules: readonly RetentionRuleListItem[]): number => rules.filter(rule => ruleState(rule).tone === 'ok').length;

/** Les échéances atteintes, à traiter. */
export const reachedDeadlines = (events: readonly RetentionEvent[]): number => events.filter(event => event.status === 'ECHEANCE').length;

/** Les gels légaux encore actifs. */
export const activeHolds = (holds: readonly LegalHold[]): number => holds.filter(hold => hold.status === 'ACTIF').length;
