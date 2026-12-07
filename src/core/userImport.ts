/** L'ajout de comptes en masse : le modèle à remplir et la mise au propre du fichier avant envoi. Les règles (droits, doublons, rôles) sont celles du serveur. */
import { buildXlsx, type Table } from './spreadsheet.js';

/** Un rôle que la personne connectée peut donner par import. */
export interface ImportableRole { code: string; name: string; scope: 'INSTITUTION' | 'DEPARTEMENT' }

export const MAX_USERS = 200;
const COLUMNS = ['Prénom', 'Nom', 'Courriel', 'Direction', 'Rôle'];
const ALIASES: Record<string, string> = { email: 'courriel', e_mail: 'courriel', mail: 'courriel', departement: 'direction' };
const KNOWN: Record<string, string> = { prenom: 'Prénom', nom: 'Nom', courriel: 'Courriel', direction: 'Direction', role: 'Rôle', identifiant_connexion: 'Identifiant connexion' };
const REQUIRED = ['prenom', 'nom', 'courriel', 'role'];

const normalized = (header: string) => {
    const key = header.trim().normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[\s-]+/g, '_');
    return ALIASES[key] ?? key;
};

export function userTemplate(roles: ImportableRole[], departments: { code: string; nom: string }[], withSubject: boolean): Uint8Array {
    const columns = withSubject ? [...COLUMNS, KNOWN.identifiant_connexion!] : COLUMNS;
    // la liste déroulante d'Excel est limitée à 255 caractères et séparée par des virgules ; deux rôles de même nom se distinguent par leur code
    const names = roles.map(role => role.name);
    const choices = new Set(names).size === names.length ? names : roles.map(role => role.code);
    const listable = choices.length > 0 && choices.every(value => !/[",]/.test(value)) && choices.join(',').length <= 255;
    return buildXlsx([
        { name: 'Donnees', rows: [columns], widths: [18, 18, 34, 14, 40, 30].slice(0, columns.length), ...(listable ? { list: { column: 4, values: choices, rows: MAX_USERS } } : {}) },
        { name: 'Roles possibles', widths: [40, 34, 60], rows: [['Rôle à écrire', 'Ou son code', 'Colonne Direction'],
            ...roles.map(role => [role.name, role.code, role.scope === 'DEPARTEMENT' ? 'À remplir : rôle exercé dans une direction' : 'À laisser vide : rôle pour toute l’institution'])] },
        { name: 'Directions', widths: [20, 60], rows: [['Code à écrire', 'Nom de la direction'], ...departments.map(d => [d.code, d.nom])] }
    ]);
}

const quote = (cell: string) => '"' + cell.replace(/"/g, '""') + '"';

/**
 * Le tableau lu dans le classeur, réécrit en texte simple : Excel transforme les adresses en liens, que le serveur refuse dans un classeur.
 * Les numéros de ligne restent ceux du fichier, pour que les erreurs se retrouvent.
 */
export function prepareUserFile(table: Table): { csv: string; count: number } {
    const header = table[0];
    if (!header || table.length < 2) throw new Error('Le fichier ne contient aucune personne : remplissez une ligne par compte sous les titres de colonnes.');
    let width = header.length;
    while (width > 0 && !header[width - 1]) width--;
    const keys = header.slice(0, width).map(normalized);
    const unknown = header.slice(0, width).find((_, i) => !KNOWN[keys[i]!]);
    if (unknown !== undefined) throw new Error('Colonne non reconnue : « ' + unknown + ' ». Utilisez les colonnes du modèle.');
    if (new Set(keys).size !== keys.length) throw new Error('Une colonne est répétée : gardez-en une seule.');
    const missing = REQUIRED.filter(key => !keys.includes(key)).map(key => KNOWN[key]);
    if (missing.length) throw new Error('Colonnes manquantes : ' + missing.join(', ') + '.');
    const rows = table.slice(1);
    if (rows.length > MAX_USERS) throw new Error(`Un fichier contient au plus ${MAX_USERS} personnes : découpez-le.`);
    const lines = rows.map((row, index) => {
        if (row.every(cell => !cell)) throw new Error(`La ligne ${index + 2} est vide : supprimez-la.`);
        if (row.slice(width).some(Boolean)) throw new Error(`La ligne ${index + 2} dépasse les colonnes du modèle.`);
        return keys.map((_, i) => quote(row[i] ?? '')).join(';');
    });
    return { csv: [keys.map((key, i) => quote(KNOWN[key] ?? header[i]!)).join(';'), ...lines].join('\r\n'), count: rows.length };
}
