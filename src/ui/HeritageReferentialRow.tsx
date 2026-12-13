import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { Dotted } from './ListDotted';
import { coordinates, eventPeriod } from '../core/referentialList';
import type { HeritageReference, HistoricalEvent, Place, Subject } from '../core/types';
import './HeritageReferentialRow.css';

const note = (text: string | null) => text ? <p className="ref-note">{text}</p> : undefined;

/** Les dates d'un événement, chaque morceau dans son propre texte pour se traduire seul. */
function Period({ event }: { event: HistoricalEvent }) {
    const period = eventPeriod(event.dateDebut, event.dateFin);
    if (period.kind === 'RANGE') return <>Du {period.from} au {period.to}</>;
    if (period.kind === 'DAY') return <>{period.from}</>;
    if (period.kind === 'UNTIL') return <>Jusqu’au {period.to}</>;
    return null;
}

function placeView(place: Place): RowView {
    return {
        mark: <Icon name="pin" size={19} />, round: false, title: place.nom, warnings: [], side: null,
        subline: <Dotted parts={[place.typeLieu, coordinates(place.latitude, place.longitude)]} />,
        detail: note(place.description)
    };
}

function eventView(event: HistoricalEvent): RowView {
    return {
        mark: <Icon name="calendar" size={19} />, round: false, title: event.titre, warnings: [], side: null,
        subline: <Period event={event} />,
        detail: note(event.description)
    };
}

function subjectView(subject: Subject): RowView {
    const vocabulary = subject.vocabulaire ? <>Vocabulaire : {subject.vocabulaire}</> : null;
    return {
        mark: <Icon name="tag" size={19} />, round: false, title: subject.terme, warnings: [], side: null,
        subline: <Dotted parts={[vocabulary, subject.identifiant]} />,
        detail: note(subject.definition)
    };
}

function valueView(value: HeritageReference): RowView {
    return {
        mark: <Icon name="docList" size={19} />, round: false, title: value.libelle, warnings: [],
        subline: <Dotted parts={[<span className="ref-code">{value.code}</span>, <>Ordre {value.ordre}</>]} />,
        detail: note(value.description),
        side: <Badge value={value.actif ? 'ACTIF' : 'INACTIF'} label={value.actif ? 'Active' : 'Retirée'} />
    };
}

/** Une ligne de lieu : toute la ligne ouvre sa fiche complète. */
export const PlaceRowItem = ({ row, onOpen }: { row: Place; onOpen: () => void }) =>
    <ListRow view={placeView(row)} onOpen={onOpen} />;
/** Une ligne d'événement historique. */
export const EventRowItem = ({ row, onOpen }: { row: HistoricalEvent; onOpen: () => void }) =>
    <ListRow view={eventView(row)} onOpen={onOpen} />;
/** Une ligne de sujet. */
export const SubjectRowItem = ({ row, onOpen }: { row: Subject; onOpen: () => void }) =>
    <ListRow view={subjectView(row)} onOpen={onOpen} />;
/** Une ligne d'une liste de valeurs : toute la ligne ouvre la fenêtre de la valeur. */
export const ValueRowItem = ({ row, onOpen }: { row: HeritageReference; onOpen: () => void }) =>
    <ListRow view={valueView(row)} onOpen={onOpen} />;
