import { can } from './policy.js';
import type { Me } from './types.js';

/* La page des archives physiques : ses onglets, selon les droits, et l'arbre des lieux avec ce que chacun contient. */

export type PhysicalTab = 'magasins' | 'sorties' | 'suivi' | 'occupation' | 'elimination' | 'risques';

export const PHYSICAL_TAB_LABELS: Record<PhysicalTab, string> = {
    magasins: 'Magasins',
    sorties: 'Sorties',
    suivi: 'Écarts et alertes',
    occupation: 'Occupation',
    elimination: 'Élimination',
    risques: 'Risques et urgence',
};

/** Les procès-verbaux d'élimination se montrent à qui peut les proposer, les valider ou les exécuter. */
export const canSeeEliminations = (me: Me | null): boolean =>
    ['DISPOSITION_PROPOSE', 'DISPOSITION_VALIDATE', 'DISPOSITION_EXECUTE'].some(code => can(me, code, {}));

/** Les risques et le plan d'urgence se montrent à qui les gère, les approuve ou lit les archives physiques. */
export const canSeeRisks = (me: Me | null): boolean =>
    ['PHYSICALARCHIVES_RISK_MANAGE', 'PHYSICALARCHIVES_RISK_APPROVE', 'PHYSICALARCHIVES_READ'].some(code => can(me, code, {}));

/** Un onglet dont le contenu serait vide faute de droit n'est pas proposé. */
export function physicalTabs(me: Me | null): PhysicalTab[] {
    const tabs: PhysicalTab[] = ['magasins', 'sorties', 'suivi', 'occupation'];
    if (canSeeEliminations(me)) tabs.push('elimination');
    if (canSeeRisks(me)) tabs.push('risques');
    return tabs;
}

interface Place { id: string; parentId: string | null; libelle: string }

export interface PlaceNode<T extends Place> { place: T; depth: number }

/**
 * Les lieux dans l'ordre de l'arbre : un parent, puis ses enfants, chacun trié par libellé.
 * Un lieu dont le parent n'est pas lisible reste visible, à la racine.
 */
export function placeTree<T extends Place>(places: readonly T[]): PlaceNode<T>[] {
    const known = new Set(places.map(p => p.id));
    const children = new Map<string, T[]>();
    for (const place of [...places].sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'))) {
        const key = place.parentId && known.has(place.parentId) ? place.parentId : '';
        children.set(key, [...(children.get(key) ?? []), place]);
    }
    const walk = (key: string, depth: number): PlaceNode<T>[] =>
        (children.get(key) ?? []).flatMap(place => [{ place, depth }, ...walk(place.id, depth + 1)]);
    return walk('', 0);
}

/** Le nombre d'unités de rangement de chaque lieu, celles de ses sous-lieux comprises. */
export function unitCounts(places: readonly Place[], units: readonly { localisationId: string }[]): Map<string, number> {
    const parents = new Map(places.map(p => [p.id, p.parentId] as const));
    const counts = new Map<string, number>();
    for (const unit of units) {
        let current: string | null | undefined = unit.localisationId;
        for (let depth = 0; current && depth < 20; depth++) {
            counts.set(current, (counts.get(current) ?? 0) + 1);
            current = parents.get(current);
        }
    }
    return counts;
}
