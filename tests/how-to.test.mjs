import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOSSARY } from '../.test-build/glossary.js';
import { HOW_TOS, startOf, startPath } from '../.test-build/howTo.js';

// Les fiches « Comment faire » et les mots courants : de quoi les écrire juste, sans jargon de concepteur.

const JARGON = /\/me\b|token|jeton|localStorage|UUID|endpoint|payload|\bAPI\b/i;

test('chaque fiche a un identifiant unique, un titre, un résumé et au moins trois étapes qui sont des phrases', () => {
    const ids = HOW_TOS.map(h => h.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const h of HOW_TOS) {
        assert.ok(h.title.length > 0 && h.summary.endsWith('.'), h.id);
        assert.ok(h.steps.length >= 3, h.id);
        for (const step of h.steps) assert.ok(/^[A-ZÀ-Ý]/.test(step) && /[.?]$/.test(step), h.id + ' : ' + step);
    }
});

test('les fiches retenues sont celles de la proposition', () => {
    assert.deepEqual(HOW_TOS.map(h => h.id), ['ajouter', 'numeriser', 'dossier', 'retrouver', 'valider', 'versement', 'mot-de-passe']);
});

test('aucune fiche ni aucun mot courant ne parle comme un concepteur', () => {
    for (const h of HOW_TOS) assert.ok(!JARGON.test([h.title, h.summary, ...h.steps].join(' ')), h.id);
    for (const g of GLOSSARY) assert.ok(!JARGON.test(g.term + ' ' + g.meaning), g.term);
});

test('le bouton de départ n’existe que si l’écran visé est ouvert à la personne', () => {
    const ajouter = HOW_TOS.find(h => h.id === 'ajouter');
    assert.equal(startOf(ajouter, () => true)?.route, 'documents');
    assert.equal(startOf(ajouter, route => route !== 'documents'), null);
    const motDePasse = HOW_TOS.find(h => h.id === 'mot-de-passe');
    assert.equal(startOf(motDePasse, () => true), null);
});

test('l’adresse d’une fiche reprend l’écran et son formulaire de création', () => {
    assert.equal(startPath(HOW_TOS.find(h => h.id === 'ajouter').start), '/app/documents?nouveau=1');
    assert.equal(startPath(HOW_TOS.find(h => h.id === 'numeriser').start), '/app/documents?papier=1');
    assert.equal(startPath(HOW_TOS.find(h => h.id === 'retrouver').start), '/app/recherche');
});

test('les mots courants sont classés, sans doublon, et chaque sens est une phrase', () => {
    const terms = GLOSSARY.map(g => g.term);
    assert.deepEqual(terms, [...terms].sort((a, b) => a.localeCompare(b, 'fr')));
    assert.equal(new Set(terms).size, terms.length);
    for (const g of GLOSSARY) assert.ok(/^[A-ZÀ-Ý]/.test(g.meaning) && g.meaning.endsWith('.'), g.term);
});

test('chaque sigle cité dans les propositions d’aide figure dans les mots courants', () => {
    const joined = GLOSSARY.map(g => g.term).join(' ');
    for (const sigle of ['SHA-256', 'PREMIS', 'SEDA', 'BagIt', 'AIP', 'DIP', 'OCR', 'DUA']) assert.ok(joined.includes(sigle), sigle);
});
