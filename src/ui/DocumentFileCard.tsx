import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { mainFile } from '../core/documentNextStep';
import { fileIsReadable } from '../core/file-content';
import { formatBytes } from '../core/format';
import type { DocumentFile, RecordDocument } from '../core/types';
import { Busy, ErrorNotice, useResource } from './components';
import { FileContentBody, FileContentDialog } from './FileContentDialog';
import { Icon } from './icons';

/**
 * Le document lui-même, en tête de sa fiche. Il ne s'affiche que sur demande : chaque lecture d'un fichier est inscrite au
 * journal d'audit, une fiche seulement ouverte ne doit pas compter comme une consultation.
 */
export function DocumentFileCard({ document: d, onShowFiles }: { document: RecordDocument; onShowFiles: () => void }) {
    const { records, epoch } = useSession();
    const q = useResource<DocumentFile | null>(async signal => {
        const versionId = (await records!.lifecycle(d.id, signal)).version?.id;
        return versionId ? mainFile(await records!.files(versionId, signal), fileIsReadable) : null;
    }, `document-file:${d.id}:${epoch}`);
    const [shown, setShown] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const file = q.data;
    return <section className={'panel document-file' + (shown ? ' viewing' : '')} aria-label="Le document">
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : !file ? <div className="document-file-empty">
                <span className="document-file-icon"><Icon name="document" size={28} /></span>
                <p>Aucun fichier validé à consulter pour l’instant.</p>
                <button type="button" className="btn small secondary" onClick={onShowFiles}>Voir les fichiers et versions</button>
            </div>
            : <>
                <div className="document-file-head">
                    <span className="document-file-icon"><Icon name="document" size={28} /></span>
                    <div className="document-file-name">
                        <strong translate="no">{file.originalFilename}</strong>
                        <small>{formatBytes(file.size)}</small>
                    </div>
                    <div className="table-actions">
                        {shown && <button type="button" className="btn small secondary" onClick={() => setShown(false)}>
                            Fermer l’aperçu</button>}
                        <button type="button" className="btn small secondary" onClick={() => setDownloading(true)}>
                            <Icon name="download" size={15} />Télécharger</button>
                    </div>
                </div>
                {shown
                    ? <div className="file-content document-file-view"><FileContentBody file={file} preview /></div>
                    : <div className="document-file-closed">
                        <button type="button" className="btn primary" onClick={() => setShown(true)}>
                            <Icon name="eye" size={16} />Voir le document ici</button>
                        <p>Chaque consultation du fichier est inscrite au journal.</p>
                    </div>}
                {downloading && <FileContentDialog file={file} preview={false} documentTitle={d.title}
                    onClose={() => setDownloading(false)} />}
            </>}
    </section>;
}
