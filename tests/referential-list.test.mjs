import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SIZE, coordinates, eventPeriod, listTabs, matches, pageOf, valueDomain } from '../.test-build/referentialList.js';
import { formatDay } from '../.test-build/format.js';

// Les référentiels du patrimoine : les huit listes, la recherche sans accents, les pages, les coordonnées et les dates d'événement.

test('Huit pastilles : les trois listes nationales, puis les cinq listes de valeurs, sans nombre', () => {
    const tabs = listTabs();
    assert.deepEqual(tabs.map(t => t.value), ['LIEUX', 'EVENEMENTS', 'SUJETS', 'CATEGORIE', 'CRITERE_VALEUR', 'ALTERATION', 'CATEGORIE_LECTEUR', 'MOTIF_SORTIE']);
    assert.deepEqual(tabs.map(t => t.text), ['Lieux', 'Événements historiques', 'Sujets', 'Catégories de biens', 'Critères de valeur', 'Altérations',
        'Catégories de lecteurs', 'Motifs de sortie']);
    assert.ok(tabs.every(t => t.count === null));
});

test('Seules les cinq listes de valeurs ont un domaine à demander au serveur', () => {
    assert.equal(valueDomain('MOTIF_SORTIE'), 'MOTIF_SORTIE');
    assert.equal(valueDomain('CATEGORIE'), 'CATEGORIE');
    for (const key of ['LIEUX', 'EVENEMENTS', 'SUJETS']) assert.equal(valueDomain(key), null, key);
});

test('La recherche ignore les accents et les majuscules, et chaque mot doit se trouver quelque part', () => {
    assert.equal(matches('evenement', ['Événement colonial']), true);
    assert.equal(matches('KANKAN', ['Kankan', null]), true);
    assert.equal(matches('conakry capitale', ['Conakry', 'Capitale de la Guinée']), true);
    assert.equal(matches('conakry kankan', ['Conakry', 'Capitale']), false);
    assert.equal(matches('', ['quoi que ce soit']), true);
    assert.equal(matches('x', [null, undefined]), false);
});

test('Une liste lue en entier se découpe par pages de 25, et dit s’il en reste une', () => {
    const items = Array.from({ length: 60 }, (_, i) => i);
    assert.equal(PAGE_SIZE, 25);
    assert.deepEqual(pageOf(items, 0).items.length, 25);
    assert.equal(pageOf(items, 0).hasMore, true);
    assert.equal(pageOf(items, 1).items[0], 25);
    assert.equal(pageOf(items, 2).items.length, 10);
    assert.equal(pageOf(items, 2).hasMore, false);
    assert.equal(pageOf(items.slice(0, 25), 0).hasMore, false);
    assert.deepEqual(pageOf([], 0), { items: [], hasMore: false });
});

test('Les coordonnées se lisent à la française, et rien ne s’affiche si l’une manque', () => {
    assert.equal(coordinates('9.64', '-13.57'), '9,64 / −13,57');
    assert.equal(coordinates('10.38', '-9.3'), '10,38 / −9,3');
    assert.equal(coordinates('9.64', null), null);
    assert.equal(coordinates(null, '-13.57'), null);
    assert.equal(coordinates('', ''), null);
});

test('Les dates d’un événement : une période, un seul jour, une fin seule ou rien ; une date incomplète reste telle', () => {
    assert.deepEqual(eventPeriod('1891-01-01', '1958-10-02'), { kind: 'RANGE', from: formatDay('1891-01-01'), to: formatDay('1958-10-02') });
    assert.deepEqual(eventPeriod('1958-10-02', null), { kind: 'DAY', from: formatDay('1958-10-02') });
    assert.deepEqual(eventPeriod('1958-10-02', '1958-10-02'), { kind: 'DAY', from: formatDay('1958-10-02') });
    assert.deepEqual(eventPeriod(null, '1958-10-02'), { kind: 'UNTIL', to: formatDay('1958-10-02') });
    assert.deepEqual(eventPeriod(null, null), { kind: 'NONE' });
    assert.deepEqual(eventPeriod('1960', '1963'), { kind: 'RANGE', from: '1960', to: '1963' });
});
