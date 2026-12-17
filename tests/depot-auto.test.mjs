import test from 'node:test';
import assert from 'node:assert/strict';
import {
    STATE_LABELS, STATE_TABS, folderFor, readReportText, refusalText, sourceErrorText, sourceProblems,
} from '../.test-build/depotAuto.js';

// Ce que l'écran du dépôt automatique dit : chaque état du serveur a son libellé, un refus se lit en une phrase, un formulaire refuse ce que le serveur refuserait.
test('chaque état d’un fichier reçu a son libellé et son onglet', () => {
    assert.deepEqual(Object.keys(STATE_LABELS).sort(), ['ARCHIVE', 'DOUBLON', 'ECARTE', 'PRET', 'REFUSE']);
    assert.deepEqual([...STATE_TABS].sort(), Object.keys(STATE_LABELS).sort());
    assert.equal(STATE_TABS[0], 'PRET', 'on ouvre d’abord ce qui est à trier');
});

test('un refus se lit en une phrase, un code inconnu donne une phrase générale', () => {
    assert.match(refusalText('ANTIVIRUS_INFECTED'), /antivirus/);
    assert.match(refusalText('FILE_SIGNATURE_MISMATCH'), /extension/);
    assert.match(refusalText('INVALID_FILENAME'), /nom du fichier/);
    assert.match(refusalText('FILE_TOO_LARGE'), /volumineux/);
    assert.match(refusalText('QUELQUE_CHOSE'), /pas admissible/);
    assert.match(refusalText(null), /pas admissible/);
});

test('l’erreur d’une source dit que les fichiers attendent, sans rien d’inquiétant ni de technique', () => {
    assert.equal(sourceErrorText(null), null);
    assert.match(sourceErrorText('SCANNER_UNAVAILABLE'), /attendent/);
    assert.match(sourceErrorText('STORAGE_DISK_FULL'), /place/);
    assert.match(sourceErrorText('READ_FAILED'), /repris/);
    for (const code of ['SCANNER_UNAVAILABLE', 'STORAGE_DISK_FULL', 'STORED_CONTENT_MISMATCH', 'READ_FAILED'])
        assert.doesNotMatch(sourceErrorText(code), /[A-Z]{3,}_[A-Z]{3,}/, 'jamais un code brut');
});

test('le résumé d’une lecture dit ce qui est arrivé, et ce qui se passe quand rien n’arrive', () => {
    const none = { sources: 1, received: 0, duplicates: 0, refused: 0, postponed: 0, paused: 0 };
    assert.match(readReportText(none), /Aucun nouveau fichier/);
    assert.equal(readReportText({ ...none, received: 1 }), '1 fichier reçu.');
    assert.equal(readReportText({ ...none, received: 3, duplicates: 1, refused: 2 }), '3 fichiers reçus, 1 déjà reçu, 2 refusés.');
    assert.match(readReportText({ ...none, postponed: 1 }), /1 laissé pour plus tard/);
    assert.match(readReportText({ ...none, received: 2, paused: 1 }), /mise en pause/);
});

test('le nom du dossier proposé suit le code : minuscules, chiffres et tirets', () => {
    assert.equal(folderFor('SCAN-RH'), 'scan-rh');
    assert.equal(folderFor(' Scanner 2 '), 'scanner-2');
    assert.equal(folderFor('É/X'), 'x');
    assert.equal(folderFor('A'.repeat(60)).length, 40);
});

test('le formulaire d’une source refuse ce que le serveur refuserait', () => {
    const ok = { code: 'SCAN-RH', nom: 'Scanner des ressources humaines', maxFichiersHeure: '120' };
    assert.deepEqual(sourceProblems(ok, true), []);
    assert.equal(sourceProblems({ ...ok, code: 'a' }, true).length, 1, 'un code trop court');
    assert.equal(sourceProblems({ ...ok, code: '-DEBUT' }, true).length, 1, 'un code qui commence par un tiret');
    assert.equal(sourceProblems({ ...ok, nom: '  ' }, true).length, 1, 'un nom vide');
    assert.equal(sourceProblems({ ...ok, maxFichiersHeure: '0' }, true).length, 1, 'un plafond nul');
    assert.equal(sourceProblems({ ...ok, maxFichiersHeure: '10001' }, true).length, 1, 'un plafond trop haut');
    assert.equal(sourceProblems({ ...ok, maxFichiersHeure: '2,5' }, true).length, 1, 'un plafond non entier');
    assert.deepEqual(sourceProblems({ ...ok, maxFichiersHeure: '' }, true), [], 'le plafond est facultatif : le serveur met 120');
    // une source existante ne change pas de code : il n'est pas revérifié
    assert.deepEqual(sourceProblems({ ...ok, code: 'x' }, false), []);
});
