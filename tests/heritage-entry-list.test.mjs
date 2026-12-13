import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRY_STAGES, entryFigures, entryTabs, gapText, isoDay, repriseGaps, repriseWarnings, waitingDays } from '../.test-build/heritageEntryList.js';

// L'onglet Entrées : des pastilles par étape, des chiffres en tête, ce qui attend, ce qui manque à un lot de reprise.
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const ago = days => new Date(NOW - days * DAY).toISOString();
const dashboard = (extra = {}) => ({ total: 12, parStatut: { RECUE: 1, EN_EXAMEN: 3, COMPLEMENT_REQUIS: 1, SITUATION_A_CLARIFIER: 1, ACCEPTEE: 2, FORMALISEE: 4 }, sansDecisionDepuisJours: 1, ...extra });
const lot = (extra = {}) => ({ statut: 'OUVERTE', sansDate: 12, sansResume: 0, provenanceAEtablir: 9, valeurNonEvaluee: 180, sansOriginal: 14, ...extra });

test('Les pastilles ne montrent que les étapes qui ont des entrées, « Toutes » en tête, dans l’ordre du parcours', () => {
    const tabs = entryTabs(dashboard(), '');
    assert.deepEqual(tabs.map(t => [t.value, t.count]), [['', 12], ['RECUE', 1], ['EN_EXAMEN', 3], ['COMPLEMENT_REQUIS', 1], ['SITUATION_A_CLARIFIER', 1], ['ACCEPTEE', 2], ['FORMALISEE', 4]]);
    assert.deepEqual(tabs.map(t => t.value).filter(Boolean), ENTRY_STAGES.filter(s => dashboard().parStatut[s]));
});

test('L’étape choisie reste visible à zéro, pour qu’on puisse la relâcher ; sans chiffres lus, seule « Toutes » et le choix restent', () => {
    assert.ok(entryTabs(dashboard(), 'REFUSEE').some(t => t.value === 'REFUSEE' && t.count === 0));
    const unread = entryTabs(undefined, 'EN_EXAMEN');
    assert.deepEqual(unread.map(t => [t.value, t.count]), [['', null], ['EN_EXAMEN', null]]);
});

test('Les chiffres en tête additionnent les étapes voisines et ne mènent nulle part', () => {
    const figures = entryFigures(dashboard());
    assert.deepEqual(figures.map(f => [f.key, f.value]), [['total', 12], ['toExamine', 4], ['complements', 2], ['waiting', 1]]);
    assert.ok(figures.every(f => f.open === false));
});

test('Une entrée attend depuis plus de 30 jours seulement tant qu’elle n’est pas décidée, comme le serveur la compte', () => {
    assert.equal(waitingDays({ statut: 'EN_EXAMEN', updatedAt: ago(45) }, NOW), 45);
    assert.equal(waitingDays({ statut: 'RECUE', updatedAt: ago(31) }, NOW), 31);
    assert.equal(waitingDays({ statut: 'COMPLEMENT_REQUIS', updatedAt: ago(30.5) }, NOW), 30);
    assert.equal(waitingDays({ statut: 'EN_EXAMEN', updatedAt: ago(30) }, NOW), null);
    assert.equal(waitingDays({ statut: 'EN_EXAMEN', updatedAt: ago(2) }, NOW), null);
    for (const statut of ['ACCEPTEE', 'REFUSEE', 'FORMALISEE', 'RETOURNEE']) assert.equal(waitingDays({ statut, updatedAt: ago(400) }, NOW), null, statut);
});

test('Un lot ne dit que ce qui manque ; la valeur et l’original, normaux à l’import, restent hors de la ligne', () => {
    assert.deepEqual(repriseGaps(lot()).map(g => [g.key, g.value, g.routine]),
        [['provenance', 9, false], ['noDate', 12, false], ['noOriginal', 14, true], ['value', 180, true]]);
    assert.deepEqual(repriseGaps(lot({ sansDate: 0, provenanceAEtablir: 0, valeurNonEvaluee: 0, sansOriginal: 0 })), []);
    assert.deepEqual(repriseWarnings(lot()), ['9 provenances à établir', '12 sans date']);
});

test('Un lot clôturé ne montre aucune alerte : il n’y a plus de travail à y faire', () => {
    assert.deepEqual(repriseWarnings(lot({ statut: 'CLOTUREE' })), []);
});

test('Chaque manque se dit avec son accord', () => {
    assert.equal(gapText({ key: 'provenance', value: 1 }), '1 provenance à établir');
    assert.equal(gapText({ key: 'provenance', value: 2 }), '2 provenances à établir');
    assert.equal(gapText({ key: 'value', value: 1 }), '1 valeur non évaluée');
    assert.equal(gapText({ key: 'value', value: 180 }), '180 valeurs non évaluées');
    assert.equal(gapText({ key: 'noDate', value: 3 }), '3 sans date');
    assert.equal(gapText({ key: 'noSummary', value: 3 }), '3 sans résumé');
    assert.equal(gapText({ key: 'noOriginal', value: 3 }), '3 sans original');
});

test('Une date de réception se lit en toutes lettres, un tiret quand elle manque', () => {
    assert.equal(isoDay('1978-06-01'), '1 juin 1978');
    assert.equal(isoDay(null), '—');
});
