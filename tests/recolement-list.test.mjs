import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_STAGES, campaignAlerts, campaignTabs, isOpen, isOverdue, progressSummary, progressText } from '../.test-build/recolementList.js';

// La liste des campagnes de récolement : pastilles d'étape, ce qui demande du travail, avancement en une ligne.
const NOW = Date.parse('2026-12-13T12:00:00Z');
const progress = (extra = {}) => ({ total: 230, verifies: 142, conformes: 120, autresEmplacements: 2, introuvables: 3, reportes: 18, restants: 70, traitesPourcent: 70, verifiesPourcent: 62, ...extra });
const campaign = (extra = {}) => ({ statut: 'EN_COURS', dateFinPrevue: '2026-12-31', progres: progress(), ...extra });

test('Les pastilles suivent la vie d’une campagne, « Toutes » en tête, sans nombre : le serveur ne compte pas par étape', () => {
    const tabs = campaignTabs();
    assert.deepEqual(tabs.map(t => t.value), ['', 'PLANIFIEE', 'EN_COURS', 'CLOTUREE', 'ANNULEE']);
    assert.deepEqual(tabs.map(t => t.text), ['Toutes', 'Planifiée', 'En cours', 'Clôturée', 'Annulée']);
    assert.ok(tabs.every(t => t.count === null));
    assert.deepEqual(CAMPAIGN_STAGES, tabs.map(t => t.value).filter(Boolean));
});

test('Seules les campagnes planifiées ou en cours sont ouvertes', () => {
    assert.deepEqual(CAMPAIGN_STAGES.filter(isOpen), ['PLANIFIEE', 'EN_COURS']);
});

test('La date de fin est dépassée le lendemain seulement, et jamais pour une campagne terminée ou sans date', () => {
    assert.equal(isOverdue(campaign({ dateFinPrevue: '2026-12-12' }), NOW), true);
    assert.equal(isOverdue(campaign({ dateFinPrevue: '2026-12-13' }), NOW), false);
    assert.equal(isOverdue(campaign({ dateFinPrevue: '2026-12-31' }), NOW), false);
    assert.equal(isOverdue(campaign({ dateFinPrevue: null }), NOW), false);
    assert.equal(isOverdue(campaign({ statut: 'PLANIFIEE', dateFinPrevue: '2026-01-01' }), NOW), true);
    for (const statut of ['CLOTUREE', 'ANNULEE']) assert.equal(isOverdue(campaign({ statut, dateFinPrevue: '2026-01-01' }), NOW), false, statut);
});

test('Une campagne ouverte dit ses introuvables, ses archives trouvées ailleurs puis son retard, avec leur accord', () => {
    assert.deepEqual(campaignAlerts(campaign({ dateFinPrevue: '2026-11-30' }), NOW),
        [{ text: '3 introuvables', tone: 'bad' }, { text: '2 trouvées ailleurs', tone: 'warn' }, { text: 'Date de fin dépassée', tone: 'warn' }]);
    assert.deepEqual(campaignAlerts(campaign({ progres: progress({ introuvables: 1, autresEmplacements: 1 }) }), NOW),
        [{ text: '1 introuvable', tone: 'bad' }, { text: '1 trouvée ailleurs', tone: 'warn' }]);
    assert.deepEqual(campaignAlerts(campaign({ progres: progress({ introuvables: 0, autresEmplacements: 0 }) }), NOW), []);
});

test('Une campagne terminée ou annulée ne montre aucune alerte : il n’y a plus de travail à y faire', () => {
    for (const statut of ['CLOTUREE', 'ANNULEE']) assert.deepEqual(campaignAlerts(campaign({ statut, dateFinPrevue: '2026-01-01' }), NOW), [], statut);
});

test('L’avancement se dit en une ligne, ou « Aucun élément » quand la campagne n’en a pas', () => {
    assert.equal(progressText(progress()), '62 % vérifié');
    assert.equal(progressText(progress({ total: 0 })), 'Aucun élément');
});

test('La phrase pour les lecteurs d’écran donne le vérifié, le reporté et le reste, au pluriel qui convient', () => {
    assert.equal(progressSummary(progress()), '142 vérifiés sur 230 (62 %), 18 reportés, 70 à vérifier');
    assert.equal(progressSummary(progress({ total: 8, verifies: 1, reportes: 1, restants: 6, verifiesPourcent: 13 })), '1 vérifié sur 8 (13 %), 1 reporté, 6 à vérifier');
    assert.equal(progressSummary(progress({ total: 0 })), 'Aucun élément');
});
