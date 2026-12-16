import React from 'react';
import { useSession } from '../auth/session';
import { plainWords } from '../core/contentSearch';
import { fileIsReadable } from '../core/file-content';
import type { ContentPassage } from '../core/types';
import { Busy, ErrorNotice, Modal, Notice, useResource } from './components';
import { FileContentDialog } from './FileContentDialog';
import { findContentFile } from './findContentFile';
import { navigate } from './navigation';

/**
 * Ouvre le fichier où l'expression a été trouvée, à la page trouvée, avec les mots surlignés quand la lecture du scan a gardé
 * leur position. Sans numéro de page (texte que le système ne découpe pas), le fichier s'ouvre à sa première page.
 */
export function ContentPassageOpen({ documentId, title, passage, query, onClose }: {
    documentId: string; title: string; passage: ContentPassage; query: string; onClose: () => void;
}) {
    const { records, epoch } = useSession();
    const q = useResource(signal => findContentFile(records!, documentId, passage.fichierId, signal),
        'content-file:' + JSON.stringify([documentId, passage.fichierId, epoch]));
    if (!q.loading && !q.error && q.data && fileIsReadable(q.data)) {
        const focus = passage.page === null ? undefined : {
            resultId: passage.resultatId, page: passage.page, query: plainWords(query), ...(passage.verifie ? {} : { unverified: true })
        };
        return <FileContentDialog file={q.data} preview ocrFocus={focus} documentTitle={title} onClose={onClose}/>;
    }
    const openRecord = () => { onClose(); navigate('/app/documents/' + documentId); };
    return <Modal title="Page trouvée dans le document" subtitle={title} onClose={onClose}>
        <div className="panel-padding">
            {q.loading ? <Busy label="Ouverture du fichier…"/>
                : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/>
                : q.data ? <Notice>
                    Ce fichier n’est pas encore validé : il ne peut être ouvert qu’après sa validation.
                    Ouvrez la notice du document pour voir son état.</Notice>
                : <Notice>
                    Ce fichier ne peut pas être affiché : il a peut-être été remplacé par une version plus récente,
                    ou vous n’avez pas le droit de le lire. Ouvrez la notice du document pour voir ses fichiers.</Notice>}
        </div>
        <footer className="modal-footer">
            <button className="btn secondary" onClick={onClose}>Fermer</button>
            <button className="btn primary" onClick={openRecord}>Ouvrir la notice</button>
        </footer>
    </Modal>;
}
