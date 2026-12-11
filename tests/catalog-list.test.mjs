import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_FILTERS, activeFilterChips, catalogParams, hasFilters, isDepartment, isInstitution, isRole, isUser, overviewParams, statusTabs, userCountLine,
    userName, userWarnings }
    from '../.test-build/catalogList.js';

// Les listes d'administration : ce que l'écran envoie au serveur, les pastilles de filtre, les onglets de statut et les manques d'un compte.
const filters = (over = {}) => ({ ...NO_FILTERS, ...over });
const overview = (over = {}) => ({ total: 11, active: 11, inactive: 0, suspended: 0, archived: 0, human: 11, service: 0, missingEmail: 0, missingSso: 0, missingName: 1, ...over });

test('Une valeur vide n’est jamais envoyée, et la recherche est rognée', () => {
    assert.deepEqual(catalogParams('roles', {}, filters({ q: '  gestion ', status: 'ACTIF' }), 2, 50), { page: 2, size: 50, q: 'gestion', status: 'ACTIF' });
    assert.deepEqual(catalogParams('roles', {}, NO_FILTERS, 0, 20), { page: 0, size: 20 });
});

test('Les rôles ignorent le périmètre, les institutions n’en gardent que l’institution, les autres listes le suivent en entier', () => {
    const scope = { institutionId: 'i1', departmentId: 'd1' };
    assert.deepEqual(catalogParams('roles', scope, NO_FILTERS, 0, 20), { page: 0, size: 20 });
    assert.deepEqual(catalogParams('institutions', scope, NO_FILTERS, 0, 20), { page: 0, size: 20, institutionId: 'i1' });
    assert.deepEqual(catalogParams('departments', scope, NO_FILTERS, 0, 20), { page: 0, size: 20, institutionId: 'i1', departmentId: 'd1' });
    assert.deepEqual(catalogParams('institutions', { institutionId: null }, NO_FILTERS, 0, 20), { page: 0, size: 20, institutionId: null });
});

test('Les filtres propres aux comptes ne partent que pour les comptes', () => {
    const all = filters({ accountType: 'USER', accountScope: 'INSTITUTION', completeness: 'MISSING_EMAIL' });
    assert.deepEqual(catalogParams('users', {}, all, 0, 20), { page: 0, size: 20, accountType: 'USER', accountScope: 'INSTITUTION', completeness: 'MISSING_EMAIL' });
    assert.deepEqual(catalogParams('institutions', {}, all, 0, 20), { page: 0, size: 20, institutionId: undefined });
});

test('Les compteurs de comptes gardent les filtres sauf le statut, que chaque onglet compte à part', () => {
    const chosen = filters({ q: 'barry', status: 'SUSPENDU', accountType: 'USER' });
    assert.deepEqual(overviewParams({ institutionId: 'i1' }, chosen), { institutionId: 'i1', q: 'barry', accountType: 'USER' });
});

test('Des filtres à effacer : tout réglage non vide en compte, une recherche faite d’espaces non', () => {
    assert.equal(hasFilters(NO_FILTERS), false);
    assert.equal(hasFilters(filters({ q: '   ' })), false);
    assert.equal(hasFilters(filters({ status: 'ACTIF' })), true);
});

test('Une pastille par filtre de compte actif, dans l’ordre ; le statut et la recherche n’en ont pas', () => {
    assert.deepEqual(activeFilterChips(filters({ q: 'x', status: 'ACTIF' })), []);
    assert.deepEqual(activeFilterChips(filters({ accountType: 'SERVICE', accountScope: 'DEPARTEMENT', completeness: 'MISSING_SSO' })), [
        { key: 'accountType', text: 'Comptes techniques' },
        { key: 'accountScope', prefix: 'Portée :', text: 'Département' },
        { key: 'completeness', text: 'Sans identifiant SSO' }]);
    assert.deepEqual(activeFilterChips(filters({ accountType: 'AUTRE' })), [{ key: 'accountType', text: 'AUTRE' }]);
});

test('Un compte ne dit que ce qui lui manque : son nom, son identifiant de connexion', () => {
    assert.equal(userName({ prenom: 'Aïssatou', nom: 'Barry' }), 'Aïssatou Barry');
    assert.equal(userName({ prenom: null, nom: 'Barry' }), 'Barry');
    assert.equal(userName({ prenom: null, nom: null }), '');
    assert.deepEqual(userWarnings({ prenom: 'A', nom: 'B', ssoId: 'sujet-1' }), []);
    assert.deepEqual(userWarnings({ prenom: null, nom: ' ', ssoId: '  ' }), ['Nom manquant', 'Sans identifiant de connexion']);
    assert.deepEqual(userWarnings({ prenom: 'A', nom: null, ssoId: null }), ['Sans identifiant de connexion']);
});

test('Les onglets de statut portent les compteurs du serveur, « Tous » en premier', () => {
    assert.deepEqual(statusTabs(overview({ active: 8, suspended: 2, inactive: 1 })), [
        { value: '', text: 'Tous', count: 11 }, { value: 'ACTIF', text: 'Actifs', count: 8 }, { value: 'SUSPENDU', text: 'Suspendus', count: 2 },
        { value: 'INACTIF', text: 'Inactifs', count: 1 }, { value: 'ARCHIVE', text: 'Archivés', count: 0 }]);
});

test('La ligne sous le titre dit l’effectif du périmètre, ou combien de comptes correspondent à la recherche', () => {
    assert.equal(userCountLine(11, false), '11 comptes');
    assert.equal(userCountLine(1, false), '1 compte');
    assert.equal(userCountLine(0, false), 'Aucun compte dans ce périmètre');
    assert.equal(userCountLine(3, true), '3 comptes correspondant à la recherche');
    assert.equal(userCountLine(1, true), '1 compte correspondant à la recherche');
    assert.equal(userCountLine(0, true), 'Aucun compte ne correspond à la recherche');
});

test('Sans compteurs, les onglets de statut restent là, sans nombre', () => {
    assert.deepEqual(statusTabs(null).map(tab => [tab.value, tab.count]), [['', null], ['ACTIF', null], ['SUSPENDU', null], ['INACTIF', null], ['ARCHIVE', null]]);
});

test('Une ligne de liste se reconnaît à ce qu\u2019elle porte', () => {
    const user = { accountType: 'USER' }, institution = { typeInstitution: 'MINISTERE' }, department = { typeUnite: null }, role = { code: 'R', scope: 'NATIONAL' };
    assert.deepEqual([user, institution, department, role].map(item => [isUser(item), isInstitution(item), isDepartment(item), isRole(item)]),
        [[true, false, false, false], [false, true, false, false], [false, false, true, false], [false, false, false, true]]);
});
