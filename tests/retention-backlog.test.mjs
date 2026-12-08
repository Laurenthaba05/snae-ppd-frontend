import test from 'node:test';
import assert from 'node:assert/strict';
import { backlogReason, reasonCounts, recalculationSummary } from '../.test-build/retentionBacklog.js';

const SERVER_REASONS = [
    'NO_APPLICABLE_RULE', 'RULES_AMBIGUOUS', 'BASE_DATE_MISSING', 'BASE_DATE_FUTURE', 'EVENT_NOT_DECLARED', 'EVENT_TO_APPLY',
    'DOSSIER_REQUIRED', 'DOSSIER_NOT_CLOSED', 'NOT_EXAMINED'
];

test('Chaque motif du serveur a un nom et une conduite à tenir, jamais un code brut', () => {
    for (const code of SERVER_REASONS) {
        const text = backlogReason(code);
        assert.notEqual(text.label, code, code);
        assert.ok(text.advice.length > 10, code);
    }
    assert.deepEqual(backlogReason('INCONNU'), { label: 'INCONNU', advice: '' });
});

test('Les motifs les plus fréquents viennent d’abord, les absents ne s’affichent pas', () => {
    assert.deepEqual(reasonCounts({ DOSSIER_REQUIRED: 2, NO_APPLICABLE_RULE: 9, NOT_EXAMINED: 0 }), [
        { reason: 'NO_APPLICABLE_RULE', count: 9 }, { reason: 'DOSSIER_REQUIRED', count: 2 }
    ]);
    assert.deepEqual(reasonCounts({}), []);
});

test('Le compte rendu d’un calcul dit ce qui a été fait, au singulier comme au pluriel', () => {
    assert.deepEqual(recalculationSummary({ examined: 0, planned: 0, blocked: 0, failed: 0, becameDue: 0 }), ['Aucun document à examiner.']);
    assert.deepEqual(recalculationSummary({ examined: 3, planned: 1, blocked: 2, failed: 0, becameDue: 0 }),
        ['3 documents examinés', '1 échéance calculée', '2 sans échéance possible']);
    assert.deepEqual(recalculationSummary({ examined: 4, planned: 2, blocked: 1, failed: 1, becameDue: 2 }),
        ['4 documents examinés', '2 échéances calculées', '1 sans échéance possible', '1 en erreur', '2 arrivées à échéance']);
});
