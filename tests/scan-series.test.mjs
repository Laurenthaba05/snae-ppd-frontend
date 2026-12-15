import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_SCANS, MAX_SERIES_BYTES, addProblem, commonTitleNeeded, documentPlan, eachDocumentNote, filingProblem, finishLabel, moveEntry, numberedReference,
    numberedTitle, oneDocumentLabel, pagesLabel, removeEntry, runOutcome, scanName, seriesKey, seriesSummary, seriesTotals, titleHint,
} from '../.test-build/scanSeries.js';

// La série de scans : l'ordre de la liste, les limites, les deux façons de ranger, les titres et les références.

const scan = (id, pages = 1, bytes = 100) => ({ id, pages, bytes });

test('Le total compte les scans, les pages et les octets ; le résumé accorde les mots', () => {
    assert.deepEqual(seriesTotals([scan('a', 2, 10), scan('b', 3, 20)]), { scans: 2, pages: 5, bytes: 30 });
    assert.equal(seriesSummary([scan('a', 2), scan('b', 3)]), '2 scans · 5 pages');
    assert.equal(seriesSummary([scan('a', 1)]), '1 scan · 1 page');
    assert.equal(pagesLabel(1), '1 page');
    assert.equal(pagesLabel(12), '12 pages');
});

test('Monter et descendre ne déplacent que d’un cran et jamais hors de la liste ; retirer garde l’ordre', () => {
    const list = [scan('a'), scan('b'), scan('c')];
    assert.deepEqual(moveEntry(list, 1, -1).map(s => s.id), ['b', 'a', 'c']);
    assert.deepEqual(moveEntry(list, 1, 1).map(s => s.id), ['a', 'c', 'b']);
    assert.deepEqual(moveEntry(list, 0, -1).map(s => s.id), ['a', 'b', 'c']);
    assert.deepEqual(moveEntry(list, 2, 1).map(s => s.id), ['a', 'b', 'c']);
    assert.deepEqual(moveEntry(list, 7, -1).map(s => s.id), ['a', 'b', 'c']);
    assert.deepEqual(removeEntry(list, 'b').map(s => s.id), ['a', 'c']);
    assert.equal(scanName(3), 'Scan 3');
    assert.deepEqual(list.map(s => s.id), ['a', 'b', 'c'], 'la liste d’origine n’est pas modifiée');
});

test('Un scan déjà présent, trop de scans ou trop d’octets : l’ajout est refusé avec la raison', () => {
    assert.equal(addProblem([scan('a')], { id: 'b', bytes: 5 }), null);
    assert.match(addProblem([scan('a')], { id: 'a', bytes: 5 }), /déjà dans la série/);
    const full = Array.from({ length: MAX_SCANS }, (_, index) => scan('s' + index));
    assert.match(addProblem(full, { id: 'x', bytes: 1 }), /30 scans/);
    assert.match(addProblem([scan('a', 1, MAX_SERIES_BYTES - 10)], { id: 'b', bytes: 11 }), /200 Mio/);
    assert.equal(addProblem([scan('a', 1, MAX_SERIES_BYTES - 10)], { id: 'b', bytes: 10 }), null);
});

test('Un seul document réunit tous les scans ; un document par scan les numérote et garde l’ordre', () => {
    assert.deepEqual(documentPlan('ONE', 3, 'Contrat'), [{ scans: [0, 1, 2], title: 'Contrat' }]);
    assert.deepEqual(documentPlan('EACH', 3, 'Contrat'), [
        { scans: [0], title: 'Contrat (1/3)' }, { scans: [1], title: 'Contrat (2/3)' }, { scans: [2], title: 'Contrat (3/3)' }]);
    assert.deepEqual(documentPlan('EACH', 1, 'Contrat'), [{ scans: [0], title: 'Contrat' }],
        'un seul scan : un seul document, sans numéro');
});

test('Un titre écrit pour un scan remplace le titre numéroté ; un champ vide reprend le titre commun', () => {
    assert.deepEqual(documentPlan('EACH', 3, 'Contrat', ['Annexe financière', '  ', 'Avenant 2']), [
        { scans: [0], title: 'Annexe financière' }, { scans: [1], title: 'Contrat (2/3)' }, { scans: [2], title: 'Avenant 2' }]);
    assert.equal(documentPlan('EACH', 2, '', ['x'.repeat(600), 'y'])[0].title.length, 500, 'le titre propre reste dans sa limite');
    assert.deepEqual(documentPlan('ONE', 3, 'Contrat', ['Annexe', 'B', 'C']), [{ scans: [0, 1, 2], title: 'Contrat' }],
        'un seul document : les titres propres ne comptent pas');
});

test('Le titre commun n’est exigé que si un document doit le reprendre', () => {
    assert.equal(commonTitleNeeded('ONE', 3, ['a', 'b', 'c']), true);
    assert.equal(commonTitleNeeded('EACH', 1, ['a']), true);
    assert.equal(commonTitleNeeded('EACH', 3, ['a', 'b', '']), true);
    assert.equal(commonTitleNeeded('EACH', 3, ['a', 'b']), true, 'un scan sans titre propre : le titre commun sert');
    assert.equal(commonTitleNeeded('EACH', 3, ['a', ' b ', 'c']), false);
});

test('Le champ d’un scan montre le titre que le document recevra', () => {
    assert.equal(titleHint('Contrat', 1, 3), 'Contrat (2/3)');
    assert.equal(titleHint('  ', 0, 3), 'Titre du document 1');
});

test('Les titres et les références numérotés restent dans leurs limites', () => {
    assert.equal(numberedTitle('A'.repeat(500), 2, 12).length, 500);
    assert.ok(numberedTitle('A'.repeat(500), 2, 12).endsWith(' (2/12)'));
    assert.equal(numberedReference('REF-1', 2), 'REF-1-2');
    assert.equal(numberedReference('R'.repeat(150), 12).length, 150);
});

test('La clé de dépôt d’un scan seul reste celle du scan ; celle d’une série est à elle', () => {
    assert.equal(seriesKey([scan('abc')], 'serie-1'), 'scanner:abc');
    assert.equal(seriesKey([scan('abc'), scan('def')], 'serie-1'), 'scanner:serie-1');
    assert.equal(seriesKey([scan('def'), scan('abc')], 'serie-1'), 'scanner:serie-1', 'changer l’ordre ne change pas la clé');
});

test('Un document par scan demande un dossier ; un seul document n’en demande pas', () => {
    assert.match(filingProblem({ count: 3, mode: 'EACH', dossierId: '' }), /Choisissez le dossier/);
    assert.equal(filingProblem({ count: 3, mode: 'EACH', dossierId: 'd' }), null);
    assert.equal(filingProblem({ count: 3, mode: 'ONE', dossierId: '' }), null);
    assert.equal(filingProblem({ count: 1, mode: 'EACH', dossierId: '' }), null, 'un seul scan : rien à réunir');
    assert.match(filingProblem({ count: 0, mode: 'ONE', dossierId: '' }), /Ajoutez d’abord un scan/);
});

test('Les phrases de rangement et de fin accordent les mots avec les nombres', () => {
    assert.equal(oneDocumentLabel(5), 'Un seul document de 5 pages');
    assert.equal(oneDocumentLabel(1), 'Un seul document de 1 page');
    assert.equal(eachDocumentNote(3), '3 documents, tous rangés dans le même dossier.');
    assert.equal(runOutcome(1, 1), 'Le document est ajouté.');
    assert.equal(runOutcome(3, 3), 'Les 3 documents sont ajoutés.');
    assert.equal(runOutcome(2, 3), '2 documents sur 3 ont été ajoutés.');
    assert.equal(runOutcome(1, 3), '1 document sur 3 a été ajouté.');
    assert.equal(runOutcome(0, 3), 'Aucun document n’a été ajouté.');
    assert.equal(finishLabel(1), 'Terminer');
    assert.equal(finishLabel(3), 'Terminer les 3 documents');
});
