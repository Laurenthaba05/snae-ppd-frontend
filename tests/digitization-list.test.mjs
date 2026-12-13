import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_ORDER_FILTERS, hasOrderFilters, orderSettings, rowAlerts, rowTone, stageTabs } from '../.test-build/digitizationList.js';

// La liste des commandes de numérisation : pastilles d'étape, réglage, alertes, repère de la ligne.

test('Les pastilles : les commandes ouvertes, celles à prendre en charge, chaque statut, puis « Toutes », sans nombre', () => {
    const tabs = stageTabs();
    assert.deepEqual(tabs.map(t => t.value), ['OUVERTES', 'A_PRENDRE_EN_CHARGE', 'COMMANDEE', 'EN_COURS', 'RECEPTIONNEE', 'ANNULEE', '']);
    assert.deepEqual(tabs.map(t => t.text), ['Commandes ouvertes', 'À prendre en charge', 'Commandée', 'Prise en charge', 'Réceptionnée', 'Annulée', 'Toutes']);
    assert.ok(tabs.every(t => t.count === null));
});

test('Au départ la liste montre les commandes ouvertes, sans autre réglage', () => {
    assert.deepEqual(NO_ORDER_FILTERS, { statut: 'OUVERTES', q: '', mine: '' });
    assert.equal(hasOrderFilters(NO_ORDER_FILTERS), false);
});

test('Un réglage qui s’écarte du départ rend la liste « filtrée », y compris une autre étape ou « Toutes »', () => {
    assert.equal(hasOrderFilters({ ...NO_ORDER_FILTERS, statut: '' }), true);
    assert.equal(hasOrderFilters({ ...NO_ORDER_FILTERS, statut: 'A_PRENDRE_EN_CHARGE' }), true);
    assert.equal(hasOrderFilters({ ...NO_ORDER_FILTERS, q: 'NUM' }), true);
    assert.equal(hasOrderFilters({ ...NO_ORDER_FILTERS, mine: 'true' }), true);
});

test('Le retard alerte en rouge avec ses jours, une numérisation refaite se dit en discret, le retard d’abord', () => {
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 4, reprise: true }),
        [{ text: 'En retard de 4 jours', tone: 'bad' }, { text: 'Nouvelle numérisation', tone: 'quiet' }]);
    assert.deepEqual(rowAlerts({ enRetard: false, joursRetard: null, reprise: true }), [{ text: 'Nouvelle numérisation', tone: 'quiet' }]);
    assert.deepEqual(rowAlerts({ enRetard: true, joursRetard: 1, reprise: false }), [{ text: 'En retard d’un jour', tone: 'bad' }]);
    assert.deepEqual(rowAlerts({ enRetard: false, joursRetard: null, reprise: false }), []);
});

test('Le repère : rouge en retard, ambre tant que la commande attend quelqu’un, neutre quand l’atelier travaille ou que tout est clos', () => {
    assert.equal(rowTone({ enRetard: true, etape: 'NUMERISATION' }), 'bad');
    assert.equal(rowTone({ enRetard: true, etape: 'SORTIE_A_AUTORISER' }), 'bad');
    for (const etape of ['SORTIE_A_AUTORISER', 'A_PRENDRE_EN_CHARGE', 'ORIGINAL_A_REMETTRE', 'A_RECEPTIONNER']) assert.equal(rowTone({ enRetard: false, etape }), 'warn', etape);
    for (const etape of ['NUMERISATION', 'ORIGINAL_A_RENDRE', 'FINALISATION', 'RECEPTIONNEE', 'ANNULEE']) assert.equal(rowTone({ enRetard: false, etape }), undefined, etape);
});

test('Le seul réglage de la barre est « Toutes les commandes / Mes commandes », avec sa valeur courante', () => {
    const [setting, ...others] = orderSettings({ ...NO_ORDER_FILTERS, mine: 'true' });
    assert.equal(others.length, 0);
    assert.deepEqual([setting.key, setting.name, setting.all, setting.value], ['mine', 'Commandes', 'Toutes les commandes', 'true']);
    assert.deepEqual(setting.options, [['true', 'Mes commandes']]);
});
