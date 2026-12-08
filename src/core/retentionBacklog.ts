/** Les documents clos dont l'échéance de conservation ne peut pas être calculée, et ce qu'il faut faire pour chacun. */
export interface BacklogItem {
    documentId: string;
    reference: string;
    title: string;
    departmentId: string | null;
    closedAt: string | null;
    reason: string;
    examinedAt: string | null;
}
export interface BacklogPage { total: number; byReason: Record<string, number>; items: BacklogItem[]; page: number; size: number }
export interface RecalculationResult { examined: number; planned: number; blocked: number; failed: number; becameDue: number }

interface ReasonText { label: string; advice: string }

const REASONS: Record<string, ReasonText> = {
    NO_APPLICABLE_RULE: {
        label: 'Aucune règle applicable', advice: 'Créez ou activez une règle qui vise ce type de document ou sa rubrique.'
    },
    RULES_AMBIGUOUS: { label: 'Règles en concurrence', advice: 'Précisez ou désactivez l’une des règles qui s’appliquent.' },
    BASE_DATE_MISSING: {
        label: 'Date de départ absente', advice: 'Complétez la date d’où part le délai, par exemple la date du document.'
    },
    BASE_DATE_FUTURE: {
        label: 'Date de départ à venir', advice: 'Vérifiez la date du document ; si elle est juste, le calcul se fera ce jour-là.'
    },
    EVENT_NOT_DECLARED: { label: 'Événement non constaté', advice: 'Constatez l’événement qui déclenche le délai.' },
    EVENT_TO_APPLY: { label: 'Événement à appliquer', advice: 'Ouvrez la fiche, onglet Conservation, et appliquez l’événement constaté.' },
    DOSSIER_REQUIRED: { label: 'Document hors dossier', advice: 'Rangez le document dans un dossier avec « Corriger la saisie ».' },
    DOSSIER_NOT_CLOSED: { label: 'Dossier encore ouvert', advice: 'Le calcul se fera à la clôture du dossier.' },
    NOT_EXAMINED: { label: 'Pas encore examiné', advice: 'Lancez le calcul, ou attendez le prochain passage automatique.' }
};

export const backlogReason = (reason: string): ReasonText => REASONS[reason] ?? { label: reason, advice: '' };

/** Les motifs présents, les plus fréquents d'abord. */
export function reasonCounts(byReason: Record<string, number>): { reason: string; count: number }[] {
    return Object.entries(byReason)
        .filter(([, count]) => count > 0)
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

/** Le compte rendu d'un calcul lancé à la main, morceau par morceau : chacun se traduit seul. */
export function recalculationSummary(result: RecalculationResult): string[] {
    if (result.examined === 0 && result.becameDue === 0) return ['Aucun document à examiner.'];
    const parts = [
        `${result.examined} ${result.examined > 1 ? 'documents examinés' : 'document examiné'}`,
        `${result.planned} ${result.planned > 1 ? 'échéances calculées' : 'échéance calculée'}`,
        `${result.blocked} sans échéance possible`
    ];
    if (result.failed > 0) parts.push(`${result.failed} en erreur`);
    if (result.becameDue > 0) parts.push(`${result.becameDue} ${result.becameDue > 1 ? 'arrivées à échéance' : 'arrivée à échéance'}`);
    return parts;
}
