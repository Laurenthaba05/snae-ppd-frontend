import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultType, documentBody, scanVerdict, sendOutcome, stepsOf, titleFromFile } from '../.test-build/addDocument.js';

const ID = '97571d20-3f49-497e-a185-dac22208eb3f';
const form = (more = {}) => ({
    reference: ' NOTE-1 ', title: ' Note de service ', institutionId: ID, departmentId: '', classificationNodeId: '',
    typeDocumentId: ID, dossierId: '', confidentiality: 'INTERNE', origin: 'CREE', documentDate: '', description: '', ...more,
});

test('Le titre proposé vient du nom du fichier, sans extension ni tirets bas', () => {
    assert.equal(titleFromFile('Rapport_annuel__2025.pdf'), 'Rapport annuel 2025');
    assert.equal(titleFromFile('Décision du conseil.docx'), 'Décision du conseil');
    assert.equal(titleFromFile('sans-extension'), 'sans-extension');
});

test('Le corps de la création nettoie les textes et laisse vide ce qui est facultatif', () => {
    const body = documentBody(form());
    assert.equal(body.reference, 'NOTE-1');
    assert.equal(body.title, 'Note de service');
    assert.deepEqual([body.departmentId, body.classificationNodeId, body.dossierId, body.description, body.documentDate], [null, null, null, null, null]);
});

test('Ce qui manque se dit par son nom', () => {
    assert.throws(() => documentBody(form({ title: ' ' })), /Saisissez le titre/);
    assert.throws(() => documentBody(form({ reference: '' })), /Saisissez la cote ou la référence/);
    assert.throws(() => documentBody(form({ typeDocumentId: '' })), /Choisissez un type de document/);
    assert.throws(() => documentBody(form({ institutionId: '' })), /Choisissez une institution/);
});

test('Le type proposé : le dernier pris s’il existe encore, sinon le seul qui existe', () => {
    const types = [{ id: 'a' }, { id: 'b' }];
    assert.equal(defaultType(types, 'b'), 'b');
    assert.equal(defaultType(types, 'disparu'), '');
    assert.equal(defaultType([{ id: 'seul' }], ''), 'seul');
    assert.equal(defaultType([], 'b'), '');
});

test('Sans fichier il n’y a que la création ; la validation est une étape de plus', () => {
    assert.deepEqual(stepsOf({ hasFile: false, validate: true }), ['CREATE']);
    assert.deepEqual(stepsOf({ hasFile: true, validate: false }), ['CREATE', 'SEND', 'CHECK']);
    assert.deepEqual(stepsOf({ hasFile: true, validate: true }), ['CREATE', 'SEND', 'CHECK', 'VALIDATE']);
});

test('L’analyse : en attente tant que le fichier n’est pas là ou pas analysé, refusée si elle ne conclut pas à « sain »', () => {
    const file = scanStatus => ({ id: 'f', scanStatus });
    assert.equal(scanVerdict([], 'f'), 'WAITING');
    assert.equal(scanVerdict([file('PENDING_SCAN')], 'f'), 'WAITING');
    assert.equal(scanVerdict([file('CLEAN')], 'f'), 'CLEAN');
    for (const status of ['INFECTED', 'QUARANTINED', 'FAILED']) assert.equal(scanVerdict([file(status)], 'f'), 'REFUSED');
});

test('Le reçu de dépôt : rangé, en cours, ou arrêté (avec ou sans nouvel essai possible)', () => {
    const receipt = more => ({ status: 'COMPLETED', fileId: 'f', resultCode: null, ...more });
    assert.deepEqual(sendOutcome(receipt()), { kind: 'STORED', fileId: 'f' });
    assert.deepEqual(sendOutcome(receipt({ status: 'PROCESSING', leaseExpired: false })), { kind: 'WAIT' });
    const interrupted = sendOutcome(receipt({ status: 'PROCESSING', leaseExpired: true }));
    assert.equal(interrupted.kind, 'STOP');
    assert.equal(interrupted.retry, true);
    assert.equal(sendOutcome(receipt({ status: 'RETRYABLE' })).retry, true);
    const threat = sendOutcome(receipt({ status: 'REJECTED', resultCode: 'SCAN_THREAT_DETECTED' }));
    assert.equal(threat.retry, false);
    assert.match(threat.message, /menace/);
});
