import test from 'node:test';
import assert from 'node:assert/strict';
import { ageInDays, currentLine, gapTabs, rowAlerts, rowMark } from '../.test-build/placementList.js';

// La liste des écarts de localisation : pastilles, alertes par gravité, et ce que l'on sait de la place actuelle.
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-13T12:00:00Z');
const place = (cote, localisation = ['Magasin 1']) => ({ unitId: 'u-' + cote, cote, typeUnite: 'RAYONNAGE', localisation, actif: true });
const usual = { source: 'HABITUEL', unite: place('R-1'), destination: null, sortiLe: null, retourPrevu: null };
const row = (extra = {}) => ({ actuel: usual, ecarts: [], verifieLe: null, ...extra });

test('Les pastilles vont du plus grave au moins grave, « Tous » en tête, sans nombre : le serveur ne compte pas par écart', () => {
    const tabs = gapTabs();
    assert.deepEqual(tabs.map(t => t.value), ['', 'INTROUVABLE', 'AUTRE_EMPLACEMENT', 'SORTIE_EN_RETARD', 'NON_VERIFIEE', 'VERIFICATION_ANCIENNE']);
    assert.ok(tabs.every(t => t.count === null));
    assert.equal(tabs[1].text, 'Introuvable');
});

test('Les alertes d’une archive suivent la gravité, quel que soit l’ordre reçu, et chacune a sa couleur', () => {
    assert.deepEqual(rowAlerts(['NON_VERIFIEE', 'INTROUVABLE', 'SORTIE_EN_RETARD']),
        [{ text: 'Introuvable', tone: 'bad' }, { text: 'Sortie en retard', tone: 'warn' }, { text: 'Présence non vérifiée', tone: 'quiet' }]);
    assert.deepEqual(rowAlerts([]), []);
});

test('Le repère de la ligne prend l’icône et la couleur de l’écart le plus grave', () => {
    assert.deepEqual(rowMark(['AUTRE_EMPLACEMENT', 'INTROUVABLE']), { icon: 'alert', tone: 'bad' });
    assert.deepEqual(rowMark(['SORTIE_EN_RETARD']), { icon: 'clock', tone: 'warn' });
    assert.deepEqual(rowMark(['AUTRE_EMPLACEMENT']), { icon: 'pin', tone: 'warn' });
    assert.deepEqual(rowMark(['NON_VERIFIEE']), { icon: 'help', tone: undefined });
});

test('L’ancienneté d’un constat se compte en jours entiers, jamais négative, et manque quand il n’y a pas de constat', () => {
    assert.equal(ageInDays(new Date(NOW - 12.5 * DAY).toISOString(), NOW), 12);
    assert.equal(ageInDays(new Date(NOW + 3 * DAY).toISOString(), NOW), 0);
    assert.equal(ageInDays(null, NOW), null);
    assert.equal(ageInDays('pas une date', NOW), null);
});

test('Ce que l’on sait de la place actuelle : ailleurs, en sortie, introuvable, présumée, vérifiée', () => {
    const away = row({ actuel: { source: 'CONSTATE_AILLEURS', unite: place('E-2', ['Salle de lecture']), destination: null, sortiLe: null, retourPrevu: null } });
    assert.deepEqual(currentLine(away, NOW), { kind: 'elsewhere', place: 'Salle de lecture · E-2' });
    const out = row({ actuel: { source: 'EN_SORTIE', unite: null, destination: place('S-1', ['Salle de lecture']), sortiLe: '2026-10-01T10:00:00Z', retourPrevu: '2026-11-20' } });
    assert.deepEqual(currentLine(out, NOW), { kind: 'out', destination: 'Salle de lecture · S-1', returnOn: '20 novembre 2026' });
    const noDestination = row({ actuel: { source: 'EN_SORTIE', unite: null, destination: null, sortiLe: null, retourPrevu: null } });
    assert.deepEqual(currentLine(noDestination, NOW), { kind: 'out', destination: null, returnOn: null });
    const missing = row({ actuel: { source: 'INTROUVABLE', unite: null, destination: null, sortiLe: null, retourPrevu: null }, verifieLe: new Date(NOW - 3 * DAY).toISOString() });
    assert.deepEqual(currentLine(missing, NOW), { kind: 'missing', age: 'il y a 3 jours' });
    assert.deepEqual(currentLine(row({ ecarts: ['NON_VERIFIEE'] }), NOW), { kind: 'unchecked', everChecked: false });
    assert.deepEqual(currentLine(row({ ecarts: ['NON_VERIFIEE'], verifieLe: '2026-06-01T10:00:00Z' }), NOW), { kind: 'unchecked', everChecked: true });
    assert.deepEqual(currentLine(row({ verifieLe: new Date(NOW - DAY).toISOString() }), NOW), { kind: 'checked', age: 'hier' });
});
