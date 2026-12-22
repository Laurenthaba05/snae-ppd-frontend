import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoleTemplates, installedCount, installedLine, TEMPLATE_SCOPES } from '../.test-build/roleTemplates.js';

const raw = (over = {}) => ({ code: 'AGENT_VERSANT', name: 'Agent du service versant', description: 'Dépose.', scope: 'INSTITUTION',
    permissions: ['DOCUMENT_READ'], installed: false, roleId: null, missingPermissions: [], ...over });

test('Les rôles types du serveur sont relus tels quels', () => {
    const [item] = parseRoleTemplates([raw()]);
    assert.deepEqual(item, { code: 'AGENT_VERSANT', name: 'Agent du service versant', description: 'Dépose.', scope: 'INSTITUTION',
        permissions: ['DOCUMENT_READ'], installed: false, roleId: null, missingPermissions: [] });
});

test('Un rôle installé garde l’identifiant de son rôle, une absence de liste de manquantes vaut liste vide', () => {
    const [item] = parseRoleTemplates([raw({ installed: true, roleId: 'r1', missingPermissions: undefined })]);
    assert.equal(item.roleId, 'r1');
    assert.deepEqual(item.missingPermissions, []);
});

test('Une réponse de forme inattendue est une erreur dite, jamais un écran à moitié vide', () => {
    assert.throws(() => parseRoleTemplates({}), /invalide/);
    assert.throws(() => parseRoleTemplates([raw({ scope: 'GALAXIE' })]), /AGENT_VERSANT/);
    assert.throws(() => parseRoleTemplates([raw({ installed: 'oui' })]), /invalide/);
    assert.throws(() => parseRoleTemplates([raw({ permissions: [1] })]), /permissions/);
    assert.throws(() => parseRoleTemplates([null]), /invalide/);
});

test('Le résumé dit combien de modèles sont installés, et rien quand il n’y en a aucun', () => {
    const list = parseRoleTemplates([raw(), raw({ code: 'B', installed: true }), raw({ code: 'C', installed: true })]);
    assert.equal(installedCount(list), 2);
    assert.equal(installedLine(list), '2 sur 3 installés');
    assert.equal(installedLine([]), '');
});

test('Chaque portée a son libellé', () => {
    assert.deepEqual(Object.keys(TEMPLATE_SCOPES), ['NATIONAL', 'INSTITUTION', 'DEPARTEMENT']);
});

import { describePermissions } from '../.test-build/roleTemplates.js';

const catalog = [
    { code: 'DOCUMENT_READ', description: 'Lire un document', domain: 'RECORDS' },
    { code: 'DOSSIER_READ', description: 'Consulter un dossier', domain: 'RECORDS' },
    { code: 'SEARCH_READ', description: 'Rechercher', domain: 'SEARCH' },
    { code: 'MUET', description: null, domain: 'SEARCH' }
];

test('Les permissions d’un rôle type se disent en phrases, rangées par domaine lisible', () => {
    const groups = describePermissions(['SEARCH_READ', 'DOSSIER_READ', 'DOCUMENT_READ'], catalog);
    assert.deepEqual(groups.map(group => group.label), ['Documents et dossiers', 'Recherche']);
    assert.deepEqual(groups[0].lines.map(line => line.text), ['Consulter un dossier', 'Lire un document']);
    assert.deepEqual(groups[0].lines.map(line => line.code), ['DOSSIER_READ', 'DOCUMENT_READ']);
});

test('Un droit sans description garde son code ; un droit hors catalogue va en dernier, avec les autres droits', () => {
    const groups = describePermissions(['INCONNU_X', 'MUET', 'DOCUMENT_READ'], catalog);
    assert.deepEqual(groups.map(group => group.label), ['Documents et dossiers', 'Recherche', 'Autres droits']);
    assert.equal(groups[1].lines[0].text, 'MUET');
    assert.deepEqual(groups[2].lines, [{ code: 'INCONNU_X', text: 'INCONNU_X' }]);
});

test('Sans catalogue (chargement raté), tous les codes restent lisibles dans « Autres droits »', () => {
    const groups = describePermissions(['B_X', 'A_X'], []);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].label, 'Autres droits');
    assert.deepEqual(groups[0].lines.map(line => line.text), ['A_X', 'B_X']);
});
