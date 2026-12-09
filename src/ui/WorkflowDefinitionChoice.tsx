import React from 'react';
import { useSession } from '../auth/session';
import { definitionLabel, startableDefinitions } from '../core/workflowStart';
import type { WorkflowDefinition } from '../core/types';
import { Busy, Field, useResource } from './components';
import { useWorkspace } from './workspace';

/**
 * Désigner le circuit à démarrer sur un document, par son nom. Vide : le serveur prend le circuit lié au type du document.
 * Si la liste des circuits n'est pas lisible avec les droits de la personne, le circuit automatique reste possible.
 */
export function WorkflowDefinitionChoice({ value, disabled, onChange }: {
    value: string;
    disabled: boolean;
    onChange: (definitionId: string) => void;
}) {
    const { workflow, epoch } = useSession();
    const { scope } = useWorkspace();
    const q = useResource<WorkflowDefinition[]>(s => workflow!.definitions(scope.institutionId, s),
        JSON.stringify(['startable-definitions', scope.institutionId, epoch]));
    if (q.error) {
        return <p className="page-note span2">
            La liste des circuits n’est pas disponible : le circuit lié au type du document sera utilisé.</p>;
    }
    return <Field label="Définition du circuit" hint="Automatique : le circuit lié au type du document." wide>
        {q.loading ? <Busy /> : <select aria-label="Définition du circuit" value={value} disabled={disabled}
            onChange={e => onChange(e.target.value)}>
            <option value="">Automatique</option>
            {startableDefinitions(q.data ?? []).map(definition =>
                <option key={definition.id} value={definition.id}>{definitionLabel(definition)}</option>)}
        </select>}
    </Field>;
}
