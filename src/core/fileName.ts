/**
 * Le nom sous lequel un fichier numérisé est enregistré. Le serveur le fige à l'envoi (aucun changement ensuite) et refuse
 * les noms qui sortent de sa règle (ContentPolicy.filename) : 1 à 180 signes, ni point ni espace au début ou à la fin,
 * ni `< > : " / \ | ? *`, ni nom réservé de Windows. Ici le nom est nettoyé pour toujours passer cette règle.
 */
export const FILE_NAME_MAX = 180;
const EXTENSION = '.pdf';
const BASE_MAX = FILE_NAME_MAX - EXTENSION.length;
// ce que le serveur accepte : lettres de toutes les écritures, signes combinants, chiffres, tirets, guillemets typographiques,
// monnaies, espace et la ponctuation courante ; tout le reste devient une espace
const NOT_ALLOWED = /[^\p{L}\p{M}\p{N}\p{Pd}\p{Pi}\p{Pf}\p{Sc} _.()'’,&+[\]#@~!%=;°]/gu;
const RESERVED = /^(con|prn|aux|nul|(com|lpt)[0-9])$/i;

/** « Facture 4471 » : le texte rendu acceptable pour un nom de fichier, sans l'extension ; vide s'il ne reste ni lettre ni chiffre. */
export function cleanFileName(text: string): string {
    const base = text.normalize('NFC').trim().replace(/\.pdf$/i, '')
        .replace(/[\\/]/g, '-').replace(NOT_ALLOWED, ' ').replace(/\s+/g, ' ')
        .replace(/^[.\s]+|[.\s]+$/g, '').slice(0, BASE_MAX).replace(/[.\s]+$/g, '');
    if (!/[\p{L}\p{N}]/u.test(base)) return '';
    return RESERVED.test(base.split('.')[0]!) ? '_' + base : base;
}

/** Le nom du fichier PDF : celui que la personne a écrit, sinon le titre du document, sinon « document ». */
export function pdfFileName(title: string, custom = ''): string {
    return (cleanFileName(custom) || cleanFileName(title) || 'document') + EXTENSION;
}
