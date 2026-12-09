import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsOf } from '../.test-build/addDocument.js';
import { PAPER_ACCEPT, formWithOriginal, originLocked, originalLabel, paperFileHint, titleFromOriginal } from '../.test-build/paperScan.js';

const form = (more = {}) => ({
    reference: '', title: '', institutionId: '', departmentId: '', classificationNodeId: '', typeDocumentId: '', dossierId: '',
    confidentiality: 'INTERNE', origin: 'CREE', documentDate: '', description: '', ...more,
});
const original = (more = {}) => ({
    id: 'a1', cote: 'B-12', intitule: 'Registre d’état civil 1954', description: 'Registre relié, 120 feuillets', institutionId: 'i1', departmentId: 'd1',
    place: 'Magasin 1 › Travée 4 · B-3', ...more,
});

test('Les étapes : le lien avec l’original suit la création ; la lecture du texte suit la validation', () => {
    assert.deepEqual(stepsOf({ hasFile: true, validate: true, link: true, text: true }),
        ['CREATE', 'LINK', 'SEND', 'CHECK', 'VALIDATE', 'TEXT']);
    assert.deepEqual(stepsOf({ hasFile: true, validate: false, link: true, text: true }), ['CREATE', 'LINK', 'SEND', 'CHECK']);
    assert.deepEqual(stepsOf({ hasFile: false, validate: false, link: true }), ['CREATE', 'LINK']);
    assert.deepEqual(stepsOf({ hasFile: true, validate: true }), ['CREATE', 'SEND', 'CHECK', 'VALIDATE']);
});

test('Un fichier de scan : PDF et images ; tout autre format est signalé sans être refusé', () => {
    assert.equal(paperFileHint(null), null);
    for (const name of ['scan.pdf', 'SCAN.PDF', 'page1.jpeg', 'p.JPG', 'p.png', 'p.tif', 'p.TIFF']) assert.equal(paperFileHint({ name }), null, name);
    assert.match(paperFileHint({ name: 'lettre.docx' }), /ne ressemble pas à un scan/);
    assert.match(paperFileHint({ name: 'sans-extension' }), /ne ressemble pas à un scan/);
    assert.ok(PAPER_ACCEPT.includes('.pdf') && PAPER_ACCEPT.includes('.tiff'));
});

test('Le libellé et le titre viennent de l’intitulé de l’original, à défaut de sa cote', () => {
    assert.equal(originalLabel(original()), 'B-12 · Registre d’état civil 1954');
    assert.equal(originalLabel(original({ intitule: '  ' })), 'B-12');
    assert.equal(titleFromOriginal(original()), 'Registre d’état civil 1954');
    assert.equal(titleFromOriginal(original({ intitule: null })), 'B-12');
});

test('Choisir l’original remplit la fiche : titre, description, institution et unité, origine « Numérisé »', () => {
    const next = formWithOriginal(form(), original(), '');
    assert.equal(next.title, 'Registre d’état civil 1954');
    assert.equal(next.description, 'Registre relié, 120 feuillets');
    assert.equal(next.institutionId, 'i1');
    assert.equal(next.departmentId, 'd1');
    assert.equal(next.origin, 'NUMERISE');
});

test('Un titre saisi par la personne n’est jamais remplacé ; un titre que nous avions proposé l’est', () => {
    assert.equal(formWithOriginal(form({ title: 'Mon titre' }), original(), 'scan 0001').title, 'Mon titre');
    assert.equal(formWithOriginal(form({ title: 'scan 0001' }), original(), 'scan 0001').title, 'Registre d’état civil 1954');
    assert.equal(formWithOriginal(form({ description: 'Ma note' }), original(), '').description, 'Ma note');
});

test('Changer d’institution ou d’unité fait oublier le classement et le dossier déjà choisis ; sinon on les garde', () => {
    const chosen = form({ institutionId: 'autre', classificationNodeId: 'n1', dossierId: 'dos1' });
    const moved = formWithOriginal(chosen, original(), '');
    assert.equal(moved.classificationNodeId, '');
    assert.equal(moved.dossierId, '');
    const same = formWithOriginal(form({ institutionId: 'i1', departmentId: 'd1', classificationNodeId: 'n1', dossierId: 'dos1' }), original(), '');
    assert.equal(same.classificationNodeId, 'n1');
    assert.equal(same.dossierId, 'dos1');
});

test('Un original sans institution connue laisse le choix de la personne ; sinon l’origine est verrouillée', () => {
    const free = original({ institutionId: null, departmentId: null });
    const next = formWithOriginal(form({ institutionId: 'i2', departmentId: 'd2' }), free, '');
    assert.equal(next.institutionId, 'i2');
    assert.equal(next.departmentId, 'd2');
    assert.equal(originLocked(free), false);
    assert.equal(originLocked(original()), true);
    assert.equal(originLocked(null), false);
});

test('Un original sans unité donne une fiche sans unité : le serveur exige exactement la même origine', () => {
    const next = formWithOriginal(form({ institutionId: 'i1', departmentId: 'd9' }), original({ departmentId: null }), '');
    assert.equal(next.departmentId, '');
});
