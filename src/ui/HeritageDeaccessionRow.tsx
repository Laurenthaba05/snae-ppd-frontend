import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { NextStep } from './ListNextStep';
import { natureLabel, statusLabel } from '../core/deaccessions';
import type { ExitSummary } from '../core/deaccessions';
import { nextStep, rowTone } from '../core/deaccessionList';
import { dayText } from '../core/placement';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'un dossier de sortie montre d'abord : le bien, la nature, le motif, et ce que le dossier attend. */
function describe(row: ExitSummary): RowView {
    const next = nextStep(row.statut);
    return {
        mark: <Icon name="logout" size={19} />, round: false, title: row.bienIntitule, tone: rowTone(row.statut), warnings: [],
        subline: <Dotted parts={[row.numero, row.bienIdentifiant, natureLabel(row.nature)]} />,
        detail: <>
            <dl className="catalog-detail">
                <dt>Motif</dt><dd>{row.motifLabel}</dd>
                {row.destinataire && <><dt>Destinataire</dt><dd>{row.destinataire}</dd></>}
                <dt>Proposé</dt><dd>{dayText(row.proposeLe)}</dd>
            </dl>
            {next && <NextStep text={next} />}
        </>,
        side: <Badge value={'L_' + row.statut} label={statusLabel(row.statut)} />
    };
}

/** Une ligne de la liste des dossiers de sortie : toute la ligne ouvre le dossier. */
export function ExitRowItem({ row, onOpen }: { row: ExitSummary; onOpen: () => void }) {
    return <ListRow view={describe(row)} onOpen={onOpen} />;
}
