import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { HANDLING_LABELS, URGENCY_LABELS, stateLabel, statusLabel } from '../core/conservation';
import { rowAlerts, rowTone, worthSaying } from '../core/conservationList';
import { dayText } from '../core/placement';
import type { ConservationQueueRow } from '../core/types';
import './HeritageConservationRow.css';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'un original montre d'abord : le bien, ce qui demande de l'attention, puis le dernier constat et le traitement. */
function describe(row: ConservationQueueRow): RowView {
    const say = worthSaying(row);
    return {
        mark: <Icon name="wrench" size={19} />, round: false, title: row.bienIntitule, tone: rowTone(row.attention), warnings: [],
        alerts: rowAlerts(row.attention),
        subline: <Dotted parts={[row.bienIdentifiant, <>Original {row.cote}</>]} />,
        detail: <dl className="catalog-detail">
            <dt>Dernier constat</dt><dd>{row.constateLe ? dayText(row.constateLe) : 'Jamais'}</dd>
            {say.handling && <><dt>Manipulation</dt><dd>{HANDLING_LABELS[row.manipulation!]}</dd></>}
            {row.traitementNumero && <><dt>Traitement</dt><dd>{row.traitementNumero} · {statusLabel(row.traitementStatut)}</dd></>}
        </dl>,
        side: <>
            {say.urgency && <span className="cons-urgency">{URGENCY_LABELS[row.urgence!]}</span>}
            {row.etat ? <Badge value={row.etat} label={stateLabel(row.etat)} /> : <span className="tag">{stateLabel(null)}</span>}
        </>
    };
}

/** Une ligne de la liste des originaux à suivre : toute la ligne ouvre la fiche de conservation du bien. */
export function ConservationRow({ row, onOpen }: { row: ConservationQueueRow; onOpen: () => void }) {
    return <ListRow view={describe(row)} onOpen={onOpen} />;
}
