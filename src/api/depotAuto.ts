import type { Transport, RequestOptions } from '../core/http.js';
import { query } from '../core/http.js';
import { uuid } from '../core/validation.js';
import type {
    DepotPassReport, DepotReceived, DepotReceivedPage, DepotSource, DepotSourceBody, DepotSourceCheck, ReceivedState,
} from '../core/depotAuto.js';

/**
 * Le dépôt automatique, côté personnel : les sources (dossiers surveillés où un scanner ou un photocopieur dépose ses fichiers)
 * et les fichiers reçus, qu'une personne archive ou écarte. La lecture des dossiers est faite par le serveur ;
 * l'interface déclare, essaie et trie.
 */
export class DepotAutoApi {
    constructor(readonly transport: Transport) { }

    sources(institutionId: string, signal?: AbortSignal): Promise<DepotSource[]> {
        return this.transport.request('/depot-auto/sources' + query({ institutionId: uuid(institutionId) }), { signal });
    }
    createSource(body: DepotSourceBody, key: string): Promise<DepotSource> {
        return this.transport.request('/depot-auto/sources', { method: 'POST', body, idempotencyKey: key } satisfies RequestOptions);
    }
    updateSource(id: string, body: DepotSourceBody, key: string): Promise<DepotSource> {
        const options = { method: 'PUT', body, idempotencyKey: key } satisfies RequestOptions;
        return this.transport.request('/depot-auto/sources/' + uuid(id), options);
    }
    pause(id: string, version: number, motif: string, key: string): Promise<DepotSource> {
        const options = { method: 'POST', body: { version, motif }, idempotencyKey: key } satisfies RequestOptions;
        return this.transport.request('/depot-auto/sources/' + uuid(id) + '/pause', options);
    }
    resume(id: string, version: number, key: string): Promise<DepotSource> {
        const options = { method: 'POST', body: { version }, idempotencyKey: key } satisfies RequestOptions;
        return this.transport.request('/depot-auto/sources/' + uuid(id) + '/resume', options);
    }
    /** Où déposer, et ce qui attend dans le dossier, sans rien lire ni déplacer. */
    check(id: string, signal?: AbortSignal): Promise<DepotSourceCheck> {
        return this.transport.request('/depot-auto/sources/' + uuid(id) + '/check', { signal });
    }
    /** Une lecture immédiate du dossier, sans attendre la prochaine. */
    readNow(id: string, key: string): Promise<DepotPassReport> {
        return this.transport.request('/depot-auto/sources/' + uuid(id) + '/read-now', { method: 'POST', idempotencyKey: key });
    }

    /** Les fichiers reçus d'une institution, du plus récent au plus ancien (par défaut : ceux à trier). */
    received(
        institutionId: string, filters: { etat?: ReceivedState; sourceId?: string }, offset: number, limit: number, signal?: AbortSignal,
    ): Promise<DepotReceivedPage> {
        const params = {
            institutionId: uuid(institutionId), etat: filters.etat, offset, limit,
            sourceId: filters.sourceId ? uuid(filters.sourceId) : undefined,
        };
        return this.transport.request('/depot-auto/recus' + query(params), { signal });
    }
    /** Le contenu du fichier reçu, tel qu'il a été déposé. */
    content(id: string, signal?: AbortSignal): Promise<Blob> {
        return this.transport.request('/depot-auto/recus/' + uuid(id) + '/content', { signal, responseType: 'blob' });
    }
    discard(id: string, version: number, motif: string, key: string): Promise<DepotReceived> {
        const options = { method: 'POST', body: { version, motif }, idempotencyKey: key } satisfies RequestOptions;
        return this.transport.request('/depot-auto/recus/' + uuid(id) + '/discard', options);
    }
    /** Rattache le fichier reçu au document qui vient d'être créé à partir de lui. */
    archive(id: string, version: number, documentId: string, key: string): Promise<DepotReceived> {
        const options = { method: 'POST', body: { version, documentId: uuid(documentId) }, idempotencyKey: key } satisfies RequestOptions;
        return this.transport.request('/depot-auto/recus/' + uuid(id) + '/archive', options);
    }
}
