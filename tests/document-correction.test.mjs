import test from 'node:test';
import assert from 'node:assert/strict';
import {
    changedFields, correctionBody, correctionFieldText, draftOf, entryCancelled, historyValue, lockOf, loweringForbidden
} from '../.test-build/documentCorrection.js';

const document = {
    reference: 'DOC-1', title: 'Arrêté', documentDate: '2026-03-01', typeDocumentId: 't1', departmentId: 'd1', dossierId: null,
    classificationNodeId: null, confidentiality: 'INTERNE', versionLock: 4, businessStatus: 'CLOS'
};

test('Sans changement, il n’y a rien à enregistrer ; un espace en plus n’est pas un changement', () => {
    assert.deepEqual(changedFields(document, draftOf(document)), []);
    assert.deepEqual(changedFields(document, { ...draftOf(document), title: ' Arrêté ' }), []);
    assert.deepEqual(changedFields(document, { ...draftOf(document), title: 'Décret', dossierId: 'x' }), ['TITLE', 'DOSSIER']);
});

test('La demande porte toutes les informations ; « aucun » s’envoie comme absent', () => {
    const body = correctionBody(document, { ...draftOf(document), departmentId: '', documentDate: '' }, '  erreur de saisie ');
    assert.deepEqual(body, {
        expectedVersion: 4, reference: 'DOC-1', title: 'Arrêté', documentDate: null, typeDocumentId: 't1', departmentId: null,
        dossierId: null, classificationNodeId: null, confidentiality: 'INTERNE', reason: 'erreur de saisie'
    });
});

test('L’historique se lit en mots', () => {
    const date = iso => 'le ' + iso;
    assert.equal(historyValue('CONFIDENTIALITY', 'CONFIDENTIEL', date), 'Confidentiel');
    assert.equal(historyValue('SAISIE', 'ANNULE', date), 'Saisie annulée');
    assert.equal(historyValue('DOCUMENT_DATE', '2026-03-01', date), 'le 2026-03-01');
    assert.equal(historyValue('DOSSIER', null, date), 'Aucun');
    assert.equal(historyValue('TITLE', 'Décret', date), 'Décret');
    assert.equal(correctionFieldText('CLASSIFICATION'), 'Rubrique de classement');
    assert.equal(correctionFieldText('AUTRE'), 'AUTRE');
});

test('Abaisser la confidentialité demande l’habilitation ; l’élever non', () => {
    assert.equal(loweringForbidden('CONFIDENTIEL', 'PUBLIC', false), true);
    assert.equal(loweringForbidden('CONFIDENTIEL', 'SECRET', false), false);
    assert.equal(loweringForbidden('CONFIDENTIEL', 'CONFIDENTIEL', false), false);
    assert.equal(loweringForbidden('CONFIDENTIEL', 'PUBLIC', true), false);
});

test('Un champ figé dit pourquoi ; une saisie annulée se reconnaît', () => {
    const situation = { lockedFields: [{ field: 'TYPE', code: 'X', message: 'Le type est figé.' }] };
    assert.equal(lockOf(situation, 'TYPE'), 'Le type est figé.');
    assert.equal(lockOf(situation, 'TITLE'), null);
    assert.equal(entryCancelled({ businessStatus: 'ANNULE' }), true);
    assert.equal(entryCancelled(document), false);
});
