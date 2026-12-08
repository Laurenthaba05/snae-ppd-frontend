import test from 'node:test';
import assert from 'node:assert/strict';
import { documentPath, filledBaskets, waitingCount } from '../.test-build/myWork.js';

const basket = (code, total) => ({ code, total, items: [] });

test('Les listes vides et les codes inconnus ne sont pas montrés ; les presque finis passent devant', () => {
    const work = { baskets: [basket('FICHIER_A_AJOUTER', 3), basket('PLUS_TARD', 9), basket('FICHIER_A_VALIDER', 0), basket('A_TERMINER', 2)] };
    assert.deepEqual(filledBaskets(work).map(b => b.code), ['A_TERMINER', 'FICHIER_A_AJOUTER']);
    assert.equal(waitingCount(work), 5);
});

test('La fiche s’ouvre sur les fichiers seulement quand il faut y agir', () => {
    assert.equal(documentPath('abc', false), '/app/documents/abc');
    assert.equal(documentPath('abc', true), '/app/documents/abc?onglet=fichiers');
});
