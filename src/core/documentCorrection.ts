import type { ConfidentialityLevel, RecordDocument } from './types.js';

/** La correction d'une erreur de saisie d'un document : ce que le serveur en dit et ce que l'écran lui envoie. */
export type CorrectionField =
    'REFERENCE' | 'TITLE' | 'DOCUMENT_DATE' | 'TYPE' | 'DEPARTMENT' | 'DOSSIER' | 'CLASSIFICATION' | 'CONFIDENTIALITY';

export interface CorrectionObstacle { code: string; message: string }
export interface LockedField extends CorrectionObstacle { field: CorrectionField }
/** `before` et `after` sont des noms lisibles, tels qu'ils étaient au moment de la correction. */
export interface CorrectionChange { field: string; before: string | null; after: string | null }
export interface CorrectionEntry {
    id: string; nature: 'CORRECTION' | 'ANNULATION'; changes: CorrectionChange[]; reason: string; actorId: string; at: string;
}
export interface CorrectionSituation {
    allowed: boolean;
    mayDeclassify: boolean;
    blockers: CorrectionObstacle[];
    lockedFields: LockedField[];
    cancellationBlockers: CorrectionObstacle[];
    history: CorrectionEntry[];
}

/** La saisie en cours : une chaîne vide veut dire « aucun ». */
export interface CorrectionDraft {
    reference: string;
    title: string;
    documentDate: string;
    typeDocumentId: string;
    departmentId: string;
    dossierId: string;
    classificationNodeId: string;
    confidentiality: ConfidentialityLevel;
}

export const CONFIDENTIALITY_LEVELS: readonly ConfidentialityLevel[] = ['PUBLIC', 'INTERNE', 'CONFIDENTIEL', 'SECRET'];

const CONFIDENTIALITY_TEXT: Record<string, string> = {
    PUBLIC: 'Public', INTERNE: 'Interne', CONFIDENTIEL: 'Confidentiel', SECRET: 'Secret'
};
const STATUS_TEXT: Record<string, string> = { BROUILLON: 'Brouillon', ACTIF: 'Actif', ANNULE: 'Saisie annulée' };
const FIELD_TEXT: Record<string, string> = {
    REFERENCE: 'Référence', TITLE: 'Titre', DOCUMENT_DATE: 'Date du document', TYPE: 'Type de document', DEPARTMENT: 'Département',
    DOSSIER: 'Dossier', CLASSIFICATION: 'Rubrique de classement', CONFIDENTIALITY: 'Confidentialité', SAISIE: 'Saisie'
};

export const confidentialityText = (level: string): string => CONFIDENTIALITY_TEXT[level] ?? level;
export const correctionFieldText = (field: string): string => FIELD_TEXT[field] ?? field;

/** La valeur d'une ligne d'historique, en mots ; `date` met en forme une date reçue au format ISO. */
export function historyValue(field: string, value: string | null, date: (iso: string) => string): string {
    if (value === null || value === '') return 'Aucun';
    if (field === 'CONFIDENTIALITY') return confidentialityText(value);
    if (field === 'SAISIE') return STATUS_TEXT[value] ?? value;
    return field === 'DOCUMENT_DATE' ? date(value) : value;
}

export function draftOf(document: RecordDocument): CorrectionDraft {
    return {
        reference: document.reference,
        title: document.title,
        documentDate: document.documentDate ?? '',
        typeDocumentId: document.typeDocumentId,
        departmentId: document.departmentId ?? '',
        dossierId: document.dossierId ?? '',
        classificationNodeId: document.classificationNodeId ?? '',
        confidentiality: document.confidentiality
    };
}

const DRAFT_KEYS: readonly [CorrectionField, keyof CorrectionDraft][] = [
    ['REFERENCE', 'reference'], ['TITLE', 'title'], ['DOCUMENT_DATE', 'documentDate'], ['TYPE', 'typeDocumentId'],
    ['DEPARTMENT', 'departmentId'], ['DOSSIER', 'dossierId'], ['CLASSIFICATION', 'classificationNodeId'],
    ['CONFIDENTIALITY', 'confidentiality']
];

/** Ce que la saisie change par rapport au document ; vide : il n'y a rien à enregistrer. */
export function changedFields(document: RecordDocument, draft: CorrectionDraft): CorrectionField[] {
    const current = draftOf(document);
    return DRAFT_KEYS.filter(([, key]) => draft[key].trim() !== current[key].trim()).map(([field]) => field);
}

/** La demande porte l'état voulu de toutes les informations : `null` veut dire « aucune ». */
export function correctionBody(document: RecordDocument, draft: CorrectionDraft, reason: string) {
    const optional = (value: string) => value.trim() || null;
    return {
        expectedVersion: document.versionLock,
        reference: draft.reference.trim(),
        title: draft.title.trim(),
        documentDate: optional(draft.documentDate),
        typeDocumentId: draft.typeDocumentId,
        departmentId: optional(draft.departmentId),
        dossierId: optional(draft.dossierId),
        classificationNodeId: optional(draft.classificationNodeId),
        confidentiality: draft.confidentiality,
        reason: reason.trim()
    };
}

export const lockOf = (situation: CorrectionSituation, field: CorrectionField): string | null =>
    situation.lockedFields.find(locked => locked.field === field)?.message ?? null;

/** Un niveau plus bas que l'actuel n'est proposé qu'à la personne qui peut déclassifier. */
export function loweringForbidden(current: ConfidentialityLevel, level: ConfidentialityLevel, mayDeclassify: boolean): boolean {
    return !mayDeclassify && CONFIDENTIALITY_LEVELS.indexOf(level) < CONFIDENTIALITY_LEVELS.indexOf(current);
}

export const entryCancelled = (record: { businessStatus: string }): boolean => record.businessStatus === 'ANNULE';
