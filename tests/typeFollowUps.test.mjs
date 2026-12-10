import test from 'node:test';
import assert from 'node:assert/strict';
import { circuitStep, hasFollowUps, metadataStep, nodeName, usualNodes } from '../.test-build/typeFollowUps.js';

// Les suites du type d'un document : ces tests fixent ce qui reste à faire, et quand la carte n'a plus rien à dire.

const node = { nodeId: 'n-1', code: '1.2', label: 'Actes réglementaires', documents: 12, outOf: 15 };
const view = (over = {}) => ({
    open: true, typeLabel: 'Arrêté', typeToConfirm: false,
    metadata: { fields: 3, filled: 0, missingRequired: ['Objet', 'Signataire'] },
    classification: { current: null, usual: [node], canClassify: true },
    circuit: { state: 'AVAILABLE', name: 'Validation des arrêtés', canStart: true },
    ...over,
});

test('les métadonnées obligatoires manquantes sont nommées ; remplies, il ne reste rien à dire', () => {
    assert.deepEqual(metadataStep(view()), { sentence: 'Métadonnées obligatoires à remplir : Objet, Signataire.', required: true });
    assert.deepEqual(metadataStep(view({ metadata: { fields: 3, filled: 0, missingRequired: [] } })),
        { sentence: '3 champs de métadonnées sont prévus pour ce type.', required: false });
    assert.deepEqual(metadataStep(view({ metadata: { fields: 1, filled: 0, missingRequired: [] } })),
        { sentence: 'Un champ de métadonnées est prévu pour ce type.', required: false });
    assert.equal(metadataStep(view({ metadata: { fields: 3, filled: 2, missingRequired: [] } })), null);
    assert.equal(metadataStep(view({ metadata: { fields: 0, filled: 0, missingRequired: [] } })), null);
    assert.equal(metadataStep(view({ metadata: null })), null);
});

test('la rubrique habituelle ne se propose qu’à un document pas encore classé', () => {
    assert.deepEqual(usualNodes(view()), [node]);
    const classed = view({ classification: { current: { nodeId: 'n-2', code: null, label: 'Divers' }, usual: [node], canClassify: true } });
    assert.deepEqual(usualNodes(classed), []);
    assert.deepEqual(usualNodes(view({ classification: null })), []);
    assert.equal(nodeName(node), '1.2 — Actes réglementaires');
    assert.equal(nodeName({ nodeId: 'n', code: null, label: 'Divers' }), 'Divers');
});

test('le circuit prévu attend les métadonnées obligatoires et ne s’annonce plus une fois démarré', () => {
    assert.deepEqual(circuitStep(view()), { name: 'Validation des arrêtés', blocked: true, canStart: true });
    assert.equal(circuitStep(view({ metadata: { fields: 1, filled: 1, missingRequired: [] } })).blocked, false);
    for (const state of ['NONE', 'RUNNING', 'COMPLETED']) {
        assert.equal(circuitStep(view({ circuit: { state, name: 'X', canStart: false } })), null, state);
    }
    assert.equal(circuitStep(view({ circuit: null })), null);
});

test('la carte se montre seulement quand il reste quelque chose à faire sur un document ouvert', () => {
    assert.equal(hasFollowUps(view()), true);
    const done = view({
        metadata: { fields: 2, filled: 2, missingRequired: [] },
        classification: { current: { nodeId: 'n-2', code: null, label: 'Divers' }, usual: [], canClassify: true },
        circuit: { state: 'COMPLETED', name: 'X', canStart: false },
    });
    assert.equal(hasFollowUps(done), false);
    assert.equal(hasFollowUps({ ...done, typeToConfirm: true }), true);
    assert.equal(hasFollowUps(view({ open: false, typeToConfirm: true })), false);
    assert.equal(hasFollowUps(view({ metadata: null, classification: null, circuit: null })), false);
});
