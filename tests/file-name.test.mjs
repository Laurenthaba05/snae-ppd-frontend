import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanFileName, pdfFileName, FILE_NAME_MAX } from '../.test-build/fileName.js';

// Le nom d'un fichier numérisé : toujours accepté par le serveur (ContentPolicy.filename), toujours en .pdf.

const SERVER_NAME = /^[\p{L}\p{M}\p{N}\p{Pd}\p{Pi}\p{Pf}\p{Sc} _.()'’,&+[\]#@~!%=;°]+$/u;
const accepted = name => {
    const stem = name.split('.')[0].toUpperCase();
    return name.length >= 1 && name.length <= FILE_NAME_MAX && !name.startsWith('.') && !name.endsWith('.') && name === name.trim()
        && name === name.normalize('NFC') && SERVER_NAME.test(name)
        && !['CON', 'PRN', 'AUX', 'NUL'].includes(stem) && !/^(COM|LPT)[0-9]$/.test(stem);
};

test('Le nom reprend le titre ; les séparateurs de chemin deviennent des tirets, les signes interdits des espaces', () => {
    assert.equal(pdfFileName('Facture 4471'), 'Facture 4471.pdf');
    assert.equal(pdfFileName('Contrat (2/3)'), 'Contrat (2-3).pdf');
    assert.equal(pdfFileName('Marché n° 4471/2026 : « Achat » ?'), 'Marché n° 4471-2026 « Achat ».pdf');
    assert.equal(pdfFileName('Reçu "mars" <final>*'), 'Reçu mars final.pdf');
});

test('Le nom écrit par la personne passe avant le titre, avec ou sans .pdf, et le .pdf n’est jamais doublé', () => {
    assert.equal(pdfFileName('Titre du document', 'Facture 4471'), 'Facture 4471.pdf');
    assert.equal(pdfFileName('Titre du document', 'Facture 4471.PDF'), 'Facture 4471.pdf');
    assert.equal(pdfFileName('Titre du document', '   '), 'Titre du document.pdf', 'un nom vide reprend le titre');
    assert.equal(pdfFileName('', ''), 'document.pdf');
    assert.equal(pdfFileName('///', '???'), 'document.pdf', 'rien de valable : « document »');
});

test('Pas de point ni d’espace aux bords, pas de nom réservé de Windows, texte accentué normalisé', () => {
    assert.equal(cleanFileName('  ..Plan.  '), 'Plan');
    assert.equal(cleanFileName('CON'), '_CON');
    assert.equal(cleanFileName('com1.v2'), '_com1.v2');
    assert.equal(cleanFileName('LPT9'), '_LPT9');
    assert.equal(cleanFileName('Conseil'), 'Conseil');
    assert.equal(cleanFileName('Café'), 'Café', 'e + accent devient é (NFC)');
});

test('Un très long titre est coupé : le nom complet reste dans les 180 signes du serveur', () => {
    const name = pdfFileName('A'.repeat(600));
    assert.ok(name.length <= FILE_NAME_MAX);
    assert.ok(name.endsWith('.pdf'));
    assert.ok(accepted(pdfFileName('mot '.repeat(100))));
    assert.ok(accepted(pdfFileName('x'.repeat(176) + ' .')), 'la coupure ne laisse pas d’espace avant l’extension');
});

test('Quel que soit le texte, le nom produit est accepté par la règle du serveur', () => {
    const pieces = ['a', 'Z', 'é', 'ñ', 'ߏ', ' ', '  ', '.', '..', '/', '\\', ':', '*', '?', '"', '<', '>', '|', '\u0000', '​', '‮',
        '(', ')', '#', '’', '«', '»', '—', '€', '°', '1', '9', 'CON', 'nul', 'COM3', 'lpt0', '.pdf', '.PDF', '\n', '\t', '😀',
        '{', '}', '^', '$'];
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    for (let i = 0; i < 3000; i++) {
        const text = Array.from({ length: 1 + (next() % 12) }, () => pieces[next() % pieces.length]).join('');
        const custom = next() % 3 === 0 ? Array.from({ length: next() % 6 }, () => pieces[next() % pieces.length]).join('') : '';
        const name = pdfFileName(text, custom);
        assert.ok(accepted(name), JSON.stringify({ text, custom, name }));
        assert.ok(name.endsWith('.pdf'));
    }
});
