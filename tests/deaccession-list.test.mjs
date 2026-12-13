import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStep, rowTone, statusTabs } from '../.test-build/deaccessionList.js';

// La liste des dossiers de sortie de collection : pastilles d'état, repère de la ligne, ce que le dossier attend.

test('Les pastilles : « Tous », puis chaque état dans l’ordre de la vie d’un dossier, sans nombre', () => {
    const tabs = statusTabs();
    assert.deepEqual(tabs.map(t => t.value), ['', 'PROPOSEE', 'EXAMINEE', 'APPROUVEE', 'EXECUTEE', 'REFUSEE', 'ANNULEE']);
    assert.deepEqual(tabs.map(t => t.text), ['Tous', 'Proposée', 'Examinée', 'Approuvée', 'Exécutée', 'Refusée', 'Annulée']);
    assert.ok(tabs.every(t => t.count === null));
});

test('Le repère est ambre tant que le dossier attend une personne, neutre une fois exécuté, refusé ou annulé', () => {
    for (const status of ['PROPOSEE', 'EXAMINEE', 'APPROUVEE']) assert.equal(rowTone(status), 'warn', status);
    for (const status of ['EXECUTEE', 'REFUSEE', 'ANNULEE']) assert.equal(rowTone(status), undefined, status);
});

test('Un dossier ouvert dit ce qu’il attend et de qui, avec les textes de la fiche ; un dossier clos ne dit rien', () => {
    assert.match(nextStep('PROPOSEE'), /examen juridique et de provenance, par une autre personne que celle qui a proposé/);
    assert.match(nextStep('EXAMINEE'), /décision de l’autorité, qui n’a ni proposé ni examiné/);
    assert.match(nextStep('APPROUVEE'), /exécution, par une personne autre que celle qui a décidé/);
    for (const status of ['EXECUTEE', 'REFUSEE', 'ANNULEE']) assert.equal(nextStep(status), null, status);
});
