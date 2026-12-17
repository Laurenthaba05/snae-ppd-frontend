import test from 'node:test';
import assert from 'node:assert/strict';
import { hasMatchedTerms, similarExamples, similarSentence } from '../.test-build/classificationSimilar.js';

// Une rubrique proposée parce que des documents semblables y sont déjà rangés : les phrases se disent entières, au singulier comme au pluriel.

test('aucune phrase quand aucun document ne ressemble, ou quand le serveur est plus ancien', () => {
    assert.equal(similarSentence({ matchedTerms: ['marché'] }), null);
    assert.equal(similarSentence({ matchedTerms: [], similarCount: 0, similarBest: 0 }), null);
});

test('un document ou plusieurs : la phrase dit combien et la ressemblance du plus proche', () => {
    assert.equal(
        similarSentence({ matchedTerms: [], similarCount: 1, similarBest: 62.4 }),
        'Un document déjà rangé dans cette rubrique lui ressemble (ressemblance : 62 %).',
    );
    assert.equal(
        similarSentence({ matchedTerms: [], similarCount: 4, similarBest: 80 }),
        '4 documents déjà rangés dans cette rubrique lui ressemblent (le plus proche : 80 %).',
    );
});

test('les exemples se citent entre guillemets, séparés ; rien sans exemples', () => {
    assert.equal(similarExamples({ matchedTerms: [], similarExamples: ['Mutation A', 'Mutation B'] }), '« Mutation A » ; « Mutation B »');
    assert.equal(similarExamples({ matchedTerms: [] }), '');
});

test('une rubrique qui ne vient que des documents semblables n’a pas d’expressions retrouvées', () => {
    assert.equal(hasMatchedTerms({ matchedTerms: [] }), false);
    assert.equal(hasMatchedTerms({ matchedTerms: ['mutation'] }), true);
});
