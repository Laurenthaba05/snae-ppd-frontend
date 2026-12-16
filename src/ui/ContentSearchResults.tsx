import React from 'react';
import {
    foundLabel, hiddenPlacesLabel, INEXACT_PLACE, isExactPlace, LINK_LABELS, lineLabel, moreLinesLabel, morePagesLabel, pageLabel,
    placePath, placeState, verifiedLabel
} from '../core/contentSearch';
import type { ContentHit, ContentLine, ContentPassage, PhysicalPlace } from '../core/types';
import { Icon } from './icons';
import { navigate } from './navigation';

const UNVERIFIED_HINT = 'Ce texte vient de la lecture automatique du scan ; aucune personne ne l’a validé.';
const UNPAGED_HINT = 'Le texte de ce fichier n’est pas découpé en pages : la page et la ligne ne peuvent pas être indiquées.';
const TONE_CLASS = { ok: 'rel-fiable', warning: 'rel-a-verifier', danger: 'rel-non-fiable' } as const;

/** Une ligne trouvée : son numéro, puis le texte avec les mots cherchés surlignés. */
function FoundLine({ line }: { line: ContentLine }) {
    const where = lineLabel(line);
    return <li>
        {where && <span className="content-line-no">{where}</span>}
        <span translate="no">{line.segments.map((segment, index) => segment.trouve
            ? <mark key={index}>{segment.texte}</mark> : <React.Fragment key={index}>{segment.texte}</React.Fragment>)}</span>
    </li>;
}

function Passage({ passage, onOpen }: { passage: ContentPassage; onOpen?: (passage: ContentPassage) => void }) {
    return <section className="content-passage" aria-label={pageLabel(passage)}>
        <header>
            <strong>{pageLabel(passage)}</strong>
            {!passage.verifie && <span className="rel-pill rel-a-verifier" title={UNVERIFIED_HINT}>Texte non vérifié</span>}
            {onOpen && <button type="button" className="btn small secondary" onClick={() => onOpen(passage)}>
                {passage.page === null ? 'Ouvrir le fichier' : 'Voir la page'}</button>}
        </header>
        {passage.page === null && <small className="muted">{UNPAGED_HINT}</small>}
        <ol>{passage.lignes.map((line, index) => <FoundLine key={index} line={line}/>)}</ol>
        {passage.lignesEnPlus > 0 && <small className="muted">{moreLinesLabel(passage.lignesEnPlus)}</small>}
    </section>;
}

function Place({ place }: { place: PhysicalPlace }) {
    const state = placeState(place);
    const verified = verifiedLabel(place);
    return <li className="content-place">
        <div>
            <strong translate="no">{placePath(place.habituel)}</strong>
            <span className={'rel-pill ' + TONE_CLASS[state.tone]}>{state.label}</span>
        </div>
        {state.now && <small>{state.now}</small>}
        {state.due && <small>{state.due}</small>}
        {state.note && <small>{state.note}</small>}
        {place.intitule && <small className="muted" translate="no">{place.intitule}</small>}
        <small className="muted">Cote <span translate="no">{place.cote}</span></small>
        <small className="muted">{LINK_LABELS[place.lien]}</small>
        {!isExactPlace(place) && <small className="muted">{INEXACT_PLACE}</small>}
        {verified && <small className="muted">{verified}</small>}
        <button type="button" className="btn small secondary"
            onClick={() => navigate('/app/archives-physiques?archive=' + encodeURIComponent(place.archiveId))}>
            Voir l’archive physique</button>
    </li>;
}

/** Où est le papier : un rangement par archive que la personne peut lire, et le nombre de celles qu'elle ne peut pas lire. */
function Places({ hit }: { hit: ContentHit }) {
    return <section className="content-places" aria-label="Où est le papier">
        <h4>Où est le papier</h4>
        {hit.emplacements.length > 0 && <ul>{hit.emplacements.map(place => <Place key={place.archiveId} place={place}/>)}</ul>}
        {hit.emplacementsMasques > 0 && <small className="muted content-note">{hiddenPlacesLabel(hit.emplacementsMasques)}</small>}
        {hit.emplacements.length === 0 && hit.emplacementsMasques === 0 && <small className="muted content-note">
            Aucune archive physique n’est reliée à ce document : son emplacement n’est pas connu du système.</small>}
    </section>;
}

/** Les documents où l'expression a été trouvée, chacun avec ses pages, ses lignes et l'emplacement du papier. */
export function ContentSearchResults({ hits, onOpen }: {
    hits: ContentHit[]; onOpen?: (hit: ContentHit, passage: ContentPassage) => void;
}) {
    return <ul className="content-hits">{hits.map(hit => <li key={hit.documentId} className="content-hit">
        <button type="button" className="record-name" onClick={() => navigate('/app/documents/' + hit.documentId)}>
            <span className="table-avatar documents"><Icon name="document" size={19}/></span>
            <span>
                <strong>{hit.titre ?? 'Sans titre'}</strong>
                {hit.reference && <small>Référence : {hit.reference}</small>}
                <small>{foundLabel(hit.pagesTrouvees)}</small>
            </span>
        </button>
        <div className="content-passages">{hit.passages.map((passage, index) =>
            <Passage key={`${passage.resultatId}:${passage.page ?? 'texte'}:${index}`}
                passage={passage} onOpen={onOpen ? p => onOpen(hit, p) : undefined}/>)}</div>
        {hit.pagesTrouvees > hit.passages.length && <small className="muted content-note">
            {morePagesLabel(hit.pagesTrouvees - hit.passages.length)}</small>}
        <Places hit={hit}/>
    </li>)}</ul>;
}
