import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { FilterBar } from './FilterBar';
import { Icon } from './icons';
import { purposeLabel, statusLabel } from '../core/movements';
import { movementChips, movementSettings, nextStep, rowAlerts, rowTone } from '../core/movementList';
import type { MovementListFilters, MovementSetting } from '../core/movementList';
import { dayText } from '../core/placement';
import type { MovementRow } from '../core/types';
import './HeritageMovementRow.css';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'une demande montre d'abord : le retard, le bien, où va l'original, ce que la demande attend ensuite. */
function describe(row: MovementRow): RowView {
    const next = nextStep(row.statut);
    return {
        mark: <Icon name="send" size={19} />, round: false, title: row.bienIntitule, tone: rowTone(row), warnings: [],
        alerts: rowAlerts(row),
        subline: <Dotted parts={[row.numero, <>Original {row.cote}</>, purposeLabel(row.objet)]} />,
        detail: <>
            <dl className="catalog-detail">
                <dt>Destination</dt><dd>{row.destination}{row.destinataire && <>, pour {row.destinataire}</>}</dd>
                <dt>Retour prévu</dt><dd>{dayText(row.retourPrevu)}</dd>
                <dt>Demande</dt><dd>{dayText(row.demandeLe)}{row.demandePar && <>, par {row.demandePar}</>}</dd>
            </dl>
            {next && <p className="mov-next"><Icon name="arrow" size={14} />{next}</p>}
        </>,
        side: <Badge value={'R_' + row.statut} label={statusLabel(row.statut)} />
    };
}

/** Une ligne de la liste des demandes de sortie : toute la ligne ouvre la fenêtre de la demande. */
export function MovementRowItem({ row, onOpen }: { row: MovementRow; onOpen: () => void }) {
    return <ListRow view={describe(row)} onOpen={onOpen} />;
}

/** La barre de la liste : la recherche, puis l'objet, le retard et le demandeur repliés sous « Filtres ». */
export function MovementBar({ filters, onQuery, onSet, onClear }: {
    filters: MovementListFilters; onQuery: (q: string) => void; onSet: (key: MovementSetting, value: string) => void; onClear: () => void;
}) {
    return <FilterBar search={{ name: 'Rechercher une demande de mouvement', placeholder: 'Numéro, cote, bien ou destinataire',
        value: filters.q, onChange: onQuery }}
        filters={movementSettings(filters)} chips={movementChips(filters)} onSet={(key, value) => onSet(key as MovementSetting, value)}
        onClear={onClear} />;
}
