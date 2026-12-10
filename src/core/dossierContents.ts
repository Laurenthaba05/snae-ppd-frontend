import type { Dossier } from './types.js';
import type { Volumetry } from './recordInfo.js';

// La page d'un dossier : ce qu'il contient, d'où il vient dans la hiérarchie, et quoi dire quand il est vide.

/** Au-delà, les sous-dossiers s'affichent sans leur nombre d'éléments : une lecture par sous-dossier serait trop chargée. */
export const COUNTED_FOLDERS = 25;
/** La hiérarchie s'arrête à ce niveau : le serveur refuse d'aller plus loin. */
export const MAX_LEVEL = 8;

const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Ce qu'un sous-dossier contient directement : « 2 sous-dossiers », « 3 documents », ou « vide ». Chaque morceau s'affiche à part. */
export function folderCount(v: Pick<Volumetry, 'directSubDossiers' | 'directDocuments'>): string[] {
    const parts = [
        v.directSubDossiers > 0 ? count(v.directSubDossiers, 'sous-dossier', 'sous-dossiers') : '',
        v.directDocuments > 0 ? count(v.directDocuments, 'document', 'documents') : '',
    ].filter(Boolean);
    return parts.length ? parts : ['vide'];
}

/** Un dossier clos ne reçoit plus rien. */
export const isClosed = (d: Pick<Dossier, 'businessStatus'>): boolean => d.businessStatus === 'CLOS';

/** La phrase sous « Ce dossier est vide » : elle dit quoi faire, selon ce que la personne peut faire. */
export function emptyHint(closed: boolean, mayAddDocument: boolean, mayAddFolder: boolean): string {
    if (closed) return 'Il est clos : on n’y ajoute plus rien.';
    if (mayAddDocument && mayAddFolder) return 'Ajoutez-y un document, ou créez un sous-dossier pour le ranger par parties.';
    if (mayAddDocument) return 'Ajoutez-y un document.';
    if (mayAddFolder) return 'Créez un sous-dossier pour le ranger par parties.';
    return 'Rien à afficher pour le moment.';
}

export interface Ancestry { items: Dossier[]; truncated: boolean }

/** Les dossiers qui contiennent celui-ci, du plus haut au plus proche ; s'arrête au premier qu'on ne peut pas lire. */
export async function ancestorsOf(parentId: string | null | undefined, read: (id: string) => Promise<Dossier>): Promise<Ancestry> {
    const items: Dossier[] = [];
    let next = parentId ?? null;
    while (next && items.length < MAX_LEVEL) {
        try {
            const parent = await read(next);
            items.unshift(parent);
            next = parent.parentId ?? null;
        } catch {
            return { items, truncated: true };
        }
    }
    return { items, truncated: false };
}
