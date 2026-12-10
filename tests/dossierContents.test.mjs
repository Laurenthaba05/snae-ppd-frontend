import test from 'node:test';
import assert from 'node:assert/strict';
import { ancestorsOf, emptyHint, folderCount, isClosed } from '../.test-build/dossierContents.js';

// La page d'un dossier : ce qu'on dit d'un sous-dossier, d'un dossier vide, et d'où l'on se trouve.

test('un sous-dossier annonce ce qu’il contient directement', () => {
    assert.deepEqual(folderCount({ directSubDossiers: 0, directDocuments: 0 }), ['vide']);
    assert.deepEqual(folderCount({ directSubDossiers: 0, directDocuments: 1 }), ['1 document']);
    assert.deepEqual(folderCount({ directSubDossiers: 2, directDocuments: 3 }), ['2 sous-dossiers', '3 documents']);
});

test('un dossier vide dit quoi faire selon ce qui est permis, et se tait sur l’ajout quand il est clos', () => {
    assert.equal(isClosed({ businessStatus: 'CLOS' }), true);
    assert.match(emptyHint(true, true, true), /clos/);
    assert.match(emptyHint(false, true, true), /document, ou créez un sous-dossier/);
    assert.equal(emptyHint(false, true, false), 'Ajoutez-y un document.');
    assert.match(emptyHint(false, false, true), /^Créez un sous-dossier/);
    assert.equal(emptyHint(false, false, false), 'Rien à afficher pour le moment.');
});

test('les dossiers qui contiennent se lisent du plus haut au plus proche, et s’arrêtent à l’illisible', async () => {
    const all = { b: { id: 'b', parentId: 'a' }, a: { id: 'a', parentId: null } };
    const read = async id => all[id] ?? Promise.reject(new Error('refusé'));
    assert.deepEqual((await ancestorsOf('b', read)).items.map(d => d.id), ['a', 'b']);
    assert.deepEqual(await ancestorsOf(null, read), { items: [], truncated: false });
    const hidden = await ancestorsOf('b', async id => id === 'b' ? { id: 'b', parentId: 'secret' } : Promise.reject(new Error('refusé')));
    assert.deepEqual([hidden.items.map(d => d.id), hidden.truncated], [['b'], true]);
});

test('une hiérarchie qui boucle ne fait pas tourner sans fin', async () => {
    const { items } = await ancestorsOf('x', async () => ({ id: 'x', parentId: 'x' }));
    assert.equal(items.length, 8);
});
