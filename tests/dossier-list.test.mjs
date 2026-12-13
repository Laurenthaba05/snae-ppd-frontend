import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_DOSSIER_FILTERS, dossierChips, dossierSettings, hasDossierFilters, rowAlerts, rowIcon, rowTone, stageTabs } from '../.test-build/dossierList.js';

// La liste des prêts et expositions : pastilles d'étape avec les nombres du serveur, réglages, alertes, repère de la ligne.

const summary = { aDecider: 2, aPreparer: 1, enPreparation: 0, enCours: 3, enRetard: 1, aClore: 4, retoursSous30Jours: 2 };

test('Les pastilles : les dossiers ouverts, chaque étape dans l’ordre de la vie d’un dossier, « En retard » après les originaux sortis, « Toutes » en dernier', () => {
    const tabs = stageTabs(null);
    assert.deepEqual(tabs.map(t => t.value), ['OUVERTS', 'EN_INSTRUCTION', 'A_PREPARER', 'EN_PREPARATION', 'EN_COURS', 'EN_RETARD', 'A_CLORE', 'CLOS', 'REFUSE', 'ANNULE', '']);
    assert.deepEqual(tabs.map(t => t.text), ['Dossiers ouverts', 'À décider', 'À préparer', 'En préparation', 'Originaux sortis', 'En retard', 'À clore', 'Clos', 'Refusé', 'Annulé', 'Toutes']);
});

test('Sans résumé du serveur, aucune pastille n’a de nombre : le filtre reste utilisable', () => {
    assert.ok(stageTabs(null).every(t => t.count === null));
});

test('Avec le résumé, les six étapes que le serveur compte portent leur nombre — un zéro reste un zéro — et les autres n’en ont pas', () => {
    const counts = Object.fromEntries(stageTabs(summary).map(t => [t.value, t.count]));
    assert.deepEqual(counts, { OUVERTS: null, EN_INSTRUCTION: 2, A_PREPARER: 1, EN_PREPARATION: 0, EN_COURS: 3, EN_RETARD: 1, A_CLORE: 4, CLOS: null, REFUSE: null, ANNULE: null, '': null });
});

test('Au départ la liste montre les dossiers ouverts, sans autre réglage', () => {
    assert.deepEqual(NO_DOSSIER_FILTERS, { statut: 'OUVERTS', nature: '', q: '', mine: '' });
    assert.equal(hasDossierFilters(NO_DOSSIER_FILTERS), false);
});

test('Un réglage qui s’écarte du départ rend la liste « filtrée », y compris une autre étape ou « Toutes »', () => {
    assert.equal(hasDossierFilters({ ...NO_DOSSIER_FILTERS, statut: '' }), true);
    assert.equal(hasDossierFilters({ ...NO_DOSSIER_FILTERS, statut: 'EN_RETARD' }), true);
    assert.equal(hasDossierFilters({ ...NO_DOSSIER_FILTERS, q: 'PRE' }), true);
    assert.equal(hasDossierFilters({ ...NO_DOSSIER_FILTERS, nature: 'PRET' }), true);
    assert.equal(hasDossierFilters({ ...NO_DOSSIER_FILTERS, mine: 'true' }), true);
});

test('Seul le retard alerte, avec son nombre de jours', () => {
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 5 }), [{ text: 'En retard de 5 jours', tone: 'bad' }]);
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 1 }), [{ text: 'En retard d’un jour', tone: 'bad' }]);
    assert.deepEqual(rowAlerts({ enRetard: false, joursRetard: null }), []);
});

test('Le repère : rouge en retard, ambre quand le dossier attend une décision, une préparation ou une clôture, sinon neutre', () => {
    assert.equal(rowTone({ enRetard: true, etape: 'EN_COURS' }), 'bad');
    assert.equal(rowTone({ enRetard: true, etape: 'EN_INSTRUCTION' }), 'bad');
    for (const etape of ['EN_INSTRUCTION', 'A_PREPARER', 'A_CLORE']) assert.equal(rowTone({ enRetard: false, etape }), 'warn', etape);
    for (const etape of ['EN_PREPARATION', 'EN_COURS', 'CLOS', 'REFUSE', 'ANNULE']) assert.equal(rowTone({ enRetard: false, etape }), undefined, etape);
});

test('Un prêt part, une exposition s’accroche : deux icônes', () => {
    assert.equal(rowIcon('PRET'), 'send');
    assert.equal(rowIcon('EXPOSITION'), 'landmark');
});

test('Les réglages actifs sont autant de pastilles, la nature d’abord', () => {
    assert.deepEqual(dossierChips(NO_DOSSIER_FILTERS), []);
    assert.deepEqual(dossierChips({ ...NO_DOSSIER_FILTERS, nature: 'EXPOSITION', mine: 'true' }),
        [{ key: 'nature', prefix: 'Nature :', text: 'Exposition' }, { key: 'mine', text: 'Mes dossiers' }]);
});

test('Les deux listes de « Filtres » portent chacune leur valeur courante', () => {
    const settings = dossierSettings({ ...NO_DOSSIER_FILTERS, nature: 'PRET' });
    assert.deepEqual(settings.map(s => [s.key, s.name, s.value]), [['nature', 'Nature', 'PRET'], ['mine', 'Auteur', '']]);
    assert.deepEqual(settings[0].options, [['PRET', 'Prêt sortant'], ['EXPOSITION', 'Exposition']]);
    assert.deepEqual(settings[1].options, [['true', 'Mes dossiers']]);
});
