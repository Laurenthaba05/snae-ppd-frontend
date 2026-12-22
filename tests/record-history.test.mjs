import test from 'node:test';
import assert from 'node:assert/strict';
import { historyDays, historyIcon, historyNote, historyOutcome, historyPhrase, historyThemes, historyTime } from '../.test-build/recordHistory.js';

const entry = (action, patch = {}, subject = null) => ({
    theme: 'RECORD', actorName: 'Awa Camara', subject,
    event: { id: action, action, objectType: 'DOCUMENT', actorType: 'USER', result: 'SUCCES', after: null,
        occurredAt: '2026-12-10T10:42:00Z', ...patch } });

test('une action s’écrit en phrase, avec le nom de ce qui est concerné quand le journal le connaît', () => {
    assert.equal(historyPhrase(entry('DOCUMENT_CREATE')), 'a créé le document');
    assert.equal(historyPhrase(entry('FILE_VALIDATE', {}, 'arrete.pdf')), 'a validé le fichier « arrete.pdf »');
    assert.equal(historyPhrase(entry('FILE_VALIDATE')), 'a validé un fichier');
    assert.equal(historyPhrase(entry('WORKFLOW_TASK_COMPLETE', {}, 'Vérification')), 'a terminé l’étape « Vérification »');
    assert.equal(historyPhrase(entry('ACTION_PAS_ENCORE_CONNUE')), 'a effectué l’action ACTION_PAS_ENCORE_CONNUE');
});

test('la précision dit la rubrique, la nature en toutes lettres et le motif écrit', () => {
    assert.equal(historyNote(entry('DOCUMENT_CLASSIFY', {}, 'Actes réglementaires')), 'Rubrique « Actes réglementaires »');
    assert.equal(historyNote(entry('DOCUMENT_CLASSIFY')), null);
    const restriction = { objectType: 'RESTRICTION_ACCES', after: { motif: 'Dossier en cours' } };
    assert.equal(historyNote(entry('RIGHTS_RESTRICTION_OPEN', restriction, 'CONFIDENTIEL')), 'Confidentiel — Dossier en cours');
    const decision = { objectType: 'DISPOSITION_ACTION' };
    assert.equal(historyNote(entry('DISPOSITION_PROPOSE', decision, 'CONSERVER_DEFINITIVEMENT')), 'Conserver définitivement');
    assert.equal(historyNote(entry('DOCUMENT_CORRECT', { after: { data: { reason: ' Date erronée ' } } })), 'Date erronée');
    assert.equal(historyNote(entry('FILE_VALIDATE', { objectType: 'FICHIER', after: { motif: 3 } }, 'a.pdf')), null);
});

test('la consultation d’un objet confidentiel ou secret dit son niveau, et la recherche qui l’a montré', () => {
    assert.equal(historyPhrase(entry('DOCUMENT_READ')), 'a consulté le document');
    assert.equal(historyPhrase(entry('DOSSIER_READ', { objectType: 'DOSSIER' })), 'a consulté le dossier');
    assert.equal(historyNote(entry('DOCUMENT_READ', { after: { niveau: 'SECRET', porte: 'GET /api/v1/documents/{id}' } })), 'Secret');
    assert.equal(historyNote(entry('DOCUMENT_READ', { after: { niveau: 'CONFIDENTIEL', requete: 'arrêté 2019' } })),
        'Confidentiel — trouvé par la recherche « arrêté 2019 »');
    assert.equal(historyNote(entry('DOCUMENT_READ')), null);
    assert.equal(historyIcon(entry('DOCUMENT_READ')), 'eye');
});

test('seul ce qui n’a pas réussi se signale', () => {
    assert.equal(historyOutcome('SUCCES'), null);
    assert.equal(historyOutcome('REFUSE'), 'Refusé');
    assert.equal(historyOutcome('ECHEC'), 'Échec');
    assert.equal(historyIcon(entry('FILE_VALIDATE', { result: 'ECHEC' })), 'alert');
    assert.equal(historyIcon(entry('FILE_DOWNLOAD_AUTHORIZED')), 'eye');
    assert.equal(historyIcon({ ...entry('WORKFLOW_START'), theme: 'PROCESSING' }), 'send');
});

test('les actions se groupent par jour, en temps universel', () => {
    const at = (id, occurredAt) => entry(id, { occurredAt });
    const days = historyDays([at('A', '2026-12-10T00:05:00Z'), at('B', '2026-12-09T23:55:00Z'), at('C', '2026-12-09T08:00:00Z'),
        at('D', '2026-04-03T09:50:00Z')], new Date('2026-12-10T12:00:00Z'));
    assert.deepEqual(days.map(day => [day.label, day.entries.length]), [['Aujourd’hui', 1], ['Hier', 2], ['3 avril 2026', 1]]);
    assert.equal(historyTime('2026-04-03T09:50:00Z'), '09:50');
});

test('un dossier n’a ni la rubrique des fichiers ni celle des accès', () => {
    assert.deepEqual(historyThemes('DOCUMENT').map(t => t.value), [null, 'RECORD', 'FILES', 'PROCESSING', 'ACCESS', 'RETENTION']);
    assert.deepEqual(historyThemes('DOSSIER').map(t => t.value), [null, 'RECORD', 'PROCESSING', 'RETENTION']);
});
