import test from 'node:test';
import assert from 'node:assert/strict';
import { elementRequest, emptyElementForm, formWithArchive, hasSource } from '../.test-build/digitizationElement.js';

// Créer un élément à numériser : ce que l'original papier propose, ce qui suffit pour créer, et la requête envoyée.

const PROJECT = '11111111-1111-4111-8111-111111111111';
const DOC = '22222222-2222-4222-8222-222222222222';
const archive = (more = {}) => ({
    id: '33333333-3333-4333-8333-333333333333', cote: 'B-12', intitule: 'Registre d’état civil 1954', description: null,
    institutionId: 'inst', departmentId: null, place: 'Magasin 1 › Travée 4', ...more,
});

test('sans original ni document, on ne peut pas créer ; l’un des deux suffit', () => {
    assert.equal(hasSource(emptyElementForm()), false);
    assert.equal(hasSource({ ...emptyElementForm(), archive: archive() }), true);
    assert.equal(hasSource({ ...emptyElementForm(), documentId: DOC }), true);
});

test('choisir un original propose sa cote et son intitulé comme description de la source', () => {
    const form = formWithArchive(emptyElementForm(), archive());
    assert.equal(form.descriptionSource, 'B-12 · Registre d’état civil 1954');
    assert.equal(form.archive.cote, 'B-12');
});

test('une description saisie par la personne n’est jamais remplacée', () => {
    const form = formWithArchive({ ...emptyElementForm(), descriptionSource: 'Les registres de la mairie' }, archive());
    assert.equal(form.descriptionSource, 'Les registres de la mairie');
});

test('changer d’original remplace seulement notre propre proposition', () => {
    const first = formWithArchive(emptyElementForm(), archive());
    const second = formWithArchive(first, archive({ cote: 'B-13', intitule: 'Registre 1955' }));
    assert.equal(second.descriptionSource, 'B-13 · Registre 1955');
    const typed = formWithArchive({ ...first, descriptionSource: first.descriptionSource + ' (abîmé)' }, archive({ cote: 'B-13', intitule: null }));
    assert.equal(typed.descriptionSource, 'B-12 · Registre d’état civil 1954 (abîmé)');
});

test('retirer l’original efface notre proposition mais pas une description saisie', () => {
    const proposed = formWithArchive(emptyElementForm(), archive());
    assert.equal(formWithArchive(proposed, null).descriptionSource, '');
    assert.equal(formWithArchive(proposed, null).archive, null);
    const typed = { ...proposed, descriptionSource: 'Autre texte' };
    assert.equal(formWithArchive(typed, null).descriptionSource, 'Autre texte');
});

test('le document déjà relié à l’original est proposé, sans écraser un document déjà choisi', () => {
    assert.equal(formWithArchive(emptyElementForm(), archive({ documentId: DOC })).documentId, DOC);
    const other = '44444444-4444-4444-8444-444444444444';
    assert.equal(formWithArchive({ ...emptyElementForm(), documentId: other }, archive({ documentId: DOC })).documentId, other);
    assert.equal(formWithArchive(emptyElementForm(), archive()).documentId, null);
});

test('la requête porte les identifiants choisis, et des valeurs nulles pour ce qui est vide', () => {
    const form = { ...formWithArchive(emptyElementForm(), archive()), lotId: '', pagesAttendues: ' 120 ', rectoVerso: true };
    assert.deepEqual(elementRequest(PROJECT, form), {
        projetNumerisationId: PROJECT, archivePhysiqueId: '33333333-3333-4333-8333-333333333333', documentId: null,
        descriptionSource: 'B-12 · Registre d’état civil 1954', lotId: null, pagesAttendues: 120, rectoVerso: true,
    });
    assert.deepEqual(elementRequest(PROJECT, { ...emptyElementForm(), documentId: DOC }), {
        projetNumerisationId: PROJECT, archivePhysiqueId: null, documentId: DOC, descriptionSource: null, lotId: null, pagesAttendues: null, rectoVerso: false,
    });
});
