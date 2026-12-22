import { display, label } from './format.js';
import { dayText } from './placement.js';
import type { HistoryRecordType, HistoryTheme, Json, RecordHistoryEntry } from './types.js';

/** L'onglet « Historique » : chaque événement du journal écrit en une phrase, groupé par jour. */

export function historyThemes(recordType: HistoryRecordType): Array<{ value: HistoryTheme | null; label: string }> {
    const all: Array<{ value: HistoryTheme | null; label: string }> = [
        { value: null, label: 'Tout' },
        { value: 'RECORD', label: 'Fiche' },
        { value: 'FILES', label: 'Fichiers' },
        { value: 'PROCESSING', label: 'Traitement' },
        { value: 'ACCESS', label: 'Accès et diffusion' },
        { value: 'RETENTION', label: 'Conservation' },
    ];
    // Un dossier n'a ni fichiers ni règles d'accès à lui
    return recordType === 'DOSSIER' ? all.filter(t => t.value !== 'FILES' && t.value !== 'ACCESS') : all;
}

/** La phrase d'une action : soit toujours la même, soit avec le nom de ce qui est concerné quand le journal le connaît. */
type Phrase = string | ((subject: string | null) => string);

const PHRASES: Record<string, Phrase> = {
    DOCUMENT_CREATE: 'a créé le document',
    DIGITIZATION_LOT_DOCUMENT_CREATE: 'a créé le document à partir d’un lot de numérisation',
    DOCUMENT_CLASSIFY: 'a classé le document',
    CLASSIFICATION_SUGGESTION_ACCEPT: 'a accepté le classement proposé',
    DOCUMENT_TYPE_PROPOSAL_DECIDE: 'a répondu à la proposition de type de document',
    DOCUMENT_DESCRIPTION_UPDATE: 'a modifié la description',
    DOCUMENT_RECORD_INFO_UPDATE: 'a modifié les informations de la fiche',
    DOCUMENT_CORRECT: 'a corrigé la saisie',
    DOCUMENT_ENTRY_CANCEL: 'a annulé la saisie du document',
    DOCUMENT_CLOSE: 'a clos le document',
    DOCUMENT_FORM_SET: 'a indiqué la forme du document',
    DOCUMENT_METADATA_REPLACE: 'a modifié les métadonnées',
    DOCUMENT_RELATION_ADD: 'a ajouté un lien avec un autre document',
    DOCUMENT_RELATION_UPDATE: 'a modifié un lien avec un autre document',
    DOCUMENT_RELATION_DELETE: 'a retiré un lien avec un autre document',
    DOCUMENT_SIGNATURE_DECLARE: 'a déclaré une signature',
    DOCUMENT_SIGNATURE_REMOVE: 'a retiré une signature',
    DOCUMENT_SIGNATURES_VERIFY: 'a vérifié les signatures',
    ARCHIVAL_CONCORDANCE_VALIDATE: 'a validé la concordance entre le papier et le numérique',
    HERITAGE_TAG_EVENT: 'a associé un événement historique',
    HERITAGE_TAG_PLACE: 'a associé un lieu',
    HERITAGE_TAG_SUBJECT: 'a associé un sujet',
    HERITAGE_TEXT_CREATE: 'a ajouté un texte dans une autre langue',
    DOCUMENT_ACTOR_ATTACH: 'a ajouté une personne ou un organisme lié',
    DOCUMENT_ACTOR_UPDATE: 'a modifié une personne ou un organisme lié',
    DOCUMENT_ACTOR_DETACH: 'a retiré une personne ou un organisme lié',
    DOSSIER_CREATE: 'a créé le dossier',
    DOSSIER_CLOSE: 'a clos le dossier',
    DOSSIER_DESCRIPTION_UPDATE: 'a modifié la description',
    DOSSIER_RECORD_INFO_UPDATE: 'a modifié les informations de la fiche',

    DOCUMENT_VERSION_CREATE: s => s ? `a ouvert la version ${s}` : 'a ouvert une version',
    VERSION_SEAL: s => s ? `a scellé la version ${s}` : 'a scellé une version',
    VERSION_TIMESTAMP: s => s ? `a horodaté la version ${s}` : 'a horodaté une version',
    VERSION_SEAL_REPLAY: 'a redemandé un scellement déjà fait',
    FILE_INGESTION_LIST: 'a consulté les envois de fichiers',
    FILE_INGESTION_RESERVED: s => s ? `a commencé l’envoi du fichier « ${s} »` : 'a commencé l’envoi d’un fichier',
    FILE_INGESTION_REPLAY: 'a repris l’envoi d’un fichier',
    FILE_INGESTION_CANCELLED: s => s ? `a annulé l’envoi du fichier « ${s} »` : 'a annulé l’envoi d’un fichier',
    FILE_INGESTION_CANCEL_REPLAY: 'a redemandé l’annulation d’un envoi',
    FILE_INGESTION_VIEW: 'a consulté un envoi de fichier',
    // le journal des consultations : seuls les objets confidentiels ou secrets sont inscrits (docs/JOURNAL-CONSULTATIONS.md côté serveur)
    DOCUMENT_READ: 'a consulté le document',
    DOSSIER_READ: 'a consulté le dossier',
    FILE_CONTENT_INGESTED: s => s ? `a ajouté le fichier « ${s} »` : 'a ajouté un fichier',
    FILE_VALIDATE: s => s ? `a validé le fichier « ${s} »` : 'a validé un fichier',
    FILE_VALIDATION_REPLAY: 'a redemandé la validation d’un fichier',
    FILE_SUPERSEDED: s => s ? `a remplacé le fichier « ${s} »` : 'a remplacé un fichier',
    FILE_DOWNLOAD_AUTHORIZED: s => s ? `a demandé le téléchargement du fichier « ${s} »` : 'a demandé le téléchargement d’un fichier',
    FILE_INTEGRITY_RESULT_READ: s => s ? `a consulté le contrôle du fichier « ${s} »` : 'a consulté le contrôle d’un fichier',
    IMAGE_TECHNICAL_EXTRACT: s => s ? `a relevé les caractéristiques de l’image « ${s} »` : 'a relevé les caractéristiques d’une image',
    PDFA_DECLARATION_READ: s => s ? `a consulté la déclaration PDF/A du fichier « ${s} »` : 'a consulté la déclaration PDF/A d’un fichier',
    PRESERVATION_FORMAT_IDENTIFY: s => s ? `a identifié le format du fichier « ${s} »` : 'a identifié le format d’un fichier',
    PRESERVATION_PDFA_VALIDATE: s => s ? `a contrôlé la conformité PDF/A du fichier « ${s} »`
        : 'a contrôlé la conformité PDF/A d’un fichier',
    PUBLIC_FILE_DELIVERY: s => s ? `a délivré au public le fichier « ${s} »` : 'a délivré un fichier au public',
    ACQUISITION_EXTRACTION_REQUESTED: s => s ? `a demandé la lecture du texte de « ${s} »` : 'a demandé la lecture du texte d’un fichier',
    ACQUISITION_EXTRACTION_REVIEWED: s => s ? `a relu le texte lu dans « ${s} »` : 'a relu un texte lu dans un fichier',
    ACQUISITION_EXTRACTION_CANCELLED: s => s ? `a annulé la lecture du texte de « ${s} »` : 'a annulé la lecture d’un texte',
    DIGITIZATION_OCR_RESULT_CREATE: s => s ? `a enregistré le texte reconnu de « ${s} »` : 'a enregistré un texte reconnu',
    DIGITIZATION_OCR_RESULT_VALIDATE: s => s ? `a validé le texte reconnu de « ${s} »` : 'a validé un texte reconnu',
    DIGITIZATION_OCR_RESULT_DISCARD: s => s ? `a écarté le texte reconnu de « ${s} »` : 'a écarté un texte reconnu',
    DIGITIZATION_OCR_RESULT_RESTORE: s => s ? `a rétabli le texte reconnu de « ${s} »` : 'a rétabli un texte reconnu',

    WORKFLOW_START: s => s ? `a lancé le circuit « ${s} »` : 'a lancé un circuit',
    WORKFLOW_TRANSITION: s => s ? `a fait avancer le circuit « ${s} »` : 'a fait avancer un circuit',
    WORKFLOW_COMPLETE: s => s ? `a terminé le circuit « ${s} »` : 'a terminé un circuit',
    WORKFLOW_CANCEL: s => s ? `a annulé le circuit « ${s} »` : 'a annulé un circuit',
    WORKFLOW_TASK_CLAIM: s => s ? `a pris en charge l’étape « ${s} »` : 'a pris en charge une étape',
    WORKFLOW_TASK_COMPLETE: s => s ? `a terminé l’étape « ${s} »` : 'a terminé une étape',

    RIGHTS_RESTRICTION_OPEN: 'a posé une restriction d’accès',
    RIGHTS_RESTRICTION_RELEASE: 'a levé une restriction d’accès',
    RIGHTS_STATUS_CREATE: 'a enregistré un statut juridique',
    DOCUMENT_COMMUNICABILITY_APPLY: 'a appliqué un délai de communicabilité',
    DOCUMENT_COMMUNICABILITY_REMOVE: 'a retiré le délai de communicabilité',
    DOCUMENT_REDACTION_ZONE_ADD: 'a ajouté une zone noircie',
    DOCUMENT_REDACTION_ZONE_REMOVE: 'a retiré une zone noircie',
    DOCUMENT_PUBLIC_ACCESS_APPROVED: 'a approuvé l’accès public au document',
    PUBLICATION_PUBLISH: 'a publié le document',
    PUBLICATION_WITHDRAW: 'a retiré la publication',

    TRIGGER_EVENT_DECLARE: s => s ? `a déclaré l’événement « ${s} »` : 'a déclaré un événement',
    TRIGGER_EVENT_SCHEDULE: s => s ? `a planifié les échéances à partir de l’événement « ${s} »`
        : 'a planifié les échéances d’un événement',
    TRIGGER_EVENT_CANCEL: s => s ? `a annulé l’événement « ${s} »` : 'a annulé un événement',
    RETENTION_SCHEDULE: 'a planifié l’échéance de conservation',
    RETENTION_AUTO_SCHEDULE: 'a planifié automatiquement l’échéance de conservation',
    RETENTION_DUE_REFRESH: 'a mis à jour l’échéance de conservation',
    RETENTION_AUTO_DUE_REFRESH: 'a mis à jour automatiquement l’échéance de conservation',
    RETENTION_EVENT_READ: 'a consulté l’échéance de conservation',
    RETENTION_EVENT_RETRACT: 'a retiré une échéance de conservation',
    RETENTION_REEXAMINE: 'a demandé un nouvel examen',
    RETENTION_HOLD_STATE_CHANGED: 'a suspendu ou repris l’échéance à cause d’un gel légal',
    DISPOSITION_PROPOSE: 'a proposé la décision de fin de conservation',
    DISPOSITION_VALIDATE: 'a validé la décision de fin de conservation',
    DISPOSITION_REJECT: 'a refusé la décision proposée',
    DISPOSITION_EXECUTE: 'a exécuté la décision de fin de conservation',
    DISPOSITION_CANCEL: 'a annulé la proposition de décision',
    DISPOSITION_READINESS_READ: 'a consulté les conditions d’exécution',
    LEGAL_HOLD_OPEN: s => s ? `a posé le gel légal « ${s} »` : 'a posé un gel légal',
    LEGAL_HOLD_RELEASE: s => s ? `a levé le gel légal « ${s} »` : 'a levé un gel légal',
    LEGAL_HOLD_READ: s => s ? `a consulté le gel légal « ${s} »` : 'a consulté un gel légal',
    DOCUMENT_PASSED_TO_INTERMEDIATE: 'a fait passer le document aux archives intermédiaires',
    DOCUMENT_TRANSFERRED: 'a transféré le document aux archives',
    DOCUMENT_PRESERVED_PERMANENTLY: 'a placé le document en conservation définitive',
    DOCUMENT_CONTENT_DESTROYED: 'a détruit le contenu du document',
    PRESERVATION_PACKAGE_EXPORT: 'a exporté le paquet de préservation',
    PRESERVATION_PREMIS_EXPORT: 'a exporté la description technique (PREMIS)',
};

/** Une action que l'écran ne connaît pas encore reste visible, avec son code, plutôt que d'être tue ou devinée. */
export function historyPhrase(entry: RecordHistoryEntry): string {
    const phrase = PHRASES[entry.event.action];
    if (phrase === undefined) return `a effectué l’action ${entry.event.action}`;
    return typeof phrase === 'string' ? phrase : phrase(entry.subject);
}

/** Pour ces objets, ce que le journal nomme est un code : il se lit en toutes lettres sous la phrase. */
const CODES: Record<string, (code: string) => string> = {
    DISPOSITION_ACTION: code => display(code),
    RESTRICTION_ACCES: code => label('confidentiality', code),
    STATUT_JURIDIQUE: code => label('legalStatus', code),
    PUBLICATION: code => label('publicationChannel', code),
};

const text = (value: Json | undefined): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;
const object = (value: Json | null | undefined): Record<string, Json> =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, Json> : {};

/** La précision sous la phrase : rubrique, nature de la restriction ou de la décision, motif écrit par l'agent. */
export function historyNote(entry: RecordHistoryEntry): string | null {
    const { action, objectType, after } = entry.event;
    if (action === 'DOCUMENT_CLASSIFY') return entry.subject ? `Rubrique « ${entry.subject} »` : null;
    if (action === 'DOCUMENT_READ' || action === 'DOSSIER_READ') {
        // la consultation d'un objet confidentiel ou secret : son niveau, et le texte cherché quand une recherche l'a montré
        const level = text(object(after).niveau);
        const query = text(object(after).requete);
        const parts = [level ? label('confidentiality', level) : null, query ? `trouvé par la recherche « ${query} »` : null];
        return parts.filter((part): part is string => !!part).join(' — ') || null;
    }
    const code = CODES[objectType];
    const values = object(after);
    const reason = text(values.reason) ?? text(values.motif) ?? text(object(values.data).reason);
    const parts = [code && entry.subject ? code(entry.subject) : null, reason].filter((part): part is string => !!part);
    return parts.length ? parts.join(' — ') : null;
}

/** Le journal note le résultat : seul ce qui n'a pas réussi se dit. */
export function historyOutcome(result: string): string | null {
    if (result === 'REFUSE' || result === 'DENIED') return 'Refusé';
    if (result === 'ECHEC' || result === 'FAILED') return 'Échec';
    if (result === 'PARTIEL') return 'Fait en partie';
    return null;
}

export type HistoryIcon = 'alert' | 'document' | 'folder' | 'clock' | 'send' | 'shield' | 'hourglass' | 'eye';

export function historyIcon(entry: RecordHistoryEntry): HistoryIcon {
    if (historyOutcome(entry.event.result)) return 'alert';
    if (/_(READ|LIST|VIEW)$|DOWNLOAD|DELIVER|EXPORT/.test(entry.event.action)) return 'eye';
    if (entry.event.action === 'DOCUMENT_CLASSIFY') return 'folder';
    switch (entry.theme) {
        case 'PROCESSING': return 'send';
        case 'ACCESS': return 'shield';
        case 'RETENTION': return 'hourglass';
        default: return 'document';
    }
}

/** Les heures et les jours en temps universel, comme partout dans l'application. */
export const historyTime = (iso: string): string => iso.slice(11, 16);

export interface HistoryDay { key: string; label: string; entries: RecordHistoryEntry[] }

export function historyDays(entries: RecordHistoryEntry[], now: Date): HistoryDay[] {
    const today = now.toISOString().slice(0, 10);
    const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
    const days: HistoryDay[] = [];
    for (const entry of entries) {
        const key = entry.event.occurredAt.slice(0, 10);
        let day = days[days.length - 1];
        if (day?.key !== key) {
            day = { key, label: key === today ? 'Aujourd’hui' : key === yesterday ? 'Hier' : dayText(key), entries: [] };
            days.push(day);
        }
        day.entries.push(entry);
    }
    return days;
}
