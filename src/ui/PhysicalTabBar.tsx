import React, { useRef } from 'react';
import { useSession } from '../auth/session';
import { useResource } from './components';
import { PHYSICAL_TAB_LABELS } from '../core/physicalPage';
import type { PhysicalTab } from '../core/physicalPage';
import { listParams } from '../core/physicalExit';

/** La dernière valeur connue : un compteur ne clignote pas pendant qu'on le relit. */
function useKept(value: number | undefined, more: boolean): string | undefined {
    const kept = useRef<string | undefined>(undefined);
    if (value !== undefined) kept.current = value + (more ? '+' : '');
    return kept.current;
}

/**
 * Les onglets de la page, avec ce qui attend quelqu'un : les sorties en cours, les écarts et les alertes.
 * Les compteurs sont relus à chaque changement d'onglet ; s'ils ne se lisent pas, l'onglet reste sans chiffre et son contenu dit l'erreur.
 */
export function PhysicalTabBar({ tabs, active, revision, onChange }: {
    tabs: readonly PhysicalTab[];
    active: PhysicalTab;
    revision: number;
    onChange: (tab: PhysicalTab) => void;
}) {
    const { physicalArchives, epoch } = useSession();
    const key = epoch + ':' + revision;
    const exits = useResource(
        s => physicalArchives!.exitRequests(listParams({ statut: 'OUVERTES', q: '' }), 0, s), 'physical-count-exits:' + key);
    const gaps = useResource(
        s => physicalArchives!.placementGaps({ ecart: '', q: '', page: 0, size: 1 }, s), 'physical-count-gaps:' + key);
    const alerts = useResource(s => physicalArchives!.conditionAlerts(0, s), 'physical-count-alerts:' + key);
    const counts: Partial<Record<PhysicalTab, string>> = {
        sorties: useKept(exits.data?.items.length, exits.data?.hasMore ?? false),
        suivi: useKept(gaps.data && alerts.data ? gaps.data.total + alerts.data.items.length : undefined, alerts.data?.hasMore ?? false),
    };
    return <div role="tablist" className="asset-tabs page-tabs pa-tabs" aria-label="Sections des archives physiques">
        {tabs.map(tab => <button key={tab} type="button" role="tab" id={'pa-tab-' + tab} aria-selected={tab === active}
            aria-controls="pa-tabpanel" className={tab === active ? 'active' : ''} onClick={() => onChange(tab)}>
            {PHYSICAL_TAB_LABELS[tab]}
            {counts[tab] !== undefined && <> <span className={'pa-count' + (counts[tab] === '0' ? '' : ' due')}>{counts[tab]}</span></>}
        </button>)}
    </div>;
}
