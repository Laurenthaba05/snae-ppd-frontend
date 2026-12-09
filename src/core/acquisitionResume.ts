import { formatDay } from './format.js';

/** Ce qu'il faut savoir d'une opération pour la proposer à la reprise : le reste du détail se lit une fois l'opération ouverte. */
export interface ResumableOperation {
    id: string;
    label: string;
    state: string;
    updatedAt: string;
    canResume: boolean;
}

/**
 * Les opérations qu'on peut reprendre, la plus récente d'abord : une personne reprend « l'import d'hier »,
 * elle ne connaît pas son identifiant.
 * Celles dont le fichier source n'est plus disponible ne se proposent pas : les ouvrir échouerait.
 */
export function resumableOperations<T extends ResumableOperation>(items: readonly T[]): T[] {
    return items.filter(item => item.canResume).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** « registre-1953.csv · À confirmer · 8 déc. 2026 ». */
export const operationChoiceLabel = (item: Pick<ResumableOperation, 'label' | 'updatedAt'>, stateLabel: string): string =>
    item.label + ' · ' + stateLabel + ' · ' + formatDay(item.updatedAt);
