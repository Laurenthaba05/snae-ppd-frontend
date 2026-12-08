// Les règles de lisibilité du code (docs/CONVENTIONS-DE-CODE.md), tenues « à cliquet » : le code déjà écrit garde ses écarts, recensés
// fichier par fichier, mais aucun fichier ne peut en gagner et un fichier neuf n'en a aucun.
// Après avoir corrigé des écarts, resserrer le recensement : SNAE_CONVENTIONS_UPDATE=1 node --test tests/conventions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const MAX_LINE = 140;
const SOURCES = fileURLToPath(new URL('../src/', import.meta.url));
const INVENTORY = fileURLToPath(new URL('./fixtures/conventions-ecarts.tsv', import.meta.url));
// les catalogues de traduction portent une phrase par ligne
const CATALOGUES = new Set(['core/i18n.ts', 'core/i18nScreens.ts']);

function sourceFiles(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return /\.tsx?$/.test(entry.name) ? [path] : [];
    });
}

function untypedValues(path, text) {
    const kind = path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    let count = 0;
    const visit = node => {
        if (node.kind === ts.SyntaxKind.AnyKeyword) count += 1;
        ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, kind));
    return count;
}

function measure() {
    const gaps = new Map();
    for (const path of sourceFiles(SOURCES)) {
        const name = relative(SOURCES, path).replaceAll('\\', '/');
        if (CATALOGUES.has(name)) continue;
        const text = readFileSync(path, 'utf8');
        const longLines = text.split(/\r?\n/).filter(line => line.length > MAX_LINE).length;
        const untyped = untypedValues(path, text);
        if (longLines || untyped) gaps.set(name, { longLines, untyped });
    }
    return gaps;
}

function write(gaps) {
    const header = `# Écarts déjà présents : fichier, lignes de plus de ${MAX_LINE} caractères, « any ». Ne fait que diminuer.\n`;
    const body = [...gaps].sort(([a], [b]) => a.localeCompare(b))
        .map(([name, gap]) => `${name}\t${gap.longLines}\t${gap.untyped}\n`).join('');
    writeFileSync(INVENTORY, header + body);
}

function read() {
    return new Map(readFileSync(INVENTORY, 'utf8').split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
        const [name, longLines, untyped] = line.split('\t');
        return [name, { longLines: Number(longLines), untyped: Number(untyped) }];
    }));
}

test('Aucun fichier ne gagne de ligne trop longue ni de valeur non typée', () => {
    const current = measure();
    if (process.env.SNAE_CONVENTIONS_UPDATE === '1') write(current);
    const allowed = read();
    const worse = [...current].flatMap(([name, now]) => {
        const before = allowed.get(name) ?? { longLines: 0, untyped: 0 };
        const problems = [];
        if (now.longLines > before.longLines) {
            problems.push(`lignes de plus de ${MAX_LINE} caractères : ${now.longLines} (au plus ${before.longLines})`);
        }
        if (now.untyped > before.untyped) problems.push(`« any » : ${now.untyped} (au plus ${before.untyped})`);
        return problems.length ? [`${name} — ${problems.join(' ; ')}`] : [];
    });
    assert.deepEqual(worse, [], 'voir docs/CONVENTIONS-DE-CODE.md');
});
