import test from 'node:test';
import assert from 'node:assert/strict';
import { inForce, publicConditions } from '../.test-build/publicVisibility.js';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const open = { confidentiality: 'PUBLIC', personalData: 'AUCUNE', sensitiveData: false };
const restriction = (patch = {}) => ({ statut: 'ACTIF', dateDebut: '2026-01-01T00:00:00Z', dateFin: null, ...patch });
const unmet = conditions => conditions.filter(c => !c.met).map(c => c.key);

test('une restriction ne compte que si elle s’applique maintenant', () => {
    assert.equal(inForce(restriction(), NOW), true);
    assert.equal(inForce(restriction({ statut: 'LEVEE' }), NOW), false);
    assert.equal(inForce(restriction({ dateDebut: '2027-01-01T00:00:00Z' }), NOW), false);
    assert.equal(inForce(restriction({ dateFin: '2026-06-01T00:00:00Z' }), NOW), false);
});

test('un document public, publié et libre remplit toutes les conditions', () => {
    const facts = { publications: [{ statut: 'PUBLIEE', visibilite: 'PUBLIC' }], restrictions: [], zones: [] };
    assert.deepEqual(unmet(publicConditions(open, facts, NOW)), []);
});

test('ce qui manque est nommé une condition à la fois', () => {
    const facts = {
        publications: [{ statut: 'RETIREE', visibilite: 'PUBLIC' }, { statut: 'PUBLIEE', visibilite: 'RESTREINT' }],
        restrictions: [restriction()], zones: [{ status: 'ACTIVE' }, { status: 'RETIREE' }]
    };
    const conditions = publicConditions({ confidentiality: 'INTERNE' }, facts, NOW);
    assert.deepEqual(unmet(conditions), ['publication', 'confidentiality', 'personal', 'restrictions', 'redaction']);
    assert.equal(conditions.find(c => c.key === 'redaction').text, 'Zones occultées : 1');
    assert.match(conditions.find(c => c.key === 'confidentiality').hint, /avec un motif/);
});

test('ce que la personne n’a pas le droit de lire n’est pas jugé', () => {
    assert.deepEqual(publicConditions(open, {}, NOW).map(c => c.key), ['confidentiality', 'personal']);
});

test('des données sensibles ferment la diffusion même quand l’évaluation est faite', () => {
    const conditions = publicConditions({ ...open, personalData: 'PRESENTES' }, {}, NOW);
    assert.deepEqual(unmet(conditions), ['personal']);
    assert.deepEqual(unmet(publicConditions({ ...open, sensitiveData: true }, {}, NOW)), ['personal']);
});
