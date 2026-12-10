import React from 'react';
import { PublicDocumentsApi } from '../api/publicDocuments';
import { ApiError } from '../core/http';
import { publicConditions, type VisibilityDocument, type VisibilityFacts } from '../core/publicVisibility';
import { useResource } from './components';
import { Icon } from './icons';

const publicDocuments = new PublicDocumentsApi();

/** Le serveur répond pour le public lui-même : la fiche anonyme existe, ou elle n'existe pas. */
async function seenByPublic(documentId: string, signal: AbortSignal): Promise<boolean> {
    try {
        await publicDocuments.document(documentId, signal);
        return true;
    }
    catch (error) {
        if (error instanceof ApiError && error.status === 404) return false;
        throw error;
    }
}

export interface PublicVisibilityProps {
    documentId: string;
    document: VisibilityDocument;
    facts: VisibilityFacts;
    destroyed: boolean;
    /** Change quand un geste de l'onglet peut modifier la réponse : le serveur est alors réinterrogé. */
    revision: string;
    onPublish?: () => void;
}

/** La première question de l'onglet : le public voit-il ce document, et sinon que manque-t-il ? */
export function PublicVisibility({ documentId, document, facts, destroyed, revision, onPublish }: PublicVisibilityProps) {
    const answer = useResource<boolean>(signal => seenByPublic(documentId, signal), `public-visibility:${documentId}:${revision}`);
    const conditions = publicConditions(document, facts);
    const seen = answer.data === true;
    const missing = conditions.some(c => !c.met);
    const title = answer.loading ? 'Vérification de ce que voit le public…'
        : answer.error ? 'La visibilité publique n’a pas pu être vérifiée'
            : seen ? 'Le public voit ce document' : 'Le public ne voit pas ce document';
    const detail = destroyed ? 'Ce document est détruit.'
        : answer.loading || answer.error ? ''
            : seen ? 'Le portail montre les premiers 20 % des pages, sans téléchargement.'
                : missing ? 'Il reste à remplir les conditions marquées d’une croix.'
                    : 'Vérifiez que le fichier publié est validé, analysé sans menace et d’un format que le portail sait lire.';
    return <section className={'panel visibility' + (seen ? ' seen' : '')} aria-label="Visibilité publique">
        <div className="visibility-head">
            <div>
                <h3>{title}</h3>
                {detail && <p>{detail}</p>}
            </div>
            <div className="table-actions">
                {!!answer.error && <button type="button" className="btn secondary" onClick={answer.refresh}>Réessayer</button>}
                {onPublish && !destroyed && <button type="button" className="btn primary" onClick={onPublish}>Publier un fichier</button>}
            </div>
        </div>
        {!destroyed && <ul className="visibility-conditions" aria-label="Conditions de visibilité publique">
            {conditions.map(condition => <li key={condition.key} className={condition.met ? 'met' : 'unmet'}>
                <Icon name={condition.met ? 'check' : 'close'} size={15}/>
                <div>
                    <span>{condition.text}</span>
                    <span className="sr-only">{condition.met ? ' : condition remplie' : ' : condition non remplie'}</span>
                    {condition.hint && <small>{condition.hint}</small>}
                </div>
            </li>)}
        </ul>}
    </section>;
}
