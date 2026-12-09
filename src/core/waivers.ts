import { formatDay } from './format.js';
import type { ConsultationRequest } from './types.js';

/**
 * La dérogation d'une communication : le serveur n'accepte qu'une demande autorisée, qui vise ce document
 * et dont le demandeur est le bénéficiaire. On ne propose donc que celles-là, jamais un identifiant à recopier.
 */
export function waiversFor(
    requests: readonly ConsultationRequest[], documentId: string | null, beneficiaryId: string | null,
): ConsultationRequest[] {
    if (!documentId || !beneficiaryId) return [];
    return requests.filter(request =>
        request.statut === 'AUTORISEE' && request.documentId === documentId && request.demandeurId === beneficiaryId);
}

/** « Consultation pour une étude généalogique · autorisée le 12 nov. 2026 » ; la date manque : le motif seul. */
export function waiverLabel(request: Pick<ConsultationRequest, 'motif' | 'dateDecision'>): string {
    return request.dateDecision ? request.motif + ' · autorisée le ' + formatDay(request.dateDecision) : request.motif;
}
