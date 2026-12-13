import test from 'node:test';
import assert from 'node:assert/strict';
import {
    assetAlerts, assetFigures, assetFilterChips, categoryIcon, chargeWorthSaying, descriptionTabs, etatTone, hasAssetFilters, heritageTabs, NO_ASSET_FILTERS, originalState, worthSaying
} from '../.test-build/heritagePage.js';

// La page Patrimoine : dix onglets courts sur une ligne, des chiffres en tête, des biens en lignes.
const dashboard = (extra = {}) => ({
    total: 128, parStatutDescription: { MINIMALE: 22, EN_REDACTION: 26, A_RELIRE: 9, VALIDEE: 71 }, parStatutPriseEnCharge: {}, parEtatMateriel: {},
    sansOriginal: 14, provenanceAEtablir: 0, situationJuridiqueAClarifier: 3, valeurNonEvaluee: 40, introuvables: 2, ...extra
});

test('Les onglets tiennent en un mot et gardent leur nom complet ; la localisation exige le droit de lire les archives physiques', () => {
    const without = heritageTabs(false).map(t => t.key);
    assert.deepEqual(without, ['biens', 'entrees', 'recolements', 'conservation', 'mouvements', 'dossiers', 'numerisation', 'sorties', 'referentiels']);
    const withRight = heritageTabs(true);
    assert.equal(withRight[2].key, 'localisation');
    assert.equal(withRight[2].title, 'Localisation et vérifications');
    for (const tab of withRight) assert.ok(!tab.text.includes(' '), tab.text + ' tient en un mot');
});

test('Les chiffres en tête : un clic choisit l’état de description, « Tous » le relâche, « sans original » n’ouvre rien', () => {
    const figures = assetFigures(dashboard());
    assert.deepEqual(figures.map(f => [f.key, f.value, f.open]), [['total', 128, true], ['toReview', 9, true], ['validated', 71, true], ['noOriginal', 14, false]]);
    assert.deepEqual(figures.map(f => f.status), ['', 'A_RELIRE', 'VALIDEE', undefined]);
});

test('Un état absent du tableau de bord vaut zéro, jamais « indéfini »', () => {
    const figures = assetFigures(dashboard({ parStatutDescription: {} }));
    assert.equal(figures[1].value, 0);
    assert.equal(figures[2].value, 0);
});

test('Les pastilles disent le nombre de chaque état, et restent utilisables avant la lecture des chiffres', () => {
    assert.deepEqual(descriptionTabs(dashboard()).map(t => [t.value, t.text, t.count]),
        [['', 'Tous', 128], ['MINIMALE', 'Notice minimale', 22], ['EN_REDACTION', 'En rédaction', 26], ['A_RELIRE', 'À relire', 9], ['VALIDEE', 'Validée', 71]]);
    assert.ok(descriptionTabs(undefined).every(t => t.count === null));
});

test('Les points d’attention ne disent que ce qui n’est pas à zéro, l’original introuvable en premier', () => {
    assert.deepEqual(assetAlerts(dashboard()).map(a => [a.key, a.value]), [['lost', 2], ['legal', 3], ['value', 40]]);
    assert.deepEqual(assetAlerts(dashboard({ introuvables: 0, situationJuridiqueAClarifier: 0, valeurNonEvaluee: 0 })), []);
});

test('Les réglages actifs deviennent une pastille chacun, avec le nom du réglage ; la recherche et l’état n’en font pas', () => {
    const categories = [{ code: 'CARTE_PLAN', libelle: 'Carte ou plan' }];
    assert.deepEqual(assetFilterChips({ ...NO_ASSET_FILTERS, q: 'x', statutDescription: 'A_RELIRE' }, categories), []);
    assert.deepEqual(assetFilterChips({ ...NO_ASSET_FILTERS, categorie: 'CARTE_PLAN', statutPriseEnCharge: 'DEPOT', etatMateriel: 'FRAGILE' }, categories), [
        { key: 'categorie', prefix: 'Catégorie :', text: 'Carte ou plan' },
        { key: 'statutPriseEnCharge', prefix: 'Prise en charge :', text: 'Dépôt' },
        { key: 'etatMateriel', prefix: 'État matériel :', text: 'Fragile' }]);
    assert.equal(assetFilterChips({ ...NO_ASSET_FILTERS, categorie: 'INCONNUE' }, categories)[0].text, 'INCONNUE');
});

test('Un filtre existe dès qu’un réglage, la recherche ou un état est posé', () => {
    assert.equal(hasAssetFilters(NO_ASSET_FILTERS), false);
    assert.equal(hasAssetFilters({ ...NO_ASSET_FILTERS, q: 'a' }), true);
    assert.equal(hasAssetFilters({ ...NO_ASSET_FILTERS, statutDescription: 'VALIDEE' }), true);
});

test('Une ligne dit l’original : numérique, relié (avec le nombre) ou non localisé ; l’état non évalué se tait', () => {
    assert.deepEqual(originalState({ natureOriginale: 'NUMERIQUE_NATIF', originaux: 0 }), { kind: 'digital' });
    assert.deepEqual(originalState({ natureOriginale: 'PHYSIQUE', originaux: 2 }), { kind: 'linked', count: 2 });
    assert.deepEqual(originalState({ natureOriginale: 'PHYSIQUE', originaux: 0 }), { kind: 'unplaced' });
    assert.equal(worthSaying('NON_EVALUE'), false);
    assert.equal(worthSaying('STABLE'), true);
    assert.equal(chargeWorthSaying('ACQUISITION_VALIDEE'), false);
    assert.deepEqual(['DEPOT', 'A_EXAMINER', 'SORTI'].map(chargeWorthSaying), [true, true, true]);
    assert.deepEqual(['STABLE', 'FRAGILE', 'INTERVENTION_REQUISE'].map(etatTone), ['', 'warn', 'bad']);
});

test('Chaque catégorie a son icône, une catégorie inconnue celle d’une boîte', () => {
    assert.equal(categoryIcon('REGISTRE'), 'book');
    assert.equal(categoryIcon('CORRESPONDANCE'), 'mail');
    assert.equal(categoryIcon('NOUVELLE'), 'box');
});
