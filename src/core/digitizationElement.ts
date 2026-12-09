import { originalLabel, type PaperOriginal } from './paperScan.js';

/**
 * Créer un élément à numériser : ce que l'on numérise est un original papier, un document déjà enregistré, ou les deux.
 * Ici les règles, sans écran : ce que l'original propose, ce qui est prêt à envoyer, et la requête du serveur.
 */
export interface ElementForm {
    /** L'original papier choisi (le serveur l'appelle « archive physique »). */
    archive: PaperOriginal | null;
    /** Le document numérique choisi. */
    documentId: string | null;
    descriptionSource: string;
    lotId: string;
    pagesAttendues: string;
    rectoVerso: boolean;
}

export const emptyElementForm = (): ElementForm => ({
    archive: null, documentId: null, descriptionSource: '', lotId: '', pagesAttendues: '', rectoVerso: false,
});

/** Un élément se rattache à un original papier ou à un document : sans l'un des deux, le serveur refuse. */
export const hasSource = (form: Pick<ElementForm, 'archive' | 'documentId'>): boolean => !!form.archive || !!form.documentId;

/**
 * Le formulaire une fois l'original choisi, ou retiré (`null`).
 * La description de la source reprend la cote et l'intitulé, sauf si la personne en a déjà saisi une autre :
 * seule notre propre proposition se remplace. Le document déjà relié à l'original est proposé s'il n'y en a pas encore.
 */
export function formWithArchive(form: ElementForm, archive: PaperOriginal | null): ElementForm {
    const previous = form.archive ? originalLabel(form.archive) : null;
    const ours = !form.descriptionSource.trim() || form.descriptionSource === previous;
    if (!archive) return { ...form, archive: null, descriptionSource: ours && previous ? '' : form.descriptionSource };
    return {
        ...form,
        archive,
        descriptionSource: ours ? originalLabel(archive) : form.descriptionSource,
        documentId: form.documentId ?? archive.documentId ?? null,
    };
}

/** La requête de création : les champs vides deviennent absents (`null`), le nombre de pages un nombre. */
export function elementRequest(projectId: string, form: ElementForm): Record<string, unknown> {
    const pages = form.pagesAttendues.trim();
    return {
        projetNumerisationId: projectId,
        archivePhysiqueId: form.archive?.id ?? null,
        documentId: form.documentId,
        descriptionSource: form.descriptionSource.trim() || null,
        lotId: form.lotId || null,
        pagesAttendues: pages ? Number(pages) : null,
        rectoVerso: form.rectoVerso,
    };
}
