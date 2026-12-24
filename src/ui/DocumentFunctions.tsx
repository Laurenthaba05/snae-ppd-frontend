import React from 'react';
import { ArchivesApi } from '../api/archives';
import { useSession } from '../auth/session';
import { VIA_TEXT, type DocumentFunction } from '../core/archivalFunctions';
import { can } from '../core/policy';
import type { RecordDocument } from '../core/types';
import { useResource } from './components';
import { navigate } from './navigation';

/**
 * La mission dont relève le document, d'après les fonds, dossiers ou pièces qui le décrivent. La ligne n'apparaît que si une fonction
 * le couvre : c'est une information de contexte, qui ne doit ni alerter ni encombrer quand personne n'a décrit ce fonds.
 */
export function DocumentFunctionRow({ document: d }: { document: RecordDocument }) {
    const { me, records, demo, epoch } = useSession();
    const allowed = !demo && !!me && can(me, 'ARCHIVAL_DESCRIPTION_READ', { institutionId: d.institutionId });
    const q = useResource<DocumentFunction[]>(
        signal => allowed ? new ArchivesApi(records!.transport).documentFunctions(d.id, signal) : Promise.resolve([]),
        `document-functions:${d.id}:${d.versionLock}:${allowed}:${epoch}`);
    if (!q.data?.length) return null;
    return <div>
        <dt>{q.data.length > 1 ? 'Fonctions' : 'Fonction'}</dt>
        <dd><ul className="document-functions">{q.data.map(f => <li key={f.id}>
            <span>{[...f.path, f.name].join(' › ')}</span>
            <small>{VIA_TEXT[f.viaLevel](f.viaTitle)}</small>
            <button type="button" className="text-link"
                onClick={() => navigate(`/app/recherche?fonction=${f.id}&institution=${d.institutionId}`)}>Voir les documents</button>
        </li>)}</ul></dd>
    </div>;
}
