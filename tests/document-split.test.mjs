import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCode128, readCode128 } from '../.test-build/code128.js';
import { encodeQr, readQr } from '../.test-build/qrcode.js';
import { documentSeparatorDocument } from '../.test-build/codeSheets.js';
import {
    BLANK_INK, MAX_SPLIT_PAGES, SEPARATOR_CODE, analysisProblem, documentRanks, documentsLabel, documentsOf, hasSeparatorSheet, inkRatio, isBlank,
    isSeparatorCode, codeLevel, levelCovers, pagesOfDocument, proposeRoles, roleLabel, splitProblem, splitWarnings, startCodes,
} from '../.test-build/documentSplit.js';

// Découper un scan en documents : reconnaître une page blanche, proposer le rôle de chaque page, en tirer les documents.

let seed = 17122026;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const page = (width = 600, height = 800, level = 245) => ({ width, height, data: new Uint8Array(width * height).fill(level) });
/** Du texte : des lignes de petits rectangles sombres sur toute la page. */
function addText(image) {
    const { width, height, data } = image;
    for (let y = Math.floor(height * 0.1); y < height * 0.9; y += 14) {
        for (let x = Math.floor(width * 0.1); x < width * 0.9; x += 7) {
            if (rnd() > 0.85) continue;
            for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 4; dx++) data[(y + dy) * width + x + dx] = 30;
        }
    }
    return image;
}
const specks = (image, count) => {
    for (let n = 0; n < count; n++) { const x = Math.floor(rnd() * image.width), y = Math.floor(rnd() * image.height); image.data[y * image.width + x] = 20; }
    return image;
};
const fact = (number, blank = false, codes = []) => ({ number, blank, codes });

test('Une page blanche, même poussiéreuse, grisée ou jaunie, est reconnue ; une page écrite ne l’est pas', () => {
    assert.ok(isBlank(page()));
    assert.ok(isBlank(specks(page(), 300)), 'quelques grains de poussière ne sont pas de l’écriture');
    assert.ok(isBlank(page(600, 800, 170)), 'un scan grisé reste une page blanche : l’encre se mesure par rapport au fond');
    assert.ok(isBlank(page(600, 800, 215)), 'papier jauni');
    assert.ok(!isBlank(addText(page())));
    assert.ok(!isBlank(addText(page(600, 800, 170))), 'une page écrite sur fond gris reste écrite');
    assert.ok(inkRatio(addText(page())).ink > 0.02);
    assert.ok(inkRatio(page()).ink < BLANK_INK);
});

test('Une page noire (capot ouvert) n’est pas une page blanche', () => {
    assert.ok(!isBlank(page(600, 800, 20)));
    assert.ok(inkRatio(page(600, 800, 20)).background < 100);
});

test('Les marges sont ignorées : une ombre noire sur les bords ne fait pas une page écrite', () => {
    const image = page();
    for (let y = 0; y < image.height; y++) for (let x = 0; x < 20; x++) image.data[y * image.width + x] = 0;
    for (let x = 0; x < image.width; x++) for (let y = 0; y < 20; y++) image.data[y * image.width + x] = 0;
    assert.ok(isBlank(image));
});

test('Une page presque vide mais écrite (un tampon, une signature) n’est pas prise pour une page blanche', () => {
    const image = page();
    for (let y = 300; y < 360; y++) for (let x = 200; x < 400; x++) image.data[y * image.width + x] = 25;
    assert.ok(!isBlank(image));
});

test('Mode « page blanche » : la page blanche sépare, elle n’est pas gardée, les autres forment des documents', () => {
    const pages = [fact(1), fact(2), fact(3, true), fact(4), fact(5, true), fact(6), fact(7), fact(8)];
    const roles = proposeRoles(pages, 'BLANK');
    assert.deepEqual(roles, ['START', 'PAGE', 'SEPARATOR', 'START', 'SEPARATOR', 'START', 'PAGE', 'PAGE']);
    assert.deepEqual(documentsOf(roles), [[1, 2], [4], [6, 7, 8]]);
});

test('Plusieurs séparateurs de suite, ou en tête et en queue, ne font aucun document vide', () => {
    const pages = [fact(1, true), fact(2, true), fact(3), fact(4, true), fact(5, true), fact(6, true), fact(7), fact(8, true)];
    assert.deepEqual(documentsOf(proposeRoles(pages, 'BLANK')), [[3], [7]]);
    assert.deepEqual(documentsOf(proposeRoles([fact(1, true), fact(2, true)], 'BLANK')), []);
    assert.deepEqual(documentsOf([]), []);
});

test('Mode « feuille séparatrice » : seule la feuille SNAE sépare, une page blanche reste une page du document', () => {
    const pages = [fact(1), fact(2, true), fact(3), fact(4, false, [SEPARATOR_CODE]), fact(5), fact(6)];
    const roles = proposeRoles(pages, 'SHEET');
    assert.deepEqual(roles, ['START', 'PAGE', 'PAGE', 'SEPARATOR', 'START', 'PAGE']);
    assert.deepEqual(documentsOf(roles), [[1, 2, 3], [5, 6]]);
});

test('Mode « les deux » : la page blanche et la feuille séparent', () => {
    const pages = [fact(1), fact(2, true), fact(3), fact(4, false, [' snae:s:doc ']), fact(5)];
    assert.deepEqual(documentsOf(proposeRoles(pages, 'BOTH')), [[1], [3], [5]]);
});

test('Mode « code-barres » : une page qui porte un code ouvre un document et reste gardée ; la feuille SNAE n’en est pas un', () => {
    const pages = [fact(1), fact(2, false, ['DOSSIER-0042']), fact(3), fact(4, false, ['DOSSIER-0043']), fact(5, false, [SEPARATOR_CODE]), fact(6)];
    const roles = proposeRoles(pages, 'CODE');
    assert.deepEqual(roles, ['START', 'START', 'PAGE', 'START', 'PAGE', 'PAGE']);
    assert.deepEqual(documentsOf(roles), [[1], [2, 3], [4, 5, 6]]);
    assert.deepEqual(startCodes(pages[4]), []);
    assert.ok(hasSeparatorSheet(pages[4]));
    assert.ok(!hasSeparatorSheet(pages[1]));
});

test('Les rôles corrigés à la main font foi : début, séparateur, page non gardée qui ne coupe pas', () => {
    assert.deepEqual(documentsOf(['START', 'PAGE', 'START', 'PAGE']), [[1, 2], [3, 4]]);
    assert.deepEqual(documentsOf(['PAGE', 'PAGE', 'PAGE']), [[1, 2, 3]], 'sans début marqué, le premier document s’ouvre tout seul');
    assert.deepEqual(documentsOf(['START', 'REMOVED', 'PAGE', 'SEPARATOR', 'PAGE']), [[1, 3], [5]], 'une page non gardée ne coupe pas le document');
    assert.deepEqual(documentsOf(['START', 'SEPARATOR', 'PAGE']), [[1], [3]], 'une page qui suit un séparateur ouvre un document');
    assert.deepEqual(documentRanks(['START', 'REMOVED', 'PAGE', 'SEPARATOR', 'START']), [1, 0, 1, 0, 2]);
});

test('Chaque page gardée appartient à un seul document, dans l’ordre du scan, et les pages gardées sont toutes comptées', () => {
    for (let round = 0; round < 200; round++) {
        const count = 1 + Math.floor(rnd() * 40);
        const roles = Array.from({ length: count }, () => ['PAGE', 'START', 'SEPARATOR', 'REMOVED'][Math.floor(rnd() * 4)]);
        const documents = documentsOf(roles);
        const flat = documents.flat();
        assert.deepEqual(flat, [...flat].sort((a, b) => a - b), 'ordre du scan');
        assert.equal(new Set(flat).size, flat.length, 'aucune page deux fois');
        assert.equal(flat.length, roles.filter(role => role === 'PAGE' || role === 'START').length, 'toutes les pages gardées');
        assert.ok(documents.every(pages => pages.length > 0), 'aucun document vide');
    }
});

test('Le découpage n’a lieu qu’avec deux documents au moins, et pas plus que la série ne peut en recevoir', () => {
    assert.match(splitProblem([], 30), /un seul document/);
    assert.match(splitProblem([[1, 2]], 30), /un seul document/);
    assert.equal(splitProblem([[1], [2]], 30), null);
    const many = Array.from({ length: 30 }, (_, index) => [index + 1]);
    assert.equal(splitProblem(many, 30), null);
    assert.match(splitProblem([...many, [99]], 30), /ne peut recevoir que 30 documents/);
    assert.match(splitProblem([[1], [2], [3]], 2), /ne peut recevoir que 2 documents/);
});

test('Un scan de plus de 300 pages n’est pas analysé', () => {
    assert.equal(analysisProblem(MAX_SPLIT_PAGES), null);
    assert.match(analysisProblem(MAX_SPLIT_PAGES + 1), /plus de 300 pages/);
});

test('Les avertissements disent ce qui cloche : recto-verso, rien reconnu, rien gardé', () => {
    const versos = [fact(1), fact(2, true), fact(3), fact(4, true), fact(5), fact(6, true), fact(7, true), fact(8, true)];
    assert.match(splitWarnings(versos, 'BLANK', proposeRoles(versos, 'BLANK'))[0], /recto-verso/);
    const plain = [fact(1), fact(2), fact(3)];
    assert.match(splitWarnings(plain, 'BLANK', proposeRoles(plain, 'BLANK'))[0], /Aucune page blanche/);
    assert.match(splitWarnings(plain, 'SHEET', proposeRoles(plain, 'SHEET'))[0], /Aucune feuille séparatrice/);
    assert.match(splitWarnings(plain, 'CODE', proposeRoles(plain, 'CODE'))[0], /Aucun code-barres/);
    const nothing = [fact(1, true), fact(2, true)];
    assert.ok(splitWarnings(nothing, 'BLANK', proposeRoles(nothing, 'BLANK')).some(text => /Aucune page n’est gardée/.test(text)));
    const fine = [fact(1), fact(2), fact(3, true), fact(4), fact(5)];
    assert.deepEqual(splitWarnings(fine, 'BLANK', proposeRoles(fine, 'BLANK')), []);
});

test('Les libellés et les accords sont ceux que la personne lit', () => {
    assert.equal(pagesOfDocument([4]), 'page 4');
    assert.equal(pagesOfDocument([1, 2, 3]), 'pages 1-3');
    assert.equal(pagesOfDocument([2, 5]), 'pages 2, 5');
    assert.equal(documentsLabel(1), '1 document');
    assert.equal(documentsLabel(3), '3 documents');
    assert.equal(roleLabel('SEPARATOR'), 'Séparateur (non gardée)');
    assert.equal(roleLabel('REMOVED'), 'Non gardée');
    assert.deepEqual(['BLANK', 'SHEET', 'BOTH', 'CODE'].map(codeLevel), ['NONE', 'OURS', 'OURS', 'ALL']);
    assert.ok(levelCovers('ALL', 'OURS') && levelCovers('OURS', 'OURS') && levelCovers('OURS', 'NONE') && levelCovers('NONE', 'NONE'));
    assert.ok(!levelCovers('NONE', 'OURS') && !levelCovers('OURS', 'ALL'));
    assert.ok(isSeparatorCode('SNAE:S:DOC') && isSeparatorCode(' snae:s:doc\n') && !isSeparatorCode('SNAE:E:2F6A1C3E-8B7D-4C2A-9E51-0A7B3C9D4E12'));
});

test('La feuille séparatrice porte un QR et un Code 128 que le lecteur interne relit, et ne désigne aucun élément ni lot', () => {
    const html = documentSeparatorDocument();
    assert.equal((html.match(/<svg /g) ?? []).length, 2);
    assert.equal((html.match(/<p class="code">SNAE:S:DOC<\/p>/g) ?? []).length, 2, 'le code est écrit en clair sous chaque dessin');
    assert.match(html, /NOUVEAU DOCUMENT/);
    // le code 128 : les modules, posés sur une page grise, sont relus
    const modules = encodeCode128(SEPARATOR_CODE);
    const scale = 3, width = (modules.length + 40) * scale, height = 200;
    const image = page(width, height, 250);
    modules.forEach((on, index) => {
        if (!on) return;
        for (let y = 40; y < 160; y++) for (let x = 0; x < scale; x++) image.data[y * width + (index + 20) * scale + x] = 15;
    });
    assert.deepEqual(readCode128(image), [SEPARATOR_CODE]);
    // le QR aussi
    const matrix = encodeQr(SEPARATOR_CODE, 'M');
    const cell = 6, quiet = 4, side = (matrix.length + quiet * 2) * cell;
    const qr = page(side, side, 250);
    matrix.forEach((row, r) => row.forEach((on, c) => {
        if (!on) return;
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) qr.data[((r + quiet) * cell + y) * side + (c + quiet) * cell + x] = 15;
    }));
    assert.deepEqual(readQr(qr), [SEPARATOR_CODE]);
});
