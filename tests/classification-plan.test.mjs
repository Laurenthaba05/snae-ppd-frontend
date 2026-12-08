import test from 'node:test';
import assert from 'node:assert/strict';
import { loopedLines, parentFirst } from '../.test-build/hierarchy.js';
import { branchOf, orderedPlan, parentChoices } from '../.test-build/classificationPlan.js';
import { parsePlanTable } from '../.test-build/classificationImport.js';

const node = (id, parentId, over = {}) => ({
    id, parentId, institutionId: 'i1', code: id.toUpperCase(), libelle: 'Rubrique ' + id, statut: 'ACTIF', ordre: null, ...over
});
const plan = [node('a', null), node('a1', 'a'), node('a11', 'a1'), node('b', null), node('n', null, { institutionId: null })];

test('Le plan se lit en arbre ; une rubrique au parent inconnu reste visible', () => {
    assert.deepEqual(orderedPlan(plan).map(({ node: n, depth }) => n.id + ':' + depth), ['a:0', 'a1:1', 'a11:2', 'b:0', 'n:0']);
    assert.deepEqual(orderedPlan([node('x', 'absent')]).map(placed => placed.depth), [0]);
});

test('Une rubrique ne se range ni sous sa branche, ni sous une rubrique inactive ou d’un autre périmètre', () => {
    assert.deepEqual([...branchOf(plan, 'a')].sort(), ['a', 'a1', 'a11']);
    const others = [...plan, node('off', null, { statut: 'INACTIF' }), node('far', null, { institutionId: 'i2' })];
    assert.deepEqual(parentChoices(others, plan[0]).map(placed => placed.node.id), ['b', 'n']);
    assert.deepEqual(parentChoices(others, plan[4]).map(placed => placed.node.id), []);
});

test('Les boucles sont repérées et les parents créés d’abord', () => {
    assert.deepEqual([...loopedLines(new Map([[2, 3], [3, 2], [4, 2], [5, null]]))].sort(), [2, 3]);
    assert.deepEqual(parentFirst([2, 3, 4], new Map([[2, 4], [3, null], [4, null]])), [4, 2, 3]);
    assert.deepEqual(parentFirst([2], new Map([[2, 9], [9, null]])), [2]);
});

const known = {
    same: new Map([['1', { id: 'id-1', libelle: 'Administration' }]]),
    inherited: new Map([['NAT', { id: 'id-nat', libelle: 'National' }]])
};
const header = ['Code', 'Intitulé', 'Code du parent', 'Type', 'Description', 'Ordre'];

test('Un plan se lit dans n’importe quel ordre ; l’existant sert de parent et n’est pas modifié', () => {
    const parsed = parsePlanTable([header,
        ['1.1.1', 'Courrier', '1.1', '', '', ''],
        ['1.1', 'Secrétariat', '1', 'SERIE', 'Notes', '2'],
        ['1', 'Administration générale', '', '', '', ''],
        ['RH', 'Personnel', 'nat', '', '', '']], known);
    assert.equal(parsed.fatal, null);
    assert.deepEqual(parsed.rows.map(row => row.status), ['create', 'create', 'present', 'create']);
    assert.deepEqual(parsed.order, [3, 2, 5]);
    assert.match(parsed.rows[2].messages[0], /sous l’intitulé « Administration »/);
    assert.deepEqual(parsed.rows[1].parent, { kind: 'existing', id: 'id-1', code: '1' });
    assert.deepEqual(parsed.rows[1].body, { code: '1.1', libelle: 'Secrétariat', typeNoeud: 'SERIE', description: 'Notes', ordre: 2 });
    assert.equal(parsed.rows[0].body.typeNoeud, 'RUBRIQUE');
});

test('Chaque ligne refusée dit pourquoi, et ses rubriques filles aussi', () => {
    const parsed = parsePlanTable([header,
        ['2', '', '', '', '', ''],
        ['2.1', 'Fille', '2', '', '', ''],
        ['3', 'Doublon', '', '', '', ''],
        ['3', 'Doublon bis', '', '', '', ''],
        ['4', 'Sans parent', '9', '', '', 'x'],
        ['5', 'Boucle', '6', '', '', ''],
        ['6', 'Boucle', '5', '', '', '']], known);
    assert.deepEqual(parsed.rows.map(row => row.status), ['error', 'error', 'create', 'error', 'error', 'error', 'error']);
    assert.match(parsed.rows[1].messages[0], /est écartée?/);
    assert.match(parsed.rows[3].messages[0], /déjà utilisé à la ligne 4/);
    assert.deepEqual(parsed.order, [4]);
});

test('Un fichier inutilisable le dit en une phrase', () => {
    assert.match(parsePlanTable([['Nom']], known).fatal, /Colonnes obligatoires/);
    assert.match(parsePlanTable([header], known).fatal, /aucune rubrique/);
});
