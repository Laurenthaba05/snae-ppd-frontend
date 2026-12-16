import type { RecordsApi } from '../api/records';
import { fileIsReadable } from '../core/file-content';
import type { DocumentFile } from '../core/types';

/**
 * Le fichier où une expression a été trouvée : le texte cherché est celui de la dernière version, donc son fichier s'y trouve.
 * `null` quand le fichier n'est plus là ou ne peut pas être lu.
 */
export async function findContentFile(records: Pick<RecordsApi, 'versions' | 'files'>, documentId: string, fileId: string,
    signal: AbortSignal): Promise<DocumentFile | null> {
    const versions = await records.versions(documentId, signal);
    signal.throwIfAborted();
    const latest = [...versions].sort((a, b) => b.number - a.number)[0];
    if (!latest) return null;
    const file = (await records.files(latest.id, signal)).find(f => f.id === fileId);
    return file && fileIsReadable(file) ? file : null;
}
