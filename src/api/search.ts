import type { Transport } from '../core/http.js';
import { query } from '../core/http.js';
import { criteriaParams, type SearchCriteria } from '../core/searchCriteria.js';
import type {
    ContentResultPage, OcrIndexingPolicy, SearchReindexReport, SearchReindexStatus, SearchResultPage, SearchStatus, SearchTargetType
} from '../core/types.js';
export class SearchApi {
    constructor(readonly transport: Transport) { }
    /**
     * `keywords` : les identifiants des termes qu'un résultat doit tous porter comme mots-clés (10 au plus). `metadataTerms` : ceux qu'un document doit tous porter dans ses
     * métadonnées (10 au plus ; exige le droit de lire les métadonnées). `verifiedOnly` écarte le texte reconnu par le moteur et pas encore validé (aucun résultat « non vérifié »).
     * `criteria` : période, type de document, service, rubrique et ordre des résultats.
     */
    search(q: string, type: SearchTargetType, page: number, size: number, signal?: AbortSignal, keywords: string[] = [],
        metadataTerms: string[] = [], verifiedOnly = false, criteria?: SearchCriteria): Promise<SearchResultPage> {
        return this.transport.request('/search' + query({ q, type, page, size, keywords: keywords.length ? keywords.join(',') : undefined,
            metadataTerms: metadataTerms.length ? metadataTerms.join(',') : undefined, verifiedOnly: verifiedOnly ? 'true' : undefined,
            ...criteriaParams(criteria) }), { signal });
    }
    /**
     * Cherche une expression dans le texte des documents : pour chacun, les pages, les lignes et l'emplacement du papier.
     * Une expression entre guillemets se lit telle quelle ; `tolerant` accepte une ou deux lettres d'écart (lecture automatique
     * imparfaite) ; `verifiedOnly` n'accepte que les textes validés par une personne.
     */
    content(q: string, page: number, size: number, signal?: AbortSignal,
        options: { verifiedOnly?: boolean; tolerant?: boolean; criteria?: SearchCriteria } = {}): Promise<ContentResultPage> {
        return this.transport.request('/search/content' + query({ q, page, size, verifiedOnly: options.verifiedOnly ? 'true' : undefined,
            tolerant: options.tolerant ? 'true' : undefined, ...criteriaParams(options.criteria) }), { signal });
    }
    /** État du moteur : joignable, index présents, sains et alignés sur la base. */
    status(signal?: AbortSignal): Promise<SearchStatus> { return this.transport.request('/search/status', { signal }); }
    /** Lance la réindexation en arrière-plan (202) ; `resume` reprend la dernière exécution interrompue ou en échec. L'avancement se lit avec `reindexStatus`. */
    reindex(key: string, resume = false): Promise<SearchReindexReport> {
        return this.transport.request('/search/reindex' + query({ resume: resume ? 'true' : undefined }), { method: 'POST', idempotencyKey: key });
    }
    /** La dernière exécution et son avancement (détenteur de SEARCH_REINDEX). */
    reindexStatus(signal?: AbortSignal): Promise<SearchReindexStatus> { return this.transport.request('/search/reindex', { signal }); }
    /** La politique d'indexation du texte reconnu d'une institution, ou du niveau national sans identifiant (SEARCH_OCR_POLICY_MANAGE ou lecture de la numérisation). */
    ocrIndexingPolicy(institutionId: string | null, signal?: AbortSignal): Promise<OcrIndexingPolicy> {
        return this.transport.request('/search/ocr-indexing-policy' + query({ institutionId: institutionId ?? undefined }), { signal });
    }
    /** Les décisions de politique passent par la boîte de commande commune : `PUT /search/ocr-indexing-policy`. */
    command<T>(path: string, body: unknown, key: string, method: 'POST' | 'PUT' = 'POST'): Promise<T> { return this.transport.request('/search' + path, { method, body, idempotencyKey: key }); }
}
