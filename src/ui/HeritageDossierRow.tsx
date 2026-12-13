import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { FilterBar } from './FilterBar';
import { Icon } from './icons';
import { natureLabel, periodText, stageLabel } from '../core/dossiers';
import { dossierChips, dossierSettings, rowAlerts, rowIcon, rowTone } from '../core/dossierList';
import type { DossierListFilters, DossierSetting } from '../core/dossierList';
import { dayText } from '../core/placement';
import type { DossierRow } from '../core/types';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'un dossier montre d'abord : le retard, l'intitulé, où partent les originaux, la période, le retour prévu. */
function describe(row: DossierRow): RowView {
    return {
        mark: <Icon name={rowIcon(row.nature)} size={19} />, round: false, title: row.intitule, tone: rowTone(row), warnings: [],
        alerts: rowAlerts(row),
        subline: <Dotted parts={[row.numero, natureLabel(row.nature), row.lieuNom, row.emprunteurNom]} />,
        detail: <dl className="catalog-detail">
            <dt>Période</dt><dd>{periodText(row)}</dd>
            <dt>Retour prévu</dt><dd>{dayText(row.retourPrevu)}</dd>
            <dt>Originaux</dt><dd>{row.originaux} {row.originaux > 1 ? 'originaux' : 'original'}</dd>
            <dt>Monté</dt><dd>{dayText(row.creeLe)}{row.creePar && <>, par {row.creePar}</>}</dd>
        </dl>,
        side: <Badge value={'L_' + row.etape} label={stageLabel(row.etape)} />
    };
}

/** Une ligne de la liste des prêts et expositions : toute la ligne ouvre la fenêtre du dossier. */
export function DossierRowItem({ row, onOpen }: { row: DossierRow; onOpen: () => void }) {
    return <ListRow view={describe(row)} onOpen={onOpen} />;
}

/** La barre de la liste : la recherche, puis la nature et « Mes dossiers » repliés sous « Filtres ». */
export function DossierBar({ filters, onQuery, onSet, onClear }: {
    filters: DossierListFilters; onQuery: (q: string) => void; onSet: (key: DossierSetting, value: string) => void; onClear: () => void;
}) {
    return <FilterBar search={{ name: 'Rechercher un dossier', placeholder: 'Numéro, intitulé, lieu, cote ou bien', value: filters.q,
        onChange: onQuery }}
        filters={dossierSettings(filters)} chips={dossierChips(filters)} onSet={(key, value) => onSet(key as DossierSetting, value)}
        onClear={onClear} />;
}
