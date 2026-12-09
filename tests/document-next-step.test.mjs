import test from 'node:test';
import assert from 'node:assert/strict';
import { mainFile, nextStepOf } from '../.test-build/documentNextStep.js';

const lifecycle = (more = {}) => ({
    businessStatus: 'BROUILLON', archivalStatus: 'BROUILLON', destroyed: false, version: { id: 'v1', number: 1, sealed: false },
    files: 1, validatedFiles: 0, validatedMasters: 0, sealBlockers: ['VALIDATED_CONTENT_REQUIRED'], closeBlockers: ['DOCUMENT_UNSEALED'], ...more,
});
const ready = (more = {}) => lifecycle({ files: 1, validatedFiles: 1, validatedMasters: 1, sealBlockers: [], ...more });
const file = (more = {}) => ({
    id: 'f1', versionId: 'v1', originalFilename: 'acte.pdf', mediaType: 'application/pdf', role: 'MAITRE_CONSERVATION', size: 10,
    state: 'QUARANTINED', scanStatus: 'CLEAN', master: false, validatedAt: null, ...more,
});
const everything = { ingest: true, validate: true, finish: true, retention: true };

test('Sans le chemin du document (serveur plus ancien) ou pour un document détruit, rien n’est proposé', () => {
    assert.equal(nextStepOf(null, [], everything), null);
    assert.equal(nextStepOf(lifecycle({ destroyed: true }), [], everything), null);
});

test('Sans fichier : « Ajouter un fichier » ; les fichiers écartés ne comptent pas', () => {
    const none = nextStepOf(lifecycle({ files: 0 }), [], everything);
    assert.equal(none.action, 'ADD_FILE');
    assert.equal(none.label, 'Ajouter un fichier');
    assert.equal(nextStepOf(lifecycle(), [file({ state: 'REJETE' })], everything).action, 'ADD_FILE');
});

test('Un fichier en cours d’analyse : on attend, la page se met à jour', () => {
    const step = nextStepOf(lifecycle(), [file({ state: 'PENDING_SCAN', scanStatus: 'PENDING_SCAN' })], everything);
    assert.equal(step.tone, 'wait');
    assert.equal(step.action, 'REFRESH');
});

test('Un fichier refusé par l’antivirus : on le dit, on mène aux fichiers', () => {
    const step = nextStepOf(lifecycle(), [file({ scanStatus: 'INFECTED' })], everything);
    assert.equal(step.tone, 'blocked');
    assert.equal(step.action, 'SHOW_FILES');
});

test('Un seul fichier sain à valider : le bouton le valide ; plusieurs : on mène aux fichiers', () => {
    const one = nextStepOf(lifecycle(), [file()], everything);
    assert.equal(one.action, 'VALIDATE_FILE');
    assert.equal(one.fileId, 'f1');
    const many = nextStepOf(lifecycle(), [file(), file({ id: 'f2' })], everything);
    assert.equal(many.action, 'SHOW_FILES');
    assert.match(many.text, /^Plusieurs fichiers/);
});

test('Fichier validé et rien ne manque : « Terminer » ; version déjà scellée : « Terminer » aussi', () => {
    const validated = file({ state: 'VALIDE', validatedAt: '2026-12-09T10:00:00Z', master: true });
    assert.equal(nextStepOf(ready(), [validated], everything).action, 'FINISH');
    const sealed = ready({ version: { id: 'v1', number: 1, sealed: true }, closeBlockers: [] });
    assert.equal(nextStepOf(sealed, [validated], everything).action, 'FINISH');
});

test('Sans le droit, le geste n’est pas proposé et la phrase dit que c’est à une personne habilitée', () => {
    const noFile = nextStepOf(lifecycle({ files: 0 }), [], { ...everything, ingest: false });
    assert.equal(noFile.action, null);
    assert.match(noFile.note, /personne habilitée/);
    assert.equal(nextStepOf(lifecycle(), [file()], { ...everything, validate: false }).action, null);
    const validated = file({ state: 'VALIDE', validatedAt: '2026-12-09T10:00:00Z' });
    assert.equal(nextStepOf(ready(), [validated], { ...everything, finish: false }).action, null);
});

test('Un obstacle non expliqué (circuit en cours, dépôt interrompu) : l’étape du chemin du document, avec le détail', () => {
    const validated = file({ state: 'VALIDE', validatedAt: '2026-12-09T10:00:00Z', master: true });
    const step = nextStepOf(ready({ sealBlockers: ['WORKFLOW_PENDING'] }), [validated], everything);
    assert.equal(step.tone, 'blocked');
    assert.equal(step.action, 'SHOW_FILES');
    assert.match(step.text, /circuit de validation/);
});

test('Document clos : terminé ; la conservation à vérifier n’est proposée qu’à qui peut l’ouvrir', () => {
    const closed = ready({ businessStatus: 'CLOS', version: { id: 'v1', number: 1, sealed: true }, closeBlockers: [] });
    const withRetention = nextStepOf(closed, [], everything);
    assert.equal(withRetention.tone, 'done');
    assert.equal(withRetention.action, 'SHOW_RETENTION');
    const without = nextStepOf(closed, [], { ...everything, retention: false });
    assert.equal(without.action, null);
    assert.equal(without.label, '');
    const preserved = nextStepOf(ready({ businessStatus: 'CLOS', archivalStatus: 'ARCHIVE_DEFINITIVE', version: { id: 'v1', number: 1, sealed: true } }), [], everything);
    assert.equal(preserved.action, null);
});

test('Le fichier de l’en-tête : le maître lisible, sinon le premier lisible, sinon aucun', () => {
    const readable = f => f.state === 'VALIDE';
    const piece = file({ id: 'p', state: 'VALIDE' });
    const master = file({ id: 'm', state: 'VALIDE', master: true });
    assert.equal(mainFile([piece, master], readable).id, 'm');
    assert.equal(mainFile([piece], readable).id, 'p');
    assert.equal(mainFile([file()], readable), null);
});
