import React from 'react';
import type { SearchHit } from '../core/types';
import { Icon } from './icons';
import { navigate } from './navigation';
import { SearchExcerpt } from './SearchExcerpt';

const HIT_LABELS: Record<SearchHit['type'], string> = {
    DOCUMENT: 'Document', DOSSIER: 'Dossier', ARCHIVE_PHYSIQUE: 'Archive physique'
};

const UNVERIFIED_HINT =
    'Seule la lecture automatique d’un scan répond à cette recherche ; aucune personne n’a validé ce texte.';

/** La description d'une archive physique porte aussi son emplacement : elle reste affichée. */
const repeatsExcerpt = (hit: SearchHit): boolean =>
    hit.type !== 'ARCHIVE_PHYSIQUE' && hit.extrait?.origine === 'DESCRIPTION';

function hitPath(hit: SearchHit): string {
    if (hit.type === 'ARCHIVE_PHYSIQUE') return '/app/archives-physiques?archive=' + encodeURIComponent(hit.id);
    return '/app/' + (hit.type === 'DOCUMENT' ? 'documents' : 'dossiers') + '/' + hit.id;
}

/** Les résultats d'une page. `onShowWord` : absent quand la personne ne peut pas ouvrir le fichier pour y montrer le mot. */
export function SearchResults({ hits, onShowWord }: { hits: SearchHit[]; onShowWord?: (hit: SearchHit) => void }) {
    return <div className="table-scroll"><table>
        <thead><tr><th>Résultat</th><th>Type</th><th>Pertinence</th></tr></thead>
        <tbody>{hits.map(hit => <tr key={hit.type + hit.id}>
            <td>
                <button className="record-name" onClick={() => navigate(hitPath(hit))}>
                    <span className={'table-avatar ' + (hit.type === 'DOCUMENT' ? 'documents' : 'dossiers')}>
                        <Icon name={hit.type === 'DOCUMENT' ? 'document' : 'archive'} size={19}/>
                    </span>
                    <span>
                        <strong>{hit.titre ?? 'Sans titre'}</strong>
                        {hit.reference && <small>Cote : {hit.reference}</small>}
                        {hit.description && !repeatsExcerpt(hit) && <small>{hit.description}</small>}
                        {hit.texteNonVerifie && <small>
                            <span className="rel-pill rel-a-verifier" title={UNVERIFIED_HINT}>
                                Texte non vérifié
                            </span>
                        </small>}
                    </span>
                </button>
                {hit.extrait && <SearchExcerpt excerpt={hit.extrait}/>}
                {hit.type === 'DOCUMENT' && onShowWord && <button className="btn small secondary search-ocr-link"
                    onClick={() => onShowWord(hit)}>Voir le mot dans le PDF</button>}
            </td>
            <td><span className="tag">{HIT_LABELS[hit.type]}</span></td>
            <td>{hit.score.toFixed(2)}</td>
        </tr>)}</tbody>
    </table></div>;
}
