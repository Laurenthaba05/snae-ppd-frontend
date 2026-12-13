import type { CampaignStatus, RecolementProgress, RecolementSummary } from './types.js';
import type { StatusTab } from './catalogList.js';
import type { AlertTone } from './placementList.js';
import { CAMPAIGN_LABELS } from './recolement.js';

/* La liste des campagnes de récolement : les pastilles d'étape, ce qui demande du travail, l'avancement en une ligne. */

/** Les étapes d'une campagne, dans l'ordre de sa vie. */
export const CAMPAIGN_STAGES: CampaignStatus[] = ['PLANIFIEE', 'EN_COURS', 'CLOTUREE', 'ANNULEE'];

/** « Toutes », puis chaque étape. Le serveur ne compte pas par étape : les pastilles n'ont pas de nombre. */
export function campaignTabs(): StatusTab[] {
    const stages = CAMPAIGN_STAGES.map(stage => ({ value: stage, text: CAMPAIGN_LABELS[stage], count: null }));
    return [{ value: '', text: 'Toutes', count: null }, ...stages];
}

/** Une campagne ouverte est une campagne où il reste du travail : planifiée ou en cours. */
export const isOpen = (status: CampaignStatus): boolean => status === 'PLANIFIEE' || status === 'EN_COURS';

/** La date de fin prévue est passée alors que la campagne n'est pas terminée. */
export function isOverdue(campaign: Pick<RecolementSummary, 'statut' | 'dateFinPrevue'>, now: number): boolean {
    const end = campaign.dateFinPrevue?.slice(0, 10);
    return Boolean(end) && isOpen(campaign.statut) && end! < new Date(now).toISOString().slice(0, 10);
}

/** Ce qui demande du travail dans une campagne ouverte, le plus grave d'abord ; une campagne terminée ne montre rien. */
export function campaignAlerts(campaign: RecolementSummary, now: number): Array<{ text: string; tone: AlertTone }> {
    if (!isOpen(campaign.statut)) return [];
    const { introuvables: missing, autresEmplacements: elsewhere } = campaign.progres;
    const alerts: Array<{ text: string; tone: AlertTone }> = [];
    if (missing > 0) alerts.push({ text: missing > 1 ? `${missing} introuvables` : `${missing} introuvable`, tone: 'bad' });
    if (elsewhere > 0) {
        alerts.push({ text: elsewhere > 1 ? `${elsewhere} trouvées ailleurs` : `${elsewhere} trouvée ailleurs`, tone: 'warn' });
    }
    if (isOverdue(campaign, now)) alerts.push({ text: 'Date de fin dépassée', tone: 'warn' });
    return alerts;
}

/** L'avancement en quelques mots : la part vérifiée, ou rien quand la campagne n'a pas encore d'éléments. */
export const progressText = (progress: Pick<RecolementProgress, 'total' | 'verifiesPourcent'>): string =>
    progress.total === 0 ? 'Aucun élément' : `${progress.verifiesPourcent} % vérifié`;

/** L'avancement en une phrase, pour les lecteurs d'écran : ce qui est vérifié, reporté et reste à faire. */
export function progressSummary(progress: RecolementProgress): string {
    if (progress.total === 0) return 'Aucun élément';
    const { verifies, total, reportes, restants } = progress;
    return `${verifies} vérifié${verifies > 1 ? 's' : ''} sur ${total} (${progress.verifiesPourcent} %), `
        + `${reportes} reporté${reportes > 1 ? 's' : ''}, ${restants} à vérifier`;
}
