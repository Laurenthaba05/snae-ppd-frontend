import React from 'react';
import { Badge } from './components';
import { FilterBar } from './FilterBar';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { ProgressBar } from './RecolementProgress';
import { dayText } from '../core/placement';
import { campaignLabel, dateRangeText } from '../core/recolement';
import { campaignAlerts } from '../core/recolementList';
import type { RecolementSummary } from '../core/types';
import './HeritageRecolementRow.css';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'une campagne montre d'abord : son libellé, ce qui demande du travail, son périmètre, ses dates, son avancement. */
function describe(campaign: RecolementSummary, now: number): RowView {
    const closed = campaign.statut === 'CLOTUREE' && campaign.clotureLe;
    return {
        mark: <Icon name="docCheck" size={19} />, round: false, title: campaign.libelle, warnings: [],
        alerts: campaignAlerts(campaign, now),
        subline: <Dotted parts={[campaign.numero,
            campaign.localisation.length ? campaign.localisation.join(' › ') : 'Toute l’institution',
            closed ? <>clôturée le {dayText(campaign.clotureLe)}</>
                : dateRangeText(campaign.dateDebutPrevue, campaign.dateFinPrevue)]} />,
        side: <>
            <span className="rec-row-progress"><ProgressBar progress={campaign.progres} compact /></span>
            <Badge value={campaign.statut} label={campaignLabel(campaign.statut)} />
        </>
    };
}

/** Une ligne de la liste des campagnes : toute la ligne ouvre la fenêtre. `now` est l'instant de la lecture. */
export function CampaignRow({ campaign, now, onOpen }: {
    campaign: RecolementSummary; now: number; onOpen: () => void
}) {
    return <ListRow view={describe(campaign, now)} onOpen={onOpen} />;
}

/** La barre de la liste des campagnes : la recherche et la planification d'une campagne. */
export function CampaignBar({ q, onQuery, onCreate }: { q: string; onQuery: (q: string) => void; onCreate?: () => void }) {
    return <FilterBar search={{ name: 'Rechercher une campagne', placeholder: 'Numéro, libellé ou objet', value: q, onChange: onQuery }}
        filters={[]} chips={[]} onSet={() => undefined} onClear={() => undefined}
        create={onCreate && { text: 'Nouvelle campagne', onClick: onCreate }} />;
}
