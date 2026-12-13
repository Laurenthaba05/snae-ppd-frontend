import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_MOVEMENT_FILTERS, hasMovementFilters, movementChips, movementSettings, nextStep, rowAlerts, rowTone, stageTabs } from '../.test-build/movementList.js';

// La liste des demandes de sortie : pastilles d'étape, réglages, alertes, ce que la demande attend ensuite.

test('Les pastilles : deux regroupements, les étapes dans l’ordre de la vie d’une demande, puis « Toutes », sans nombre', () => {
    const tabs = stageTabs();
    assert.deepEqual(tabs.map(t => t.value), ['OUVERTES', 'DEHORS', 'DEMANDEE', 'AUTORISEE', 'REMISE', 'RECUE', 'RETOURNEE', 'REFUSEE', 'ANNULEE', '']);
    assert.deepEqual(tabs.map(t => t.text), ['Demandes ouvertes', 'Originaux sortis', 'Demandée', 'Autorisée', 'Remise', 'Reçue', 'Rendue', 'Refusée', 'Annulée', 'Toutes']);
    assert.ok(tabs.every(t => t.count === null));
});

test('Au départ la liste montre les demandes ouvertes, sans autre réglage', () => {
    assert.deepEqual(NO_MOVEMENT_FILTERS, { statut: 'OUVERTES', objet: '', q: '', enRetard: '', mine: '' });
    assert.equal(hasMovementFilters(NO_MOVEMENT_FILTERS), false);
});

test('Un réglage qui s’écarte du départ rend la liste « filtrée », y compris une autre étape ou « Toutes »', () => {
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, statut: '' }), true);
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, statut: 'DEHORS' }), true);
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, q: 'MVT' }), true);
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, enRetard: 'true' }), true);
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, mine: 'true' }), true);
    assert.equal(hasMovementFilters({ ...NO_MOVEMENT_FILTERS, objet: 'PRET' }), true);
});

test('Seul le retard alerte, avec son nombre de jours', () => {
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 10 }), [{ text: 'En retard de 10 jours', tone: 'bad' }]);
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 1 }), [{ text: 'En retard d’un jour', tone: 'bad' }]);
    assert.deepEqual(rowAlerts({ enRetard: false, joursRetard: null }), []);
});

test('Le repère : rouge en retard, ambre tant que la demande attend une décision ou une remise, sinon neutre', () => {
    assert.equal(rowTone({ enRetard: true, statut: 'RECUE' }), 'bad');
    assert.equal(rowTone({ enRetard: true, statut: 'DEMANDEE' }), 'bad');
    assert.equal(rowTone({ enRetard: false, statut: 'DEMANDEE' }), 'warn');
    assert.equal(rowTone({ enRetard: false, statut: 'AUTORISEE' }), 'warn');
    for (const statut of ['REMISE', 'RECUE', 'RETOURNEE', 'REFUSEE', 'ANNULEE']) assert.equal(rowTone({ enRetard: false, statut }), undefined, statut);
});

test('Une demande ouverte dit ce qu’elle attend ; une demande close ne dit rien', () => {
    assert.match(nextStep('DEMANDEE'), /Une autre personne que le demandeur/);
    assert.match(nextStep('AUTORISEE'), /L’original est remis/);
    assert.match(nextStep('REMISE'), /confirme qu’il a bien reçu/);
    assert.match(nextStep('RECUE'), /doit rentrer avant le jour prévu/);
    for (const statut of ['RETOURNEE', 'REFUSEE', 'ANNULEE']) assert.equal(nextStep(statut), null, statut);
});

test('Les réglages actifs sont autant de pastilles, dans l’ordre objet, retard, demandeur', () => {
    assert.deepEqual(movementChips(NO_MOVEMENT_FILTERS), []);
    assert.deepEqual(movementChips({ ...NO_MOVEMENT_FILTERS, objet: 'PRET', enRetard: 'true', mine: 'true' }), [
        { key: 'objet', prefix: 'Pour quoi :', text: 'Prêt' }, { key: 'enRetard', text: 'Sorties en retard' }, { key: 'mine', text: 'Mes demandes' }]);
});

test('Les trois listes de « Filtres » portent chacune leur valeur courante', () => {
    const settings = movementSettings({ ...NO_MOVEMENT_FILTERS, objet: 'EXPERTISE', mine: 'true' });
    assert.deepEqual(settings.map(s => [s.key, s.name, s.value]), [['objet', 'Pour quoi', 'EXPERTISE'], ['enRetard', 'Retard', ''], ['mine', 'Demandeur', 'true']]);
    assert.equal(settings[0].options.length, 8);
    assert.deepEqual(settings[1].options, [['true', 'Sorties en retard']]);
});
