import test from 'node:test';
import assert from 'node:assert/strict';
import { RETENTION_TABS, activeHolds, initialTab, reachedDeadlines, routeTab, rulesInForce, visibleTabs } from '../.test-build/retentionPage.js';
import { ruleBadge, ruleMatches, versionActivatable, versionBadge } from '../.test-build/retentionRule.js';

// La page de la rétention est rangée par tâche : chaque onglet n'apparaît qu'avec son habilitation, et chaque entrée du menu ouvre le sien.
const ALL = { rules: true, due: true, holds: true, disposal: true };
const NONE = { rules: false, due: false, holds: false, disposal: false };

test('Les onglets visibles suivent l’habilitation, dans l’ordre de la page', () => {
    assert.deepEqual(visibleTabs(ALL), ['rules', 'due', 'holds', 'disposal']);
    assert.deepEqual(visibleTabs(NONE), []);
    assert.deepEqual(visibleTabs({ ...NONE, due: true, disposal: true }), ['due', 'disposal']);
    assert.deepEqual(RETENTION_TABS.map(([key]) => key), ['rules', 'due', 'holds', 'disposal']);
});

test('Chaque entrée du menu mène à son onglet, paramètres de la notification compris', () => {
    assert.equal(routeTab('/app/gel-legal'), 'holds');
    assert.equal(routeTab('/app/eliminations'), 'disposal');
    assert.equal(routeTab('/app/eliminations?bordereau=abc'), 'disposal');
    assert.equal(routeTab('/app/sort-final'), null);
    assert.equal(routeTab('/app/documents/gel-legal-x'), null);
});

test('L’onglet d’arrivée est celui du menu s’il est visible, sinon le premier visible, sinon aucun', () => {
    assert.equal(initialTab('/app/gel-legal', visibleTabs(ALL)), 'holds');
    assert.equal(initialTab('/app/sort-final', visibleTabs(ALL)), 'rules');
    assert.equal(initialTab('/app/gel-legal', ['due', 'disposal']), 'due');
    assert.equal(initialTab('/app/eliminations', ['disposal']), 'disposal');
    assert.equal(initialTab('/app/sort-final', []), null);
});

const version = status => ({ id: 'v', number: 1, status, effectiveFrom: '2026-10-05', effectiveTo: null });
const rule = (over = {}) => ({ id: 'r', code: 'CON-12', label: 'Conservation générale', scope: 'NATIONAL', priority: 100, status: 'ACTIF', versions: [version('ACTIVE')], deletable: false, ...over });

test('Les chiffres de la page comptent règles en vigueur, échéances atteintes et gels actifs', () => {
    assert.equal(rulesInForce([rule(), rule({ versions: [] }), rule({ versions: [version('BROUILLON')] }), rule({ status: 'INACTIF' })]), 1);
    assert.equal(reachedDeadlines([{ status: 'ECHEANCE' }, { status: 'PLANIFIE' }, { status: 'ECHEANCE' }]), 2);
    assert.equal(activeHolds([{ status: 'ACTIF' }, { status: 'LEVE' }, { status: 'ACTIF' }]), 2);
    assert.equal(rulesInForce([]), 0);
});

test('La recherche d’une règle ne tient compte ni des accents ni des majuscules, et regarde le code comme l’intitulé', () => {
    assert.ok(ruleMatches(rule(), ''));
    assert.ok(ruleMatches(rule(), '  '));
    assert.ok(ruleMatches(rule(), 'con-12'));
    assert.ok(ruleMatches(rule({ label: 'Élimination après un an' }), 'elimination'));
    assert.ok(ruleMatches(rule({ label: 'Élimination après un an' }), 'APRES'));
    assert.ok(!ruleMatches(rule(), 'zzz'));
});

test('L’étiquette d’une règle et celle d’une version disent où elles en sont', () => {
    assert.deepEqual(ruleBadge(rule()), { value: 'ACTIF', label: 'En vigueur' });
    assert.deepEqual(ruleBadge(rule({ versions: [] })), { value: 'REJETE', label: 'Sans version' });
    assert.deepEqual(ruleBadge(rule({ versions: [version('BROUILLON')] })), { value: 'SUSPENDU', label: 'À activer' });
    assert.deepEqual(ruleBadge(rule({ status: 'INACTIF' })), { value: 'INACTIF', label: 'Inactive' });
    assert.equal(versionBadge(version('ACTIVE')).label, 'En vigueur');
    assert.equal(versionBadge(version('BROUILLON')).label, 'Brouillon');
    assert.equal(versionBadge(version('RETIRE')).label, 'Retirée');
});

test('Un brouillon ne s’active que si sa période d’effet couvre la date du jour', () => {
    assert.ok(versionActivatable({ effectiveFrom: '2026-10-05', effectiveTo: null }, '2026-12-11'));
    assert.ok(versionActivatable({ effectiveFrom: '2026-12-11', effectiveTo: '2026-12-11' }, '2026-12-11'));
    assert.ok(!versionActivatable({ effectiveFrom: '2027-01-01', effectiveTo: null }, '2026-12-11'));
    assert.ok(!versionActivatable({ effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' }, '2026-12-11'));
});
