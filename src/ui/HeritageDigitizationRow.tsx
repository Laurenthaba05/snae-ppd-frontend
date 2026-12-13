import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { FilterBar } from './FilterBar';
import { Icon } from './icons';
import { elementStageLabel, stageLabel } from '../core/digitizationOrders';
import { orderSettings, rowAlerts, rowTone } from '../core/digitizationList';
import type { OrderListFilters } from '../core/digitizationList';
import { dayText } from '../core/placement';
import type { DigitizationOrderRow } from '../core/types';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'une commande montre d'abord : le retard, le bien, où en est l'original à l'atelier, l'étape. */
function describe(row: DigitizationOrderRow): RowView {
    return {
        mark: <Icon name="scanner" size={19} />, round: false, title: row.bienIntitule, tone: rowTone(row), warnings: [],
        alerts: rowAlerts(row),
        subline: <Dotted parts={[row.numero, row.bienIdentifiant, <>Original {row.cote}</>]} />,
        detail: <dl className="catalog-detail">
            <dt>Retour prévu</dt><dd>{dayText(row.retourPrevu)}</dd>
            {row.elementStatut && <><dt>Suivi du traitement</dt><dd>{elementStageLabel(row.elementStatut)}</dd></>}
            <dt>Commande</dt><dd>{dayText(row.commandeLe)}{row.commandePar && <>, par {row.commandePar}</>}</dd>
        </dl>,
        side: <Badge value={'D_' + row.etape} label={stageLabel(row.etape)} />
    };
}

/** Une ligne de la liste des commandes de numérisation : toute la ligne ouvre la fenêtre de la commande. */
export function OrderRowItem({ row, onOpen }: { row: DigitizationOrderRow; onOpen: () => void }) {
    return <ListRow view={describe(row)} onOpen={onOpen} />;
}

/** La barre de la liste : la recherche et le menu « Toutes les commandes / Mes commandes ». */
export function OrderBar({ filters, onQuery, onMine }: {
    filters: OrderListFilters; onQuery: (q: string) => void; onMine: (mine: string) => void
}) {
    return <FilterBar search={{ name: 'Rechercher une commande de numérisation', placeholder: 'Numéro, cote ou bien', value: filters.q,
        onChange: onQuery }}
        filters={orderSettings(filters)} chips={[]} onSet={(_key, value) => onMine(value)} onClear={() => onMine('')} />;
}
