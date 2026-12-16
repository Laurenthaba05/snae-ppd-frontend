import test from 'node:test';
import assert from 'node:assert/strict';
import { foundLabel, hiddenPlacesLabel, isExactPlace, lineLabel, moreLinesLabel, morePagesLabel, pageLabel, placePath, placeState, plainWords, verifiedLabel } from '../.test-build/contentSearch.js';

const place = (over = {}) => ({
    archiveId: 'a', cote: 'REG-1', intitule: 'Registre foncier', lien: 'DIRECT', etat: 'EN_PLACE',
    habituel: { chemin: ['Site central', 'Salle 3'], unite: 'RAY-B', typeUnite: 'RAYONNAGE' }, actuel: null,
    sortiLe: null, retourPrevu: null, verifieLe: '2026-11-02T00:00:00Z', resultatVerification: 'PRESENTE', ...over
});
const passage = page => ({ page, fichierId: 'f', resultatId: 'r', verifie: true, lignes: [], lignesEnPlus: 0 });
const nbsp = text => text.replace(/[  ]/g, ' ');

test('Les lignes se numérotent, et un texte sans lignes n’en annonce pas', () => {
    assert.equal(lineLabel({ ligne: 4, ligneFin: null, segments: [] }), 'ligne 4');
    assert.equal(lineLabel({ ligne: 4, ligneFin: 4, segments: [] }), 'ligne 4');
    assert.equal(lineLabel({ ligne: 4, ligneFin: 5, segments: [] }), 'lignes 4 à 5');
    assert.equal(lineLabel({ ligne: null, ligneFin: null, segments: [] }), '');
});

test('La page est nommée, ou dite non repérée', () => {
    assert.equal(pageLabel(passage(2)), 'Page 2');
    assert.equal(pageLabel(passage(null)), 'Page non repérée');
});

test('Chaque phrase de décompte est écrite en entier, au singulier comme au pluriel', () => {
    assert.equal(foundLabel(1), 'Trouvé sur 1 page');
    assert.equal(foundLabel(3), 'Trouvé sur 3 pages');
    assert.equal(moreLinesLabel(1), '+ 1 autre ligne sur cette page');
    assert.equal(moreLinesLabel(2), '+ 2 autres lignes sur cette page');
    assert.match(morePagesLabel(1), /^\+ 1 autre page dans ce document/);
    assert.match(morePagesLabel(5), /^\+ 5 autres pages dans ce document/);
    assert.match(hiddenPlacesLabel(1), /^Une autre archive physique existe .* son emplacement\.$/);
    assert.match(hiddenPlacesLabel(2), /^2 autres archives physiques existent .* leur emplacement\.$/);
});

test('Le rangement s’écrit comme dans les fiches d’archives physiques', () => {
    assert.equal(placePath(place().habituel), 'Site central › Salle 3 · RAY-B');
    assert.equal(placePath({ chemin: [], unite: 'B-12', typeUnite: '' }), 'B-12');
});

test('Le papier à sa place est dit tel, et sa présence jamais vérifiée aussi', () => {
    assert.deepEqual(placeState(place()), { label: 'À son emplacement habituel', tone: 'ok', now: null, due: null, note: null });
    assert.equal(placeState(place({ verifieLe: null })).note, 'Présence non vérifiée');
    assert.equal(verifiedLabel(place({ verifieLe: null })), null);
    assert.match(nbsp(verifiedLabel(place())), /^Présence vérifiée le 2 nov\. 2026$/);
});

test('Le papier qui n’est pas à sa place dit où il est et quand il revient', () => {
    const out = placeState(place({ etat: 'SORTIE', actuel: { chemin: ['Salle de lecture'], unite: 'TAB-1', typeUnite: 'TABLE' }, retourPrevu: '2026-12-24T00:00:00Z' }));
    assert.equal(out.label, 'Sortie de réserve');
    assert.equal(out.tone, 'warning');
    assert.equal(out.now, 'En ce moment : Salle de lecture · TAB-1');
    assert.match(nbsp(out.due), /^Retour prévu le 24 déc\. 2026$/);
    const noDestination = placeState(place({ etat: 'SORTIE' }));
    assert.equal(noDestination.now, null);
    assert.equal(noDestination.due, null);
    assert.equal(placeState(place({ etat: 'CONSTATE_AILLEURS', actuel: { chemin: ['Salle 9'], unite: 'R', typeUnite: 'RAYONNAGE' } })).now, 'En ce moment : Salle 9 · R');
    const lost = placeState(place({ etat: 'INTROUVABLE' }));
    assert.equal(lost.tone, 'danger');
    assert.equal(lost.label, 'Introuvable');
    assert.match(lost.note, /pas été retrouvée/);
});

test('Une boîte précise n’est promise que pour une archive reliée au document', () => {
    assert.equal(isExactPlace(place({ lien: 'DIRECT' })), true);
    assert.equal(isExactPlace(place({ lien: 'NUMERISATION' })), true);
    assert.equal(isExactPlace(place({ lien: 'DOSSIER' })), false);
});

test('Les guillemets ne passent pas dans ce que l’aperçu surligne', () => {
    assert.equal(plainWords('"Mamadou  Diallo" Conakry'), 'Mamadou Diallo Conakry');
    assert.equal(plainWords('«Diallo»'), 'Diallo');
});
