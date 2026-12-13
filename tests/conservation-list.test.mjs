import test from 'node:test';
import assert from 'node:assert/strict';
import { attentionTabs, rowAlerts, rowTone, worthSaying } from '../.test-build/conservationList.js';

// La liste des originaux à suivre : pastilles de point d'attention, alertes par gravité, ce qui vaut d'être dit.

test('Les pastilles vont du plus grave au moins grave, « Tous » en tête, sans nombre : le serveur ne compte pas par point', () => {
    const tabs = attentionTabs();
    assert.deepEqual(tabs.map(t => t.value), ['', 'INTERVENTION_REQUISE', 'TRAITEMENT_A_VALIDER', 'TRAITEMENT_A_DEMARRER', 'TRAITEMENT_EN_COURS',
        'FRAGILE', 'CONSTAT_ANCIEN', 'SANS_CONSTAT']);
    assert.deepEqual(tabs.map(t => t.text).slice(0, 3), ['Tous', 'À traiter', 'Traitement à valider']);
    assert.ok(tabs.every(t => t.count === null));
});

test('Les points d’attention d’un original suivent la gravité, quel que soit l’ordre reçu, et chacun a sa couleur', () => {
    assert.deepEqual(rowAlerts(['SANS_CONSTAT', 'FRAGILE', 'INTERVENTION_REQUISE', 'TRAITEMENT_EN_COURS']), [
        { text: 'À traiter', tone: 'bad' }, { text: 'Traitement en cours', tone: 'quiet' }, { text: 'Fragile', tone: 'warn' },
        { text: 'Jamais constaté', tone: 'quiet' }]);
    assert.deepEqual(rowAlerts(['TRAITEMENT_A_VALIDER', 'TRAITEMENT_A_DEMARRER']),
        [{ text: 'Traitement à valider', tone: 'warn' }, { text: 'Traitement à démarrer', tone: 'warn' }]);
    assert.deepEqual(rowAlerts([]), []);
});

test('Le repère de la ligne prend la couleur du point le plus grave, et reste neutre quand il n’y a que du discret', () => {
    assert.equal(rowTone(['FRAGILE', 'INTERVENTION_REQUISE']), 'bad');
    assert.equal(rowTone(['FRAGILE']), 'warn');
    assert.equal(rowTone(['TRAITEMENT_A_VALIDER']), 'warn');
    assert.equal(rowTone(['CONSTAT_ANCIEN', 'SANS_CONSTAT']), undefined);
    assert.equal(rowTone(['TRAITEMENT_EN_COURS']), undefined);
    assert.equal(rowTone([]), undefined);
});

test('Une manipulation libre et une absence d’urgence ne se disent pas ; l’inconnu non plus', () => {
    assert.deepEqual(worthSaying({ manipulation: 'INTERDITE', urgence: 'URGENTE' }), { handling: true, urgency: true });
    assert.deepEqual(worthSaying({ manipulation: 'PRECAUTIONS', urgence: 'A_PLANIFIER' }), { handling: true, urgency: true });
    assert.deepEqual(worthSaying({ manipulation: 'LIBRE', urgence: 'AUCUNE' }), { handling: false, urgency: false });
    assert.deepEqual(worthSaying({ manipulation: null, urgence: null }), { handling: false, urgency: false });
});
