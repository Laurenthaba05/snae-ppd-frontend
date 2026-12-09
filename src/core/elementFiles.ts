import type { DocumentFile, FileAssetItem } from './types.js';

/**
 * Les fichiers d'un élément de numérisation, nommés comme une personne les reconnaît : « Page 3 · image/tiff · Fichier maître »,
 * jamais par leur identifiant. Ici les règles, sans écran.
 */

const ROLE_LABELS: Record<string, string> = {
    MAITRE_CONSERVATION: 'Fichier maître',
    DERIVE_CONSULTATION: 'Copie de consultation',
    DERIVE_PUBLIC: 'Copie publique',
    PIECE_JOINTE: 'Pièce jointe',
    PREVIEW: 'Aperçu',
    AUTRE: 'Autre fichier',
};

/** Le rôle d'un fichier en français ; un rôle inconnu du catalogue reste tel quel plutôt que de disparaître. */
export const fileRoleLabel = (role: string): string => ROLE_LABELS[role] ?? role;

/** « Page 3 · image/tiff · Fichier maître » ; « Fichier » quand il n'a pas de numéro de page. */
export function assetLabel(item: Pick<FileAssetItem, 'numeroPage' | 'mediaType' | 'role'>): string {
    return (item.numeroPage ? 'Page ' + item.numeroPage : 'Fichier') + ' · ' + item.mediaType + ' · ' + fileRoleLabel(item.role);
}

/** Un fichier par ligne : la liste du serveur répète un fichier autant de fois qu'il a de dérivés. */
export function distinctAssets(items: readonly FileAssetItem[]): FileAssetItem[] {
    return items.filter((item, index, all) => all.findIndex(other => other.fichierId === item.fichierId) === index);
}

/** « scan_0001.pdf · application/pdf » : un fichier d'un document, choisi par son nom. */
export const documentFileLabel = (file: Pick<DocumentFile, 'originalFilename' | 'mediaType'>): string =>
    file.originalFilename + ' · ' + file.mediaType;

/** Ce que le fichier est pour l'élément. Seul « MAITRE » compte pour le contrôle des pages et le scellement. */
export const OUTPUT_TYPES: ReadonlyArray<{ value: string; label: string }> = [
    { value: 'MAITRE', label: 'Fichier maître : le résultat de la numérisation' },
    { value: 'SOURCE', label: 'Fichier source : tel que reçu' },
    { value: 'DERIVE', label: 'Copie dérivée : consultation ou texte' },
];
export const OTHER_OUTPUT = 'AUTRE';

/** La valeur envoyée : celle du choix, ou le texte libre quand la personne choisit « Autre type ». */
export const outputTypeValue = (choice: string, other: string): string => choice === OTHER_OUTPUT ? other.trim() : choice;
