import { loopedLines, parentFirst } from './hierarchy.js';
import { fold } from './institutionImport.js';
import { buildXlsx, type Table } from './spreadsheet.js';

/** Lire un plan de classement dans un tableur : ce qui sera créé, ce qui existe déjà, ce qui ne peut pas l'être et pourquoi. */

export const MAX_PLAN_ROWS = 2000;
export const PLAN_HEADERS = ['Code', 'Intitulé', 'Code du parent', 'Type', 'Description', 'Ordre'] as const;
export const DEFAULT_NODE_TYPE = 'RUBRIQUE';

type Column = 'code' | 'libelle' | 'parent' | 'type' | 'description' | 'ordre';
const ALIASES: Record<Column, string[]> = {
    code: ['code', 'cote', 'code de la rubrique', 'indice'],
    libelle: ['intitule', 'libelle', 'nom', 'designation', 'titre'],
    parent: ['code du parent', 'code parent', 'parent', 'rattache a', 'rubrique parente'],
    type: ['type', 'type de noeud', 'niveau', 'nature'],
    description: ['description', 'observation', 'observations', 'contenu'],
    ordre: ['ordre', 'rang', 'position']
};

export interface KnownNode { id: string; libelle: string }
/** Les codes déjà pris, en majuscules : ceux du périmètre importé, et ceux (nationaux) qui peuvent aussi servir de parent. */
export interface KnownPlan { same: ReadonlyMap<string, KnownNode>; inherited: ReadonlyMap<string, KnownNode> }

export interface PlanBody {
    code: string; libelle: string; typeNoeud: string; description: string | null; ordre: number | null;
}
export type PlanParent = { kind: 'existing'; id: string; code: string } | { kind: 'file'; line: number; code: string };
export interface PlanRow {
    /** Numéro de ligne dans le fichier (1 = en-têtes). */
    line: number;
    code: string; libelle: string; parentCode: string; type: string; description: string; ordre: string;
    status: 'create' | 'present' | 'error';
    body: PlanBody | null;
    parent: PlanParent | null;
    messages: string[];
}
export interface ParsedPlan { rows: PlanRow[]; order: number[]; fatal: string | null }

const fatal = (message: string): ParsedPlan => ({ rows: [], order: [], fatal: message });
const key = (code: string) => code.trim().toLocaleUpperCase('fr');

export function parsePlanTable(table: Table, known: KnownPlan): ParsedPlan {
    const header = table[0] ?? [];
    const column = (name: Column) => header.findIndex(cell => ALIASES[name].includes(fold(cell)));
    const at = {
        code: column('code'), libelle: column('libelle'), parent: column('parent'),
        type: column('type'), description: column('description'), ordre: column('ordre')
    };
    if (at.code < 0 || at.libelle < 0) {
        return fatal('Colonnes obligatoires introuvables en première ligne : Code, Intitulé. Utilisez le modèle Excel fourni.');
    }
    const data = table.slice(1).map((cells, index) => ({ cells, line: index + 2 })).filter(row => row.cells.some(cell => cell !== ''));
    if (!data.length) return fatal('Le fichier ne contient aucune rubrique (seulement la ligne d’en-têtes).');
    if (data.length > MAX_PLAN_ROWS) {
        return fatal(`Le fichier contient ${data.length} lignes : l’import est limité à ${MAX_PLAN_ROWS} rubriques à la fois.`);
    }
    const lineOfCode = new Map<string, number>();
    const rows = data.map(({ cells, line }) => {
        const read = (index: number) => (index >= 0 ? cells[index] ?? '' : '').trim();
        const row: PlanRow = {
            line, code: read(at.code), libelle: read(at.libelle), parentCode: read(at.parent), type: read(at.type),
            description: read(at.description), ordre: read(at.ordre), status: 'create', body: null, parent: null, messages: []
        };
        checkValues(row);
        checkCode(row, lineOfCode, known);
        return row;
    });
    attachParents(rows, lineOfCode, known);
    const parents = new Map(rows.map(row => [row.line, row.parent?.kind === 'file' ? row.parent.line : null]));
    const looped = loopedLines(parents);
    for (const row of rows) {
        if (looped.has(row.line)) reject(row, 'Boucle : cette rubrique est rangée sous elle-même dans le fichier.');
    }
    rejectOrphans(rows);
    for (const row of rows) if (row.status === 'create') row.body = bodyOf(row);
    return { rows, order: parentFirst(rows.filter(row => row.body).map(row => row.line), parents), fatal: null };
}

function reject(row: PlanRow, message: string) {
    row.status = 'error';
    row.messages.push(message);
}

function checkValues(row: PlanRow) {
    if (!row.code) reject(row, 'Code manquant.');
    else if (row.code.length > 100) reject(row, 'Code trop long (100 caractères max).');
    if (!row.libelle) reject(row, 'Intitulé manquant.');
    else if (row.libelle.length > 500) reject(row, 'Intitulé trop long (500 caractères max).');
    if (row.type.length > 40) reject(row, 'Type trop long (40 caractères max).');
    if (row.ordre && !/^\d{1,6}$/.test(row.ordre)) reject(row, 'L’ordre doit être un nombre entier.');
}

function checkCode(row: PlanRow, lineOfCode: Map<string, number>, known: KnownPlan) {
    if (!row.code) return;
    const first = lineOfCode.get(key(row.code));
    if (first !== undefined) {
        reject(row, `Code déjà utilisé à la ligne ${first}.`);
        return;
    }
    lineOfCode.set(key(row.code), row.line);
    const present = known.same.get(key(row.code));
    if (!present || row.status === 'error') return;
    row.status = 'present';
    row.messages.push(present.libelle === row.libelle
        ? 'Déjà dans le plan : rien à faire.'
        : `Déjà dans le plan sous l’intitulé « ${present.libelle} » : non modifiée.`);
}

function attachParents(rows: PlanRow[], lineOfCode: ReadonlyMap<string, number>, known: KnownPlan) {
    for (const row of rows) {
        if (!row.parentCode || row.status === 'present') continue;
        const wanted = key(row.parentCode);
        if (wanted === key(row.code)) {
            reject(row, 'Une rubrique ne peut pas être son propre parent.');
            continue;
        }
        const existing = known.same.get(wanted) ?? known.inherited.get(wanted);
        const line = lineOfCode.get(wanted);
        if (existing) row.parent = { kind: 'existing', id: existing.id, code: row.parentCode };
        else if (line !== undefined) row.parent = { kind: 'file', line, code: row.parentCode };
        else reject(row, `Parent introuvable : « ${row.parentCode} » n’est ni dans le plan ni dans le fichier.`);
    }
}

/** Un parent écarté rend ses rubriques impossibles à créer : on le dit, de proche en proche. */
function rejectOrphans(rows: PlanRow[]) {
    const byLine = new Map(rows.map(row => [row.line, row]));
    for (let changed = true; changed;) {
        changed = false;
        for (const row of rows) {
            if (row.status !== 'create' || row.parent?.kind !== 'file') continue;
            if (byLine.get(row.parent.line)?.status === 'error') {
                const parent = `Le parent « ${row.parent.code} » (ligne ${row.parent.line})`;
                reject(row, `${parent} est écarté : cette rubrique ne peut pas être créée.`);
                changed = true;
            }
        }
    }
}

function bodyOf(row: PlanRow): PlanBody {
    return {
        code: row.code,
        libelle: row.libelle,
        typeNoeud: row.type || DEFAULT_NODE_TYPE,
        description: row.description || null,
        ordre: row.ordre ? Number(row.ordre) : null
    };
}

/** Modèle Excel : feuille « Plan » vide et feuille d'instructions. */
export function planTemplate(): Uint8Array {
    return buildXlsx([
        { name: 'Plan', rows: [[...PLAN_HEADERS]], widths: [16, 60, 18, 18, 60, 8] },
        {
            name: 'Instructions', header: false, widths: [24, 90], rows: [
                [
                    'Import d’un plan de classement',
                    'Une rubrique par ligne dans la feuille « Plan », puis enregistrez en .xlsx et importez.'
                ],
                ['Code *', 'Obligatoire et unique (100 caractères max). Exemple : 1.2 ou RH-03.'],
                ['Intitulé *', 'Obligatoire (500 caractères max).'],
                ['Code du parent', 'Facultatif : une rubrique déjà dans le plan ou une autre ligne du fichier, dans n’importe quel ordre.'],
                ['Type', `Facultatif (40 caractères max). À défaut : ${DEFAULT_NODE_TYPE}. Exemple : SERIE, SOUS-SERIE.`],
                ['Description, Ordre', 'Facultatifs. L’ordre est un nombre qui range les rubriques de même niveau.'],
                ['Limites', `${MAX_PLAN_ROWS} rubriques et 2 Mo par fichier. Une rubrique dont le code existe déjà n’est pas modifiée.`]
            ]
        }
    ]);
}
