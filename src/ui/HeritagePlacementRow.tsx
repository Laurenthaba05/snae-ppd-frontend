import React from 'react';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { dayText, placeText } from '../core/placement';
import { currentLine, rowAlerts, rowMark } from '../core/placementList';
import type { CurrentLine } from '../core/placementList';
import { display } from '../core/format';
import type { HeritagePlacementRow } from '../core/types';
import './HeritagePlacementRow.css';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Le constat : où l'archive est vraiment, ou ce que l'on ignore. Chaque morceau de phrase reste un texte à part. */
function Observed({ line }: { line: CurrentLine }) {
    switch (line.kind) {
        case 'elsewhere': return <><dt>Constatée à</dt><dd>{line.place}</dd></>;
        case 'out': return <><dt>Sortie</dt><dd>{line.destination ? <>Vers {line.destination}</> : 'Sortie de réserve'}
            {line.returnOn && <>, retour prévu le {line.returnOn}</>}</dd></>;
        case 'missing': return <><dt>Constat</dt><dd>Déclarée introuvable {line.age}</dd></>;
        case 'unchecked': return <><dt>Constat</dt><dd>{line.everChecked
            ? 'Présumée à sa place : non vérifiée depuis son dernier déplacement' : 'Jamais vérifiée'}</dd></>;
        default: return <><dt>Constat</dt><dd>Présence vérifiée {line.age}</dd></>;
    }
}

/** Ce que la ligne d'une archive montre d'abord : ce qui ne va pas, le bien rattaché, la place habituelle face à ce qui est constaté. */
function describe({ emplacement: place, bien }: HeritagePlacementRow, now: number): RowView {
    const mark = rowMark(place.ecarts);
    return {
        mark: <Icon name={mark.icon} size={19} />, round: false, title: place.cote, tone: mark.tone, warnings: [],
        alerts: rowAlerts(place.ecarts),
        subline: <Dotted parts={[bien ? <>Bien {bien.identifiant}</> : 'Aucun bien relié', bien?.intitule,
            place.support && display(place.support)]} />,
        detail: <dl className="catalog-detail">
            <dt>Rangée à</dt><dd>{placeText(place.habituel)}</dd>
            <Observed line={currentLine(place, now)} />
        </dl>,
        side: <span className="plc-when"><small>Dernier constat</small>{place.verifieLe ? dayText(place.verifieLe) : 'Jamais'}</span>
    };
}

/** Une ligne de la liste des écarts : toute la ligne ouvre la fenêtre de l'archive. `now` est l'instant de la lecture. */
export function PlacementRowItem({ row, now, onOpen }: { row: HeritagePlacementRow; now: number; onOpen: () => void }) {
    return <ListRow view={describe(row, now)} onOpen={onOpen} />;
}
