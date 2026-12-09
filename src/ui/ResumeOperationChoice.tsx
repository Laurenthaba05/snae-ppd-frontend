import React from 'react';
import type { AcquisitionApi, AcquisitionOperationType } from '../api/acquisition';
import { operationChoiceLabel, resumableOperations } from '../core/acquisitionResume';
import { acquisitionStates } from './AcquisitionHistory';
import { Busy, ErrorNotice, Field, useResource } from './components';
import { useWorkspace } from './workspace';

/** Reprendre une opération d'import ou d'extraction après une interruption : on la choisit parmi les siennes. */
export function ResumeOperationChoice({ api, type, label, value, disabled, onChange }: {
    api: AcquisitionApi;
    type: AcquisitionOperationType;
    label: string;
    value: string;
    disabled?: boolean;
    onChange: (operationId: string) => void;
}) {
    const { scope } = useWorkspace();
    const request = { type, institutionId: scope.institutionId ?? undefined, departmentId: scope.departmentId ?? undefined, page: 0 };
    const q = useResource(s => api.operations(request, s), JSON.stringify(['resume-choice', request]));
    const choices = resumableOperations(q.data?.items ?? []);
    return <Field label={label} hint="Vos opérations les plus récentes.">
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
                <option value="">{choices.length ? 'Choisir une opération' : 'Aucune opération à reprendre'}</option>
                {choices.map(item => <option key={item.id} value={item.id}>
                    {operationChoiceLabel(item, acquisitionStates[item.state] ?? item.state)}</option>)}
            </select>}
    </Field>;
}
