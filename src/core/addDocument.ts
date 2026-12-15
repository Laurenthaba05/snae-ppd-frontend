import { ingestionMessage, isInterruptedIngestion } from './ingestion.js';
import type { DocumentFile, Ingestion } from './types.js';
import { text, uuid } from './validation.js';

/**
 * Ajouter un document en un geste : créer, envoyer le fichier, attendre son contrôle, le valider. Ici les règles, sans écran :
 * le titre proposé, le corps de la création, les étapes, et ce que disent les réponses du serveur.
 */

/** Un titre proposé à partir du nom du fichier : sans l’extension ni les tirets bas. */
export const titleFromFile = (name: string) =>
    name.replace(/\.[A-Za-z0-9]{1,8}$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);

export interface AddForm {
    reference: string;
    title: string;
    institutionId: string;
    departmentId: string;
    classificationNodeId: string;
    typeDocumentId: string;
    dossierId: string;
    confidentiality: string;
    origin: string;
    documentDate: string;
    description: string;
}

/** Le formulaire d'un document à ajouter, vide : l'institution et le département viennent de l'espace de travail. */
export const blankForm = (institutionId: string, departmentId: string): AddForm => ({
    reference: '', title: '', institutionId, departmentId, classificationNodeId: '', typeDocumentId: '', dossierId: '',
    confidentiality: 'INTERNE', origin: 'CREE', documentDate: '', description: '',
});

const optionalId = (value: string) => value.trim() ? uuid(value.trim()) : null;
/** Un choix obligatoire non fait se dit par son nom. */
const chosen = (value: string, message: string) => {
    if (!value.trim()) throw new Error(message);
    return uuid(value.trim());
};

/** Le corps de la création ; lève une erreur qui dit ce qui manque. */
export function documentBody(form: AddForm) {
    if (!form.title.trim()) throw new Error('Saisissez le titre du document.');
    if (!form.reference.trim()) throw new Error('Saisissez la cote ou la référence du document.');
    return {
        reference: text(form.reference, 150)!,
        institutionId: chosen(form.institutionId, 'Choisissez une institution.'),
        departmentId: optionalId(form.departmentId),
        classificationNodeId: optionalId(form.classificationNodeId),
        title: text(form.title, 500)!,
        description: text(form.description, 5000, false),
        confidentiality: form.confidentiality,
        typeDocumentId: chosen(form.typeDocumentId, 'Choisissez un type de document.'),
        dossierId: optionalId(form.dossierId),
        origin: form.origin,
        documentDate: form.documentDate || null,
    };
}

/** Le type à proposer : celui que la personne a pris la dernière fois, sinon le seul qui existe. */
export function defaultType(types: readonly { id: string }[], remembered: string): string {
    if (types.some(type => type.id === remembered)) return remembered;
    return types.length === 1 ? types[0]!.id : '';
}

export type AddStep = 'CREATE' | 'LINK' | 'SEND' | 'CHECK' | 'VALIDATE' | 'TEXT';

export const STEP_LABEL: Record<AddStep, string> = {
    CREATE: 'Création du document',
    LINK: 'Lien avec l’original papier',
    SEND: 'Envoi du fichier',
    CHECK: 'Contrôle antivirus',
    VALIDATE: 'Validation du fichier',
    TEXT: 'Lecture du texte',
};

/**
 * Les étapes de cet ajout, dans l'ordre : sans fichier, il n'y a que la création (et le lien avec l'original papier s'il y en a un).
 * `link` : un original papier est à relier ; `text` : la lecture du texte est demandée (elle suit la validation du fichier).
 */
export function stepsOf(input: { hasFile: boolean; validate: boolean; link?: boolean; text?: boolean }): AddStep[] {
    const steps: AddStep[] = input.link ? ['CREATE', 'LINK'] : ['CREATE'];
    if (!input.hasFile) return steps;
    steps.push('SEND', 'CHECK');
    if (input.validate) steps.push('VALIDATE');
    if (input.validate && input.text) steps.push('TEXT');
    return steps;
}

/** Ce que la liste des fichiers de la version dit de l'analyse du fichier envoyé. */
export type ScanVerdict = 'WAITING' | 'CLEAN' | 'REFUSED';

export function scanVerdict(files: readonly DocumentFile[], fileId: string): ScanVerdict {
    const file = files.find(candidate => candidate.id === fileId);
    if (!file || file.scanStatus === 'PENDING_SCAN') return 'WAITING';
    return file.scanStatus === 'CLEAN' ? 'CLEAN' : 'REFUSED';
}

/** Ce que dit le reçu de dépôt : le fichier est rangé, le serveur travaille encore, ou le dépôt s'arrête. */
export type SendOutcome =
    | { kind: 'STORED'; fileId: string }
    | { kind: 'WAIT' }
    | { kind: 'STOP'; message: string; retry: boolean };

export function sendOutcome(ingestion: Ingestion): SendOutcome {
    if (ingestion.status === 'COMPLETED' && ingestion.fileId) return { kind: 'STORED', fileId: ingestion.fileId };
    if (ingestion.status === 'PROCESSING' && ingestion.leaseExpired !== true) return { kind: 'WAIT' };
    return { kind: 'STOP', message: ingestionMessage(ingestion), retry: isInterruptedIngestion(ingestion) };
}
