import test from 'node:test';
import assert from 'node:assert/strict';
import { assetLabel, distinctAssets, documentFileLabel, fileRoleLabel, outputTypeValue, OUTPUT_TYPES, OTHER_OUTPUT } from '../.test-build/elementFiles.js';
import { waiverLabel, waiversFor } from '../.test-build/waivers.js';
import { definitionLabel, startableDefinitions } from '../.test-build/workflowStart.js';
import { operationChoiceLabel, resumableOperations } from '../.test-build/acquisitionResume.js';

// Les écrans où l'on tapait un identifiant proposent maintenant des noms : ces tests fixent les règles de ce qu'on propose.

const asset = (fichierId, numeroPage, role = 'MAITRE_CONSERVATION') => ({ fichierId, numeroPage, mediaType: 'image/tiff', role });

test('un fichier d’un élément se nomme par sa page, son format et son rôle en français', () => {
    assert.equal(assetLabel(asset('f1', 3)), 'Page 3 · image/tiff · Fichier maître');
    assert.equal(assetLabel(asset('f2', null, 'DERIVE_CONSULTATION')), 'Fichier · image/tiff · Copie de consultation');
    assert.equal(fileRoleLabel('ROLE_NOUVEAU'), 'ROLE_NOUVEAU', 'un rôle inconnu reste lisible plutôt que de disparaître');
});

test('le serveur répète un fichier par dérivé : la liste n’en garde qu’un', () => {
    const items = [asset('f1', 1), asset('f1', 1), asset('f2', 2)];
    assert.deepEqual(distinctAssets(items).map(i => i.fichierId), ['f1', 'f2']);
});

test('un fichier du document se choisit par son nom d’origine', () => {
    assert.equal(documentFileLabel({ originalFilename: 'scan_0001.pdf', mediaType: 'application/pdf' }), 'scan_0001.pdf · application/pdf');
});

test('le type de sortie se choisit dans une liste ; seul « autre » laisse écrire', () => {
    assert.deepEqual(OUTPUT_TYPES.map(o => o.value), ['MAITRE', 'SOURCE', 'DERIVE']);
    assert.equal(outputTypeValue('MAITRE', 'ignoré'), 'MAITRE');
    assert.equal(outputTypeValue(OTHER_OUTPUT, '  OCR '), 'OCR');
    assert.equal(outputTypeValue(OTHER_OUTPUT, '   '), '', 'un type libre vide n’est pas envoyable');
});

const request = (over = {}) => ({
    id: 'r1', documentId: 'doc-1', dossierId: null, demandeurId: 'user-1', institutionId: 'i1', motif: 'Étude généalogique',
    statut: 'AUTORISEE', instructeurId: null, decisionMotif: null, dateDepot: '2026-11-10T09:00:00Z', dateDecision: '2026-11-12T09:00:00Z', versionLock: 0, ...over,
});

test('une dérogation ne se propose que si elle est autorisée, vise ce document et son demandeur est le bénéficiaire', () => {
    const all = [request(), request({ id: 'r2', statut: 'DEPOSEE' }), request({ id: 'r3', documentId: 'doc-2' }), request({ id: 'r4', demandeurId: 'user-2' }), request({ id: 'r5', statut: 'REFUSEE' })];
    assert.deepEqual(waiversFor(all, 'doc-1', 'user-1').map(r => r.id), ['r1']);
});

test('sans document ou sans bénéficiaire, aucune dérogation n’est proposée', () => {
    assert.deepEqual(waiversFor([request()], null, 'user-1'), []);
    assert.deepEqual(waiversFor([request()], 'doc-1', null), []);
});

test('une dérogation se nomme par son motif et sa date d’autorisation', () => {
    assert.match(waiverLabel(request()), /^Étude généalogique · autorisée le /);
    assert.equal(waiverLabel(request({ dateDecision: null })), 'Étude généalogique');
});

const definition = (over = {}) => ({ id: 'd1', code: 'CV-1', name: 'Circuit national', domain: 'DOCUMENT', version: 2, status: 'ACTIF', institutionId: null, effectiveFrom: '2026-01-01', effectiveTo: null, ...over });

test('seuls les circuits actifs des documents se désignent, par ordre alphabétique', () => {
    const list = [definition({ id: 'a', name: 'Zèbre' }), definition({ id: 'b', status: 'BROUILLON' }), definition({ id: 'c', domain: 'DOSSIER' }), definition({ id: 'd', name: 'Admission' }), definition({ id: 'e', status: 'RETIRE' })];
    assert.deepEqual(startableDefinitions(list).map(d => d.id), ['d', 'a']);
    assert.equal(definitionLabel(definition()), 'Circuit national (version 2)');
});

const operation = (id, over = {}) => ({ id, label: id + '.csv', state: 'PREVIEW', updatedAt: '2026-12-08T10:00:00Z', canResume: true, ...over });

test('on reprend les opérations reprenables, la plus récente d’abord', () => {
    const items = [operation('vieux', { updatedAt: '2026-11-01T10:00:00Z' }), operation('perdu', { canResume: false }), operation('recent', { updatedAt: '2026-12-09T10:00:00Z' })];
    assert.deepEqual(resumableOperations(items).map(i => i.id), ['recent', 'vieux']);
});

test('une opération se nomme par son fichier, son état et sa date', () => {
    assert.match(operationChoiceLabel(operation('registre'), 'À confirmer'), /^registre\.csv · À confirmer · /);
});
