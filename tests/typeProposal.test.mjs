import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BATCH_LIMIT, STRENGTH_WORDS, batchReport, confirmButtonLabel, confirmTypesBody, confirmationSummary, decisionBody, needsDecision,
    otherTypes, readingInProgress, readingMessage, refusalText, veryClearIds,
} from '../.test-build/typeProposal.js';
import { filledBaskets, BASKET_WORDS } from '../.test-build/myWork.js';

// Le type proposé d'après le texte lu : ces tests fixent quand la proposition se montre, ce qu'on dit de la lecture et ce que la décision envoie.

const type = (id, label, code = label.toUpperCase()) => ({ id, code, label });
const proposal = (over = {}) => ({
    state: 'PROPOSEE', revision: 'r'.repeat(64), suggested: type('t-arrete', 'Arrêté'), strength: 'FORTE', score: 90, margin: 60,
    alternatives: [], evidence: [{ signal: 'Titre du document', excerpt: 'ARRÊTÉ N° 12' }], differs: true, decidedAt: null, ...over,
});
const view = (over = {}) => ({
    available: true, currentType: type('t-note', 'Note'), reading: { state: 'READ', files: 1, read: 1 }, proposal: proposal(), canDecide: true, ...over,
});

test('il y a quelque chose à décider seulement pour une proposition en attente et différente du type actuel', () => {
    assert.equal(needsDecision(view()), true);
    assert.equal(needsDecision(view({ proposal: proposal({ differs: false }) })), false);
    assert.equal(needsDecision(view({ proposal: proposal({ state: 'CONFIRMEE' }) })), false);
    assert.equal(needsDecision(view({ available: false, proposal: null })), false);
    assert.equal(needsDecision(null), false);
});

test('la lecture en cours est relue, pas les autres états', () => {
    assert.equal(readingInProgress(view({ reading: { state: 'PENDING', files: 1, read: 0 } })), true);
    assert.equal(readingInProgress(view()), false);
    assert.equal(readingInProgress(undefined), false);
});

test('chaque état de la lecture se dit en mots, et rien ne s’affiche quand il n’y a rien à lire', () => {
    const say = (state, proposalOver = null) => readingMessage(view({ reading: { state, files: 1, read: 0 }, proposal: proposalOver }));
    assert.equal(say('NO_FILE'), null);
    assert.match(say('PENDING'), /en cours/);
    assert.match(say('FAILED'), /échoué/);
    assert.match(say('NO_TEXT'), /Aucun texte/);
    assert.match(say('DISABLED'), /pas activée/);
    assert.match(say('NOT_STARTED'), /pas encore été lu/);
    assert.match(say('READ'), /rien ne permet de reconnaître/);
    assert.match(say('READ', proposal({ differs: false })), /correspond au type actuel/);
    assert.equal(say('READ', proposal({ state: 'GARDEE' })), null, 'une décision déjà prise se lit dans l’historique');
    assert.equal(readingMessage(view({ available: false })), null);
});

test('une proposition à décider parle d’elle-même : aucun message de lecture ne vient la doubler', () => {
    assert.equal(readingMessage(view()), null);
});

test('chaque fiabilité a ses mots, et la plus faible invite à lire le document', () => {
    assert.deepEqual(Object.keys(STRENGTH_WORDS).sort(), ['FAIBLE', 'FORTE', 'MOYENNE']);
    assert.match(STRENGTH_WORDS.FAIBLE.hint, /lisez le document/);
});

test('les autres types possibles sont actifs, triés en français, sans le type actuel ni le type proposé', () => {
    const types = [
        { ...type('1', 'Rapport'), status: 'ACTIF' }, { ...type('2', 'Ébauche'), status: 'ACTIF' }, { ...type('3', 'Ancien'), status: 'INACTIF' },
        { ...type('t-note', 'Note'), status: 'ACTIF' }, { ...type('t-arrete', 'Arrêté'), status: 'ACTIF' }, { ...type('4', 'Décret'), status: 'ACTIF' },
    ];
    assert.deepEqual(otherTypes(types, 't-note', 't-arrete').map(t => t.label), ['Décret', 'Ébauche', 'Rapport']);
    assert.deepEqual(otherTypes(types, 't-note', null).map(t => t.label), ['Arrêté', 'Décret', 'Ébauche', 'Rapport']);
});

test('la décision envoie la version de la fiche et l’empreinte du texte vu ; le type choisi seulement pour « choisir »', () => {
    assert.deepEqual(decisionBody('CONFIRM', 'ignoré', 4, 'abc'), { decision: 'CONFIRM', typeDocumentId: null, expectedVersion: 4, revision: 'abc' });
    assert.deepEqual(decisionBody('KEEP', null, 4, 'abc'), { decision: 'KEEP', typeDocumentId: null, expectedVersion: 4, revision: 'abc' });
    assert.deepEqual(decisionBody('CHOOSE', 't-1', 4, 'abc'), { decision: 'CHOOSE', typeDocumentId: 't-1', expectedVersion: 4, revision: 'abc' });
    assert.throws(() => decisionBody('CHOOSE', null, 4, 'abc'), /Choisissez un type/);
});

test('« Mon travail » range les types à confirmer entre les fichiers à valider et les fichiers à ajouter', () => {
    const basket = code => ({ code, total: 1, items: [] });
    const work = { baskets: [basket('FICHIER_A_AJOUTER'), basket('TYPE_A_CONFIRMER'), basket('A_TERMINER'), basket('FICHIER_A_VALIDER'), basket('CODE_FUTUR')] };
    assert.deepEqual(filledBaskets(work).map(b => b.code), ['A_TERMINER', 'FICHIER_A_VALIDER', 'TYPE_A_CONFIRMER', 'FICHIER_A_AJOUTER']);
    assert.match(BASKET_WORDS.TYPE_A_CONFIRMER.title, /Types à confirmer/);
});

// Confirmer plusieurs types d'un coup : ce que le lot envoie, ce qu'on coche d'un geste, comment le bilan se dit.
const pending = (id, strength = 'FORTE', over = {}) => ({
    documentId: id, reference: 'R-' + id, title: 'Titre ' + id, createdAt: '2026-12-01T10:00:00Z', currentType: type('t-note', 'Note'),
    suggested: type('t-arrete', 'Arrêté'), strength, score: 90, revision: id.repeat(64).slice(0, 64), expectedVersion: 3, ...over,
});

test('le lot envoie les documents cochés, dans l’ordre de la liste, avec la version et l’empreinte vues', () => {
    const items = [pending('a'), pending('b', 'MOYENNE', { expectedVersion: 7 }), pending('c')];
    const body = confirmTypesBody(items, new Set(['b', 'a', 'inconnu']));
    assert.deepEqual(body.items.map(item => item.documentId), ['a', 'b']);
    assert.deepEqual(body.items[1], { documentId: 'b', expectedVersion: 7, revision: 'b'.repeat(64) });
    assert.deepEqual(Object.keys(body.items[0]).sort(), ['documentId', 'expectedVersion', 'revision']);
});

test('rien de coché : pas d’envoi ; trop de documents : les premiers de la liste seulement', () => {
    assert.throws(() => confirmTypesBody([pending('a')], new Set()), /Cochez au moins un document/);
    const many = Array.from({ length: BATCH_LIMIT + 5 }, (_, i) => pending('d' + i));
    const body = confirmTypesBody(many, new Set(many.map(item => item.documentId)));
    assert.equal(body.items.length, BATCH_LIMIT);
    assert.equal(body.items[0].documentId, 'd0');
});

test('un geste ne coche que les propositions très nettes', () => {
    const items = [pending('a', 'FORTE'), pending('b', 'MOYENNE'), pending('c', 'FAIBLE'), pending('d', 'FORTE')];
    assert.deepEqual(veryClearIds(items), ['a', 'd']);
});

test('le bilan du lot se dit en phrases entières, au singulier comme au pluriel', () => {
    const result = (confirmed, refused) => ({ confirmed, refused, outcomes: [] });
    assert.equal(confirmationSummary(result(1, 0)), 'Un type confirmé.');
    assert.equal(confirmationSummary(result(4, 0)), '4 types confirmés.');
    assert.equal(confirmationSummary(result(0, 1)), 'Le type n’a pas été confirmé.');
    assert.equal(confirmationSummary(result(0, 3)), '3 types n’ont pas été confirmés.');
    assert.equal(confirmationSummary(result(1, 1)), 'Un type confirmé, un non confirmé.');
    assert.equal(confirmationSummary(result(1, 2)), 'Un type confirmé, 2 non confirmés.');
    assert.equal(confirmationSummary(result(5, 1)), '5 types confirmés, un non confirmé.');
    assert.equal(confirmationSummary(result(5, 2)), '5 types confirmés, 2 non confirmés.');
});

test('un refus se dit en clair avec le titre du document, et à défaut avec le mot du serveur', () => {
    const outcome = (documentId, code, message) => ({ documentId, status: 'REFUSED', code, message });
    assert.match(refusalText(outcome('a', 'TYPE_PROPOSAL_STALE', 'brut')), /texte lu a changé/);
    assert.match(refusalText(outcome('a', 'TYPE_PROPOSAL_TOO_WEAK', null)), /lisez le document/);
    assert.match(refusalText(outcome('a', 'ACCESS_DENIED', null)), /pas le droit/);
    assert.equal(refusalText(outcome('a', 'DOCUMENT_SEALED', 'Document scellé.')), 'Document scellé.');
    assert.match(refusalText(outcome('a', null, null)), /pas pu être changé/);
    const report = batchReport(
        { confirmed: 1, refused: 1, outcomes: [{ documentId: 'a', status: 'CONFIRMED', code: null, message: null }, outcome('b', 'TYPE_PROPOSAL_STALE', null)] },
        new Map([['a', 'Titre a'], ['b', 'Titre b']]),
    );
    assert.equal(report.warn, true);
    assert.deepEqual(report.refusals.map(r => r.title), ['Titre b']);
});

test('le bouton dit combien de types vont changer', () => {
    assert.equal(confirmButtonLabel(0), 'Confirmer les types cochés');
    assert.equal(confirmButtonLabel(1), 'Confirmer 1 type');
    assert.equal(confirmButtonLabel(12), 'Confirmer 12 types');
});
