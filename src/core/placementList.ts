import type { PlacementGap, PlacementRow } from './types.js';
import type { StatusTab } from './catalogList.js';
import { GAP_LABELS, SEVERITY, ageText, dayText, gapLabel, placeText, worstGap } from './placement.js';

/* La liste des archives qui s'écartent de leur place : les pastilles d'écart, la ligne d'une archive, où elle est vraiment. */

const DAY = 86_400_000;

/** « Tous », puis chaque écart du plus grave au moins grave. Le serveur ne compte pas par écart : les pastilles n'ont pas de nombre. */
export function gapTabs(): StatusTab[] {
    return [{ value: '', text: 'Tous', count: null }, ...SEVERITY.map(gap => ({ value: gap, text: GAP_LABELS[gap], count: null }))];
}

export type AlertTone = 'bad' | 'warn' | 'quiet';
const TONES: Record<PlacementGap, AlertTone> = {
    INTROUVABLE: 'bad', AUTRE_EMPLACEMENT: 'warn', SORTIE_EN_RETARD: 'warn', NON_VERIFIEE: 'quiet', VERIFICATION_ANCIENNE: 'quiet'
};

/** Les écarts d'une archive en alertes, le plus grave d'abord, chacun de la couleur de sa gravité. */
export function rowAlerts(gaps: readonly PlacementGap[]): Array<{ text: string; tone: AlertTone }> {
    return SEVERITY.filter(gap => gaps.includes(gap)).map(gap => ({ text: gapLabel(gap), tone: TONES[gap] }));
}

/** Le repère de la ligne : la couleur et l'icône de l'écart le plus grave. */
export function rowMark(gaps: readonly PlacementGap[]): { icon: string; tone: 'bad' | 'warn' | undefined } {
    switch (worstGap(gaps)) {
        case 'INTROUVABLE': return { icon: 'alert', tone: 'bad' };
        case 'AUTRE_EMPLACEMENT': return { icon: 'pin', tone: 'warn' };
        case 'SORTIE_EN_RETARD': return { icon: 'clock', tone: 'warn' };
        default: return { icon: 'help', tone: undefined };
    }
}

/** Où est l'archive en ce moment, et sur quoi on le sait : la ligne « Constat » d'une archive. */
export type CurrentLine =
    | { kind: 'elsewhere'; place: string }
    | { kind: 'out'; destination: string | null; returnOn: string | null }
    | { kind: 'missing'; age: string }
    | { kind: 'unchecked'; everChecked: boolean }
    | { kind: 'checked'; age: string };

/** Ancienneté en jours d'un constat, ou null s'il n'y en a pas. */
export function ageInDays(iso: string | null, now: number): number | null {
    const at = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(at) ? null : Math.max(0, Math.floor((now - at) / DAY));
}

/** Ce que l'on sait de la place actuelle d'une archive. On constate, on ne devine pas : sans constat, la place n'est que présumée. */
export function currentLine(row: Pick<PlacementRow, 'actuel' | 'ecarts' | 'verifieLe'>, now: number): CurrentLine {
    const { actuel } = row;
    const age = ageText(ageInDays(row.verifieLe, now));
    switch (actuel.source) {
        case 'CONSTATE_AILLEURS': return { kind: 'elsewhere', place: placeText(actuel.unite) };
        case 'EN_SORTIE':
            return { kind: 'out', destination: actuel.destination ? placeText(actuel.destination) : null,
                returnOn: actuel.retourPrevu ? dayText(actuel.retourPrevu) : null };
        case 'INTROUVABLE': return { kind: 'missing', age };
        default:
            return row.ecarts.includes('NON_VERIFIEE')
                ? { kind: 'unchecked', everChecked: row.verifieLe !== null } : { kind: 'checked', age };
    }
}
