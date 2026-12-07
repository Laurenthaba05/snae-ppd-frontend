import type { OcrJobItem } from './types.js';

export interface OcrJobsSummary {
    /** Fichiers courants de l'élément. */
    total: number;
    queued: number;
    running: number;
    /** Fichiers qui ont un texte (reconnu par le moteur ou enregistré à la main). */
    withText: number;
    failed: number;
    /** Reconnaissance terminée sans aucun texte (page blanche, photographie, écriture illisible). */
    noText: number;
    /** Fichiers sans texte ni tâche active : le moteur peut les (re)lancer. */
    runnable: number;
    /** Une tâche est en cours ou en attente : la liste doit être rafraîchie. */
    active: boolean;
}

/** Résume l'état de l'OCR automatique : un fichier avec texte compte comme traité quelle que soit sa dernière tâche. */
export function summarizeOcrJobs(items: ReadonlyArray<OcrJobItem>): OcrJobsSummary {
    const summary: OcrJobsSummary = { total: items.length, queued: 0, running: 0, withText: 0, failed: 0, noText: 0, runnable: 0, active: false };
    for (const item of items) {
        if (item.state === 'QUEUED') summary.queued++;
        else if (item.state === 'RUNNING') summary.running++;
        if (item.hasText) { summary.withText++; continue; }
        if (item.state === 'FAILED') summary.failed++;
        else if (item.state === 'DONE') summary.noText++;
        if (item.state !== 'QUEUED' && item.state !== 'RUNNING') summary.runnable++;
    }
    summary.active = summary.queued + summary.running > 0;
    return summary;
}

const ERRORS: Record<string, string> = {
    TESSERACT_LANGUAGE_NOT_INSTALLED: 'le modèle de langue n’est pas installé sur le serveur',
    IMAGE_PIXEL_LIMIT: 'image trop grande pour le moteur',
    IMAGE_FORMAT_NOT_ALLOWED: 'format d’image non pris en charge (JPEG, PNG ou TIFF)',
    EXTRACTION_TIMEOUT: 'délai dépassé',
    EXTRACTION_COMMAND_TIMEOUT: 'délai dépassé',
    EXTRACTION_FORMAT_UNSUPPORTED: 'format de fichier non pris en charge',
    ENCRYPTED_PDF_UNSUPPORTED: 'PDF protégé par un mot de passe',
    PAGE_LIMIT: 'trop de pages dans le fichier',
    SOURCE_NOT_READY: 'le fichier n’a pas été validé (analyse antivirus en attente ou échouée)',
    SOURCE_INTEGRITY_MISMATCH: 'intégrité du fichier non confirmée',
    EXTRACTION_SOURCE_INVALID: 'fichier trop volumineux ou modifié',
    OCR_SOURCE_CHANGED: 'le fichier a changé pendant la reconnaissance',
    REQUESTER_ACCESS_REVOKED: 'les droits de la personne qui a importé la page ont été retirés',
    WORKER_INTERRUPTED: 'moteur interrompu en cours de reconnaissance',
    FILE_TOO_LARGE: 'fichier plus grand que la limite de traitement du serveur (snae.storage.max-bytes)',
    STORAGE_UNAVAILABLE: 'stockage indisponible',
    STORAGE_NOT_CONFIGURED: 'stockage non configuré',
    PILLOW_NOT_INSTALLED: 'composant Python manquant sur le serveur',
    EXTRACTION_FAILED: 'le moteur n’a pas pu lire ce fichier',
    EXTRACTION_COMMAND_FAILED: 'le moteur n’a pas pu lire ce fichier (fichier abîmé ou incomplet)',
    EXTRACTION_OUTPUT_INVALID: 'le moteur a rendu un résultat inutilisable',
    EXTRACTION_OUTPUT_LIMIT: 'le résultat est trop volumineux',
    EXTRACTION_TEXT_LIMIT: 'le fichier contient trop de texte pour être traité en une fois',
    EXTRACTION_SOURCE_CHANGED: 'le fichier a changé depuis la demande',
    EXTRACTION_OPTIONS: 'réglages de la demande non pris en charge',
    EXECUTABLE_NOT_CONFIGURED: 'le moteur n’est pas installé ou pas réglé sur le serveur',
    PDF_RENDER_LIMIT: 'une page du PDF est trop grande pour le moteur',
    XML_INVALID: 'fichier XML mal formé',
    XML_UTF8_REQUIRED: 'le fichier XML doit être en UTF-8',
    XML_ENTITY_FORBIDDEN: 'ce fichier XML contient des déclarations interdites',
    XML_SIZE_LIMIT: 'fichier XML trop volumineux',
    DOCX_INVALID: 'document Word illisible',
    DOCX_ACTIVE_CONTENT: 'le document Word contient des macros ou des objets incorporés',
    DOCX_EXTERNAL_LINK: 'le document Word renvoie à un fichier extérieur',
    DOCX_EXPANSION_LIMIT: 'document Word trop volumineux une fois ouvert',
    DOCX_PART_LIMIT: 'une partie du document Word est trop volumineuse',
    DOCX_DUPLICATE_PART: 'document Word mal formé',
    DOCX_PATH: 'document Word mal formé'
};

/** Explication courte d'un échec de lecture ; un code inconnu est gardé à la fin, pour l'assistance. */
export function ocrErrorText(code: string | null | undefined): string {
    if (!code) return 'échec sans précision';
    return ERRORS[code] ?? 'échec (' + code + ')';
}
