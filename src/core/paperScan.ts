import type { AddForm } from './addDocument.js';

/**
 * Numériser un document papier : le papier existe déjà (c'est « l'original »), on en garde une copie numérique et on la range
 * dans une fiche de document. Ici les règles, sans écran : ce qu'est un fichier de scan, comment l'original nourrit la fiche.
 */

/** L'original papier choisi : ce qu'il faut pour le montrer, pour proposer la fiche, et pour le relier au document. */
export interface PaperOriginal {
    id: string;
    cote: string;
    intitule: string | null;
    description: string | null;
    institutionId: string | null;
    departmentId: string | null;
    /** Le document numérique déjà relié à cet original, s'il y en a un. */
    documentId?: string | null;
    /** Où il est rangé, écrit pour une personne : « Magasin 1 › Travée 4 · B-3 ». */
    place: string;
}

/** Ce que propose le sélecteur de fichier : le PDF ou les images que produit un scanner. */
export const PAPER_ACCEPT = '.pdf,.tif,.tiff,.jpg,.jpeg,.png';
const SCAN_EXTENSIONS = new Set(['pdf', 'tif', 'tiff', 'jpg', 'jpeg', 'png']);

/** Un doute sur le fichier choisi, dit sans bloquer : le serveur accepte tous les formats, la personne reste maîtresse. */
export function paperFileHint(file: { name: string } | null): string | null {
    if (!file) return null;
    const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
    return SCAN_EXTENSIONS.has(extension)
        ? null
        : 'Ce fichier ne ressemble pas à un scan (PDF, JPEG, PNG ou TIFF). Vérifiez que c’est bien le fichier produit par le scanner.';
}

/** « B-12 · Registre d'état civil » ; la cote seule quand l'original n'a pas de titre. */
export function originalLabel(original: Pick<PaperOriginal, 'cote' | 'intitule'>): string {
    const title = original.intitule?.trim();
    return title ? original.cote + ' · ' + title : original.cote;
}

/** Le titre que l'original propose à la fiche : son intitulé, à défaut sa cote. */
export function titleFromOriginal(original: Pick<PaperOriginal, 'cote' | 'intitule'>): string {
    return (original.intitule?.trim() || original.cote).slice(0, 500);
}

/**
 * La fiche une fois l'original choisi : elle prend son institution et son unité (le serveur n'accepte de relier que des
 * éléments de même origine) et son titre, sauf si la personne en a déjà saisi un autre.
 * `proposed` est le dernier titre que nous avons proposé nous-mêmes : seul celui-là se remplace.
 */
export function formWithOriginal(form: AddForm, original: PaperOriginal, proposed: string): AddForm {
    const title = titleFromOriginal(original);
    const replaceTitle = !form.title.trim() || form.title === proposed;
    const sameOrigin = original.institutionId !== null;
    const department = original.departmentId ?? '';
    // changer d'institution ou d'unité rend caducs le classement et le dossier déjà choisis
    const moved = sameOrigin && (original.institutionId !== form.institutionId || department !== form.departmentId);
    return {
        ...form,
        institutionId: sameOrigin ? original.institutionId! : form.institutionId,
        departmentId: sameOrigin ? department : form.departmentId,
        classificationNodeId: moved ? '' : form.classificationNodeId,
        dossierId: moved ? '' : form.dossierId,
        title: replaceTitle ? title : form.title,
        description: form.description.trim() ? form.description : (original.description ?? '').slice(0, 5000),
        origin: 'NUMERISE',
    };
}

/** L'institution et l'unité sont celles de l'original : la personne ne les change pas, sinon le lien serait refusé. */
export const originLocked = (original: PaperOriginal | null): boolean => !!original && original.institutionId !== null;
