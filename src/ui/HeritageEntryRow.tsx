import React from 'react';
import { Badge } from './components';
import { FilterBar } from './FilterBar';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { useLocale } from './i18n';
import { DECISION_LABELS, ENTRY_MODE_LABELS, entrySteps, entryLabel } from '../core/heritageEntries';
import { isoDay, waitingDays } from '../core/heritageEntryList';
import { label } from '../core/heritageAssets';
import type { EntrySummary } from '../core/types';
import './HeritageEntryList.css';

/** Où en est l'entrée : quatre segments, les étapes franchies pleines ; l'étape courante est dite aux lecteurs d'écran. */
function Progress({ status }: { status: EntrySummary['statut'] }) {
    const { tr } = useLocale();
    const steps = entrySteps(status);
    const current = steps.find(step => step.state === 'current') ?? steps[steps.length - 1]!;
    return <span className="entry-mini" role="img" aria-label={tr('Parcours de l’entrée') + ' : ' + tr(current.label)}>
        {steps.map(step => <i key={step.key} className={step.state} />)}
    </span>;
}

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

/** Ce que la ligne d'une entrée montre d'abord : qui remet les biens, puis le numéro, le type, la date et le nombre de biens. */
function describe(entry: EntrySummary, now: number): RowView {
    const waiting = waitingDays(entry, now);
    const count = entry.nombreBiens;
    return {
        mark: <Icon name="inbox" size={19} />, round: false, title: entry.deposant ?? 'Déposant non renseigné',
        warnings: waiting !== null ? [`Sans décision depuis ${waiting} jours`] : [],
        subline: <Dotted parts={[entry.numero, label(ENTRY_MODE_LABELS, entry.modeReception), <>reçue le {isoDay(entry.dateReception)}</>,
            count > 0 ? <>{count} {count > 1 ? 'biens' : 'bien'}</> : 'Aucun bien enregistré']} />,
        side: <>
            {entry.decisionType && <span className="tag">{DECISION_LABELS[entry.decisionType]}</span>}
            <Progress status={entry.statut} />
            <Badge value={entry.statut} label={entryLabel(entry.statut)} />
        </>
    };
}

/** Une ligne de la liste des entrées : toute la ligne ouvre la fiche. `now` est l'instant de la lecture (pour l'attente). */
export function EntryRow({ entry, now, onOpen }: { entry: EntrySummary; now: number; onOpen: () => void }) {
    return <ListRow view={describe(entry, now)} onOpen={onOpen} />;
}

/** La barre de la liste des entrées : la recherche, le type de réception et la création d'une réception. */
export function EntryBar({ q, mode, onQuery, onMode, onCreate }: {
    q: string; mode: string; onQuery: (q: string) => void; onMode: (mode: string) => void; onCreate?: () => void;
}) {
    return <FilterBar search={{ name: 'Rechercher une entrée', placeholder: 'Numéro, déposant, motif', value: q, onChange: onQuery }}
        filters={[{ key: 'mode', name: 'Type de réception', all: 'Tous les types', value: mode,
            options: Object.entries(ENTRY_MODE_LABELS) }]}
        chips={[]} onSet={(_key, value) => onMode(value)} onClear={() => onMode('')}
        create={onCreate && { text: 'Nouvelle réception', onClick: onCreate }} />;
}
