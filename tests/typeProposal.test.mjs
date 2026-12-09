import test from 'node:test';
import assert from 'node:assert/strict';
import { STRENGTH_WORDS, decisionBody, needsDecision, otherTypes, readingInProgress, readingMessage } from '../.test-build/typeProposal.js';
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
