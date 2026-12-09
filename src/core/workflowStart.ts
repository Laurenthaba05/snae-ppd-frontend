import type { WorkflowDefinition } from './types.js';

/**
 * Démarrer un circuit sur un document : on peut laisser le serveur choisir le circuit lié au type du document,
 * ou en désigner un. Seuls les circuits actifs pour les documents se désignent ; on les nomme, on ne recopie pas d'identifiant.
 */
export function startableDefinitions(definitions: readonly WorkflowDefinition[]): WorkflowDefinition[] {
    return definitions
        .filter(definition => definition.status === 'ACTIF' && definition.domain === 'DOCUMENT')
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** « Circuit national (version 2) ». */
export const definitionLabel = (definition: Pick<WorkflowDefinition, 'name' | 'version'>): string =>
    definition.name + ' (version ' + definition.version + ')';
