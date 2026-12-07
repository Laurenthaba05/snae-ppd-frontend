import { isIngestion } from './ingestion.js';
export class ApiError extends Error {
    constructor(public readonly status: number, public readonly code: string, message: string, public readonly correlationId: string | null = null, public readonly fieldErrors: Record<string, string> = {}, public readonly uncertain = false) { super(message); this.name = 'ApiError'; }
}
export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT';
    body?: unknown;
    signal?: AbortSignal;
    idempotencyKey?: string;
    responseType?: 'json' | 'blob';
    /** Aucun délai global : le serveur prépare quelque chose de gros (paquet d'archive) et peut mettre des minutes à répondre. */
    patient?: boolean;
}
/** Les octets déjà partis, sur la taille du fichier. */
export type UploadProgress = (sent: number, total: number) => void;
export interface Transport {
    request<T>(path: string, options?: RequestOptions): Promise<T>;
    upload?<T>(path: string, file: File, fields: Record<string, string>, idempotencyKey: string, signal?: AbortSignal): Promise<T>;
    uploadStream?<T>(path: string, file: File, query: Record<string, string>, idempotencyKey: string, signal?: AbortSignal, onProgress?: UploadProgress): Promise<T>;
}
export class HttpTransport implements Transport {
    private controllers = new Set<AbortController>();
    constructor(private base: string, private token: () => Promise<string | null>, private unauthorized: () => void, private fetcher: typeof fetch = fetch.bind(globalThis), private timeoutMs = 20000,
        private createXhr: (() => XMLHttpRequest) | null = typeof XMLHttpRequest === 'undefined' ? null : () => new XMLHttpRequest()) {
        if (!base.startsWith('/api/') || base.includes('?') || base.includes('#') || base.includes('..') || base.endsWith('/'))
            throw new Error('API relative de même origine requise.');
    }
    abortAll(): void {
        for (const c of this.controllers)
            c.abort();
        this.controllers.clear();
    }
    private async perform<T>(path: string, init: RequestInit, correlationId: string, controller: AbortController, uncertainOnWrite: boolean, ingestionResponse = false, binary = false, send: typeof fetch = this.fetcher): Promise<T> {
        const response = await send(this.base + path, init);
        const id = response.headers.get('X-Correlation-Id') || correlationId;
        if (response.status === 401) {
            // Expiring the session aborts all requests, including this response body.
            // Preserve the authentication failure without attempting to consume that body.
            this.unauthorized();
            throw new ApiError(401, 'SESSION_EXPIRED', 'Votre session a expiré. Reconnectez-vous.', id);
        }
        if (response.ok && binary) {
            if (response.status !== 200)
                throw new ApiError(response.status, 'INVALID_CONTENT_RESPONSE', 'Le serveur n’a pas renvoyé le fichier complet.', id);
            return await response.blob() as T;
        }
        const raw = await response.text();
        let data: unknown = null;
        try {
            data = raw ? JSON.parse(raw) : null;
        }
        catch {
            if (response.ok)
                throw new ApiError(response.status, 'INVALID_RESPONSE', 'Réponse serveur illisible.', id, {}, uncertainOnWrite);
        }
        if (ingestionResponse && isIngestion(data) &&
            ((response.status === 422 && data.status === 'REJECTED') || (response.status === 503 && data.status === 'RETRYABLE')))
            return data as T;
        if (!response.ok) {
            const p = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
            const fields: Record<string, string> = {};
            if (p.fieldErrors && typeof p.fieldErrors === 'object')
                for (const [k, v] of Object.entries(p.fieldErrors))
                    if (typeof v === 'string')
                        fields[k] = v;
            const fallback = response.status === 403 ? 'Accès refusé.' : response.status === 404 ? 'Ressource indisponible ou non autorisée.' : response.status === 409 ? 'Les données ont changé ou cette opération est en conflit.' : response.status === 422 ? 'Ressource rejetée par les contrôles du serveur.' : 'Le serveur ne peut pas traiter cette requête.';
            // Une panne interne ne se raconte pas ; un service que le serveur sait indisponible (annuaire, recherche, stockage plein) dit pourquoi, avec son propre code.
            const explained = response.status !== 500 && typeof p.message === 'string' && typeof p.code === 'string' && p.code !== 'INTERNAL_ERROR' && !p.code.startsWith('HTTP_');
            const message = response.status >= 500 && !explained ? 'Le service est momentanément indisponible.' : (typeof p.message === 'string' ? p.message : fallback);
            throw new ApiError(response.status, typeof p.code === 'string' ? p.code : 'HTTP_ERROR', message, typeof p.correlationId === 'string' ? p.correlationId : id, fields, uncertainOnWrite && response.status >= 500 && response.status !== 507);
        }
        return data as T;
    }
    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
        if (!path.startsWith('/') || path.startsWith('//') || path.includes('..') || /[\\\r\n]/.test(path))
            throw new Error('Chemin API interdit.');
        const method = options.method ?? 'GET';
        if (options.responseType === 'blob' && method !== 'GET')
            throw new Error('La lecture de fichiers nécessite une requête GET.');
        if (method !== 'GET' && !/^[A-Za-z0-9._:-]{1,128}$/.test(options.idempotencyKey ?? ''))
            throw new Error('Idempotency-Key obligatoire.');
        const controller = new AbortController();
        this.controllers.add(controller);
        const relay = () => controller.abort();
        options.signal?.addEventListener('abort', relay, { once: true });
        if (options.signal?.aborted)
            controller.abort();
        const timer = options.patient ? undefined : setTimeout(() => controller.abort(), options.responseType === 'blob' ? Math.max(this.timeoutMs, 120000) : this.timeoutMs);
        const correlationId = crypto.randomUUID();
        try {
            const token = await this.token();
            if (!token) {
                this.unauthorized();
                throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Votre session a expiré. Reconnectez-vous.');
            }
            if (controller.signal.aborted)
                throw new DOMException('Aborted', 'AbortError');
            return await this.perform<T>(path, { method, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
                headers: { Accept: options.responseType === 'blob' ? '*/*' : 'application/json', Authorization: `Bearer ${token}`, 'X-Correlation-Id': correlationId, ...(method !== 'GET' ? { 'Content-Type': 'application/json', 'Idempotency-Key': options.idempotencyKey! } : {}) },
                ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) }, correlationId, controller, method !== 'GET', false, options.responseType === 'blob');
        }
        catch (error) {
            if (error instanceof ApiError)
                throw error;
            if (options.signal?.aborted)
                throw new DOMException('Aborted', 'AbortError');
            throw new ApiError(0, 'NETWORK_UNCERTAIN', method === 'GET' ? 'Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.' : 'Le serveur n’a pas confirmé l’opération. Vérifiez qu’elle n’est pas déjà enregistrée avant de la recommencer.', correlationId, {}, method !== 'GET');
        }
        finally {
            clearTimeout(timer);
            this.controllers.delete(controller);
            options.signal?.removeEventListener('abort', relay);
        }
    }
    async upload<T>(path: string, file: File, fields: Record<string, string>, idempotencyKey: string, signal?: AbortSignal): Promise<T> {
        if (!path.startsWith('/') || path.startsWith('//') || path.includes('..') || /[\\\r\n]/.test(path))
            throw new Error('Chemin API interdit.');
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey))
            throw new Error('Idempotency-Key obligatoire.');
        const controller = new AbortController();
        this.controllers.add(controller);
        const relay = () => controller.abort();
        signal?.addEventListener('abort', relay, { once: true });
        if (signal?.aborted)
            controller.abort();
        const timer = setTimeout(() => controller.abort(), Math.max(this.timeoutMs, 120000));
        const correlationId = crypto.randomUUID();
        try {
            const token = await this.token();
            if (!token) {
                this.unauthorized();
                throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Votre session a expiré. Reconnectez-vous.');
            }
            if (controller.signal.aborted)
                throw new DOMException('Aborted', 'AbortError');
            const body = new FormData();
            body.append('file', file);
            for (const [k, v] of Object.entries(fields))
                body.append(k, v);
            return await this.perform<T>(path, { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
                headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Correlation-Id': correlationId, 'Idempotency-Key': idempotencyKey }, body }, correlationId, controller, true, true);
        }
        catch (error) {
            if (error instanceof ApiError)
                throw error;
            if (signal?.aborted)
                throw new DOMException('Aborted', 'AbortError');
            throw new ApiError(0, 'NETWORK_UNCERTAIN', 'Le téléversement n’est pas confirmé. Vérifiez l’état avant de recommencer.', correlationId, {}, true);
        }
        finally {
            clearTimeout(timer);
            this.controllers.delete(controller);
            signal?.removeEventListener('abort', relay);
        }
    }
    /**
     * Envoi d'un fichier **en flux** : le corps de la requête est le fichier lui-même (PUT), que le navigateur lit sur le disque au fil de l'eau, sans le charger en mémoire. Aucune limite de taille
     * et aucun délai global : un envoi de plusieurs Gio dure des heures ; il s'arrête si la personne l'annule (`signal`) ou si la connexion tombe. Le nom du fichier et le rôle passent en paramètres.
     */
    async uploadStream<T>(path: string, file: File, params: Record<string, string>, idempotencyKey: string, signal?: AbortSignal, onProgress?: UploadProgress): Promise<T> {
        if (!path.startsWith('/') || path.startsWith('//') || path.includes('..') || path.includes('?') || /[\\\r\n]/.test(path))
            throw new Error('Chemin API interdit.');
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey))
            throw new Error('Idempotency-Key obligatoire.');
        const controller = new AbortController();
        this.controllers.add(controller);
        const relay = () => controller.abort();
        signal?.addEventListener('abort', relay, { once: true });
        if (signal?.aborted)
            controller.abort();
        const correlationId = crypto.randomUUID();
        // Jamais « application/x-www-form-urlencoded » ni « multipart » : le serveur lirait le corps comme un formulaire au lieu de le laisser passer.
        const declared = /^(application\/x-www-form-urlencoded|multipart\/)/i.test(file.type) ? '' : file.type;
        try {
            const token = await this.token();
            if (!token) {
                this.unauthorized();
                throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Votre session a expiré. Reconnectez-vous.');
            }
            if (controller.signal.aborted)
                throw new DOMException('Aborted', 'AbortError');
            return await this.perform<T>(path + query(params), { method: 'PUT', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
                headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Correlation-Id': correlationId, 'Idempotency-Key': idempotencyKey, 'Content-Type': declared || 'application/octet-stream' }, body: file }, correlationId, controller, true, true, false,
                onProgress && this.createXhr ? progressFetch(this.createXhr, file.size, onProgress) : this.fetcher);
        }
        catch (error) {
            if (error instanceof ApiError)
                throw error;
            if (signal?.aborted)
                throw new DOMException('Aborted', 'AbortError');
            throw new ApiError(0, 'NETWORK_UNCERTAIN', 'Le téléversement n’est pas confirmé. Vérifiez l’état avant de recommencer.', correlationId, {}, true);
        }
        finally {
            this.controllers.delete(controller);
            signal?.removeEventListener('abort', relay);
        }
    }
}
/**
 * `fetch` ne dit pas combien d'octets sont partis : quand l'écran veut une barre de progression, l'envoi passe par `XMLHttpRequest`, rendu sous la même forme qu'une réponse `fetch`.
 * Une redirection ne peut pas y être interdite d'avance : une réponse venue d'une autre adresse est refusée (la politique de contenu limite déjà les connexions au même site).
 */
function progressFetch(create: () => XMLHttpRequest, size: number, onProgress: UploadProgress): typeof fetch {
    return (input, init) => new Promise<Response>((resolve, reject) => {
        const url = String(input), signal = init!.signal!;
        const aborted = () => reject(new DOMException('Aborted', 'AbortError'));
        const failed = () => reject(new TypeError('Envoi impossible.'));
        if (signal.aborted)
            return aborted();
        const xhr = create();
        const abort = () => xhr.abort();
        const done = () => signal.removeEventListener('abort', abort);
        xhr.open(init!.method!, url);
        xhr.withCredentials = false;
        for (const [name, value] of Object.entries(init!.headers as Record<string, string>))
            xhr.setRequestHeader(name, value);
        xhr.upload.onprogress = event => onProgress(Math.min(event.loaded, size), size);
        xhr.upload.onload = () => onProgress(size, size);
        xhr.onload = () => {
            done();
            const expected = new URL(url, globalThis.location?.href ?? 'http://localhost/').href;
            if (xhr.status < 200 || (xhr.responseURL && xhr.responseURL !== expected))
                return failed();
            resolve(new Response(xhr.responseText || null, { status: xhr.status, headers: { 'X-Correlation-Id': xhr.getResponseHeader('X-Correlation-Id') ?? '' } }));
        };
        xhr.onerror = () => { done(); failed(); };
        xhr.onabort = () => { done(); aborted(); };
        signal.addEventListener('abort', abort, { once: true });
        xhr.send(init!.body as Blob);
    });
}
export function query(params: Record<string, string | number | null | undefined>): string {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
        if (v !== null && v !== undefined && v !== '')
            q.set(k, String(v));
    const s = q.toString();
    return s ? '?' + s : '';
}
