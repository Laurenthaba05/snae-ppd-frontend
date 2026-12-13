import type { EntryDashboard, EntryStatus, EntrySummary, HeritageReprise } from './types.js';
import { dateText } from './heritageAssets.js';
import { ENTRY_STATUS_LABELS } from './heritageEntries.js';
import type { StatusTab } from './catalogList.js';

/* L'onglet Entrées : les étapes en pastilles, les chiffres en tête, les entrées qui attendent, les manques d'un lot de reprise. */

export const isoDay = (iso: string | null | undefined): string => iso ? dateText('EXACTE', iso, iso) : '—';

/** Toutes les étapes d'une entrée, dans l'ordre du parcours. */
export const ENTRY_STAGES: EntryStatus[] = ['RECUE', 'EN_EXAMEN', 'COMPLEMENT_REQUIS', 'SITUATION_A_CLARIFIER', 'ACCEPTEE', 'REFUSEE',
    'FORMALISEE', 'RETOURNEE'];

/** Les étapes où une entrée attend encore une décision : celles que le serveur compte pour « sans décision depuis 30 jours ». */
const PENDING: ReadonlySet<EntryStatus> = new Set<EntryStatus>(['RECUE', 'EN_EXAMEN', 'COMPLEMENT_REQUIS', 'SITUATION_A_CLARIFIER']);
const DAY = 86_400_000;
export const WAITING_DAYS = 30;

/** Les pastilles d'étape : « Toutes », puis les étapes qui ont des entrées (ou celle qui est choisie, pour pouvoir la relâcher). */
export function entryTabs(dashboard: EntryDashboard | undefined, chosen: string): StatusTab[] {
    const tabs: StatusTab[] = [{ value: '', text: 'Toutes', count: dashboard ? dashboard.total : null }];
    for (const stage of ENTRY_STAGES) {
        const count = dashboard ? dashboard.parStatut[stage] ?? 0 : null;
        if (count || stage === chosen) tabs.push({ value: stage, text: ENTRY_STATUS_LABELS[stage], count });
    }
    return tabs;
}

export type EntryFigureKey = 'total' | 'toExamine' | 'complements' | 'waiting';
export interface EntryFigure { key: EntryFigureKey; label: string; value: number; note?: string; open: false }

/** Les chiffres en tête : ce sont des totaux de plusieurs étapes, les pastilles font le filtre. */
export function entryFigures(dashboard: EntryDashboard): EntryFigure[] {
    const by = (...stages: EntryStatus[]): number => stages.reduce((sum, stage) => sum + (dashboard.parStatut[stage] ?? 0), 0);
    return [
        { key: 'total', label: 'Entrées', value: dashboard.total, open: false },
        { key: 'toExamine', label: 'À examiner', value: by('RECUE', 'EN_EXAMEN'), open: false },
        { key: 'complements', label: 'Compléments à obtenir', note: 'à relancer', open: false,
            value: by('COMPLEMENT_REQUIS', 'SITUATION_A_CLARIFIER') },
        { key: 'waiting', label: 'Sans décision depuis 30 jours', note: 'à décider', open: false,
            value: dashboard.sansDecisionDepuisJours }
    ];
}

/** Depuis combien de jours une entrée attend une décision, si c'est plus de 30 jours ; sinon rien. Même règle que le serveur. */
export function waitingDays(entry: Pick<EntrySummary, 'statut' | 'updatedAt'>, now: number): number | null {
    if (!PENDING.has(entry.statut)) return null;
    const elapsed = now - Date.parse(entry.updatedAt);
    return elapsed > WAITING_DAYS * DAY ? Math.floor(elapsed / DAY) : null;
}

export type RepriseGapKey = 'noDate' | 'noSummary' | 'provenance' | 'value' | 'noOriginal';

/** Un manque d'un lot ; `routine` dit qu'il est normal à l'import (valeur et original viennent après) : la ligne ne le montre pas. */
export interface RepriseGap { key: RepriseGapKey; value: number; routine: boolean }

/** Ce qui manque à un lot : seulement ce qui n'est pas à zéro, jamais inventé. */
type LotGaps = Pick<HeritageReprise, 'sansDate' | 'sansResume' | 'provenanceAEtablir' | 'valeurNonEvaluee' | 'sansOriginal'>;
export function repriseGaps(lot: LotGaps): RepriseGap[] {
    const all: RepriseGap[] = [
        { key: 'provenance', value: lot.provenanceAEtablir, routine: false }, { key: 'noDate', value: lot.sansDate, routine: false },
        { key: 'noSummary', value: lot.sansResume, routine: false }, { key: 'noOriginal', value: lot.sansOriginal, routine: true },
        { key: 'value', value: lot.valeurNonEvaluee, routine: true }];
    return all.filter(gap => gap.value > 0);
}

/** Le manque dit en une ligne, accord compris. */
export function gapText({ key, value: n }: RepriseGap): string {
    switch (key) {
        case 'noDate': return `${n} sans date`;
        case 'noSummary': return `${n} sans résumé`;
        case 'noOriginal': return `${n} sans original`;
        case 'provenance': return n > 1 ? `${n} provenances à établir` : `${n} provenance à établir`;
        default: return n > 1 ? `${n} valeurs non évaluées` : `${n} valeur non évaluée`;
    }
}

/** Ce que la ligne d'un lot montre en alerte : les manques qui demandent du travail, tant que le lot est ouvert. */
export function repriseWarnings(lot: HeritageReprise): string[] {
    return lot.statut === 'OUVERTE' ? repriseGaps(lot).filter(gap => !gap.routine).map(gapText) : [];
}
