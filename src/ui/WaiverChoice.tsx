import React from 'react';
import { useSession } from '../auth/session';
import { waiverLabel, waiversFor } from '../core/waivers';
import type { ConsultationRequest } from '../core/types';
import { Busy, ErrorNotice, Field, useResource } from './components';
import { useWorkspace } from './workspace';

/**
 * Choisir la dérogation qui autorise la communication d'un document restreint, parmi les demandes autorisées
 * du bénéficiaire pour ce document. Facultatif : un document sans restriction n'en demande pas.
 */
export function WaiverChoice({ documentId, beneficiaryId, value, disabled, onChange }: {
    documentId: string;
    beneficiaryId: string;
    value: string;
    disabled: boolean;
    onChange: (requestId: string) => void;
}) {
    const { consultation, epoch } = useSession();
    const { scope } = useWorkspace();
    const wanted = !!documentId && !!beneficiaryId;
    const q = useResource<ConsultationRequest[]>(async signal => {
        if (!wanted) return [];
        return scope.institutionId ? consultation!.requestsByInstitution(scope.institutionId, signal) : consultation!.myRequests(signal);
    }, JSON.stringify(['waivers', wanted, scope.institutionId, epoch]));
    const waivers = waiversFor(q.data ?? [], documentId, beneficiaryId);
    const hint = !wanted ? 'Choisissez d’abord le document et le bénéficiaire.'
        : 'Requise uniquement si le document est restreint : une demande autorisée pour ce bénéficiaire.';
    return <Field label="Dérogation associée" hint={hint} wide>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : <select aria-label="Dérogation associée" value={value} disabled={disabled || !wanted}
                onChange={e => onChange(e.target.value)}>
                <option value="">{wanted && waivers.length === 0
                    ? 'Aucune demande autorisée pour ce document et ce bénéficiaire' : 'Aucune dérogation'}</option>
                {waivers.map(request => <option key={request.id} value={request.id}>{waiverLabel(request)}</option>)}
            </select>}
    </Field>;
}
