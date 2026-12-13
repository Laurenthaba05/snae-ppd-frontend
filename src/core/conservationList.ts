import type { ConservationAttention, ConservationQueueRow } from './types.js';
import type { StatusTab } from './catalogList.js';
import type { AlertTone } from './placementList.js';
import { ATTENTION_LABELS, ATTENTION_ORDER, attentionLabel, attentionTone, worstAttention } from './conservation.js';

/* La liste des originaux à suivre : les pastilles de point d'attention, ce que dit la ligne d'un original. */

/** « Tous », puis chaque point d'attention du plus grave au moins grave. Le serveur ne compte pas par point : pas de nombre. */
export function attentionTabs(): StatusTab[] {
    const tabs = ATTENTION_ORDER.map(attention => ({ value: attention, text: ATTENTION_LABELS[attention], count: null }));
    return [{ value: '', text: 'Tous', count: null }, ...tabs];
}

const toneOf = (attention: ConservationAttention): AlertTone => {
    const tone = attentionTone(attention);
    return tone === 'bad' || tone === 'warn' ? tone : 'quiet';
};

/** Les points d'attention d'un original en alertes, le plus grave d'abord, chacun de la couleur de sa gravité. */
export function rowAlerts(attention: readonly ConservationAttention[]): Array<{ text: string; tone: AlertTone }> {
    return ATTENTION_ORDER.filter(item => attention.includes(item)).map(item => ({ text: attentionLabel(item), tone: toneOf(item) }));
}

/** La couleur du repère de la ligne : celle du point d'attention le plus grave, ou aucune. */
export function rowTone(attention: readonly ConservationAttention[]): 'bad' | 'warn' | undefined {
    const tone = attentionTone(worstAttention(attention));
    return tone === 'bad' || tone === 'warn' ? tone : undefined;
}

/** Ce qui vaut d'être dit en plus de l'état : une manipulation non libre, une urgence. */
export function worthSaying(row: Pick<ConservationQueueRow, 'manipulation' | 'urgence'>): { handling: boolean; urgency: boolean } {
    return {
        handling: row.manipulation !== null && row.manipulation !== 'LIBRE',
        urgency: row.urgence !== null && row.urgence !== 'AUCUNE'
    };
}
