/**
 * « Mon travail » : ce qui attend la personne sur ses documents, rangé par geste à faire. Le serveur dit quels documents attendent quoi,
 * selon ses droits ; ici on met les mots et l'ordre.
 */
export type BasketCode = 'A_TERMINER' | 'FICHIER_A_VALIDER' | 'FICHIER_A_AJOUTER' | 'TYPE_A_CONFIRMER';

export interface WorkItem {
    documentId: string;
    reference: string;
    title: string;
    createdAt: string;
    /** La version courante ; `null` tant qu'aucune version n'existe. */
    versionId: string | null;
    /** Version déjà scellée : il ne reste qu'à clore. */
    sealed: boolean;
}

export interface WorkBasket {
    code: BasketCode;
    total: number;
    items: WorkItem[];
}

export interface MyWork {
    baskets: WorkBasket[];
}

export interface BasketWords {
    title: string;
    hint: string;
    action: string;
}

export const BASKET_WORDS: Record<BasketCode, BasketWords> = {
    A_TERMINER: { title: 'Prêts à terminer', hint: 'Le fichier est validé : il reste à figer le document.', action: 'Terminer' },
    FICHIER_A_VALIDER: { title: 'Fichiers à valider', hint: 'Regardez le fichier déposé, puis validez-le.', action: 'Voir et valider' },
    FICHIER_A_AJOUTER: { title: 'Fichiers à ajouter', hint: 'La fiche existe, le fichier manque.', action: 'Ajouter le fichier' },
    TYPE_A_CONFIRMER: {
        title: 'Types à confirmer', hint: 'La lecture du texte propose un type de document : confirmez-le ou corrigez-le.',
        action: 'Vérifier le type',
    },
};

/** Du plus proche de la fin au plus loin : on termine d'abord ce qui est presque fait. */
const ORDER: BasketCode[] = ['A_TERMINER', 'FICHIER_A_VALIDER', 'TYPE_A_CONFIRMER', 'FICHIER_A_AJOUTER'];

/** Les listes non vides, dans l'ordre d'affichage ; un code inconnu (serveur plus récent) est laissé de côté. */
export function filledBaskets(work: MyWork): WorkBasket[] {
    return ORDER.flatMap(code => work.baskets.filter(basket => basket.code === code && basket.total > 0));
}

export const waitingCount = (work: MyWork): number => filledBaskets(work).reduce((sum, basket) => sum + basket.total, 0);

/** La fiche du document, ouverte sur ses fichiers quand c'est là qu'il faut agir. */
export function documentPath(documentId: string, onFiles: boolean): string {
    return '/app/documents/' + documentId + (onFiles ? '?onglet=fichiers' : '');
}
