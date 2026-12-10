import test from 'node:test';
import assert from 'node:assert/strict';
import { currentEvent, retentionSituation } from '../.test-build/retentionSituation.js';

const ALL = new Set(['close', 'schedule', 'rules', 'propose', 'validate', 'execute']);
const event = (patch = {}) => ({
    id: 'e1', status: 'PLANIFIE', baseDate: '2026-03-12', dueDate: '2036-03-12', closedAt: null, intermediatePhaseDate: null, ...patch });
const disposition = (patch = {}) => ({
    id: 'd1', decision: 'ELIMINER', status: 'PROPOSEE', proposedBy: 'u1', validatedBy: null, executedBy: null,
    proposedAt: '2036-03-15T09:00:00Z', validatedAt: null, executedAt: null, ...patch });
const planning = (patch = {}) => ({
    documentClosed: true, scheduled: false, rule: { triggerEventTypeId: null }, baseDate: '2026-03-12', dueDate: '2036-03-12',
    blockers: [], ...patch });
const facts = (patch = {}) => ({
    businessStatus: 'CLOS', events: [], planning: planning(), dispositions: [], held: false, me: 'u9', rights: ALL, ...patch });
const decided = (status, patch = {}, extra = {}) => retentionSituation(facts({
    events: [event({ status: 'EN_DECISION' })], dispositions: [disposition({ status, ...patch })], ...extra }));
const states = situation => situation.steps.map(step => step.state);

test('l’échéance courante est l’ouverte la plus proche ; une annulée ne compte pas', () => {
    const events = [event({ id: 'a', status: 'ANNULE' }), event({ id: 'b', dueDate: '2040-01-01' }), event({ id: 'c' })];
    assert.equal(currentEvent(events).id, 'c');
    assert.equal(currentEvent([events[0]]), undefined);
    assert.equal(currentEvent([event({ id: 'x', status: 'CLOTURE', closedAt: '2030-01-01' })]).id, 'x');
});

test('un document pas clos : le dire et proposer de le clore, puis la règle si elle manque', () => {
    const draft = retentionSituation(facts({
        businessStatus: 'BROUILLON',
        planning: planning({ documentClosed: false, rule: null, blockers: ['DOCUMENT_NOT_CLOSED', 'NO_APPLICABLE_RULE'] })
    }));
    assert.equal(draft.title, 'Pas encore de date de fin de conservation');
    assert.equal(draft.gesture, 'close');
    assert.equal(draft.secondary, 'configure');
    assert.equal(draft.checks, true);
});

test('clos mais bloqué : seul un geste utile est proposé', () => {
    const waiting = retentionSituation(facts({
        planning: planning({ rule: { triggerEventTypeId: 't1' }, blockers: ['EVENT_NOT_DECLARED'] }) }));
    assert.equal(waiting.gesture, 'declare');
    const dateMissing = retentionSituation(facts({ planning: planning({ blockers: ['BASE_DATE_MISSING'] }) }));
    assert.equal(dateMissing.gesture, undefined);
});

test('tout est prêt : planifier ; sans l’état du serveur, les anciens gestes restent', () => {
    assert.equal(retentionSituation(facts()).gesture, 'schedule');
    assert.equal(retentionSituation(facts({ planning: null })).gesture, 'schedule');
    assert.equal(retentionSituation(facts({ planning: null, businessStatus: 'BROUILLON' })).gesture, 'close');
    assert.equal(retentionSituation(facts({ rights: new Set() })).gesture, undefined);
});

test('planifié : la date jusqu’à laquelle garder, sans geste', () => {
    const view = retentionSituation(facts({ events: [event()] }));
    assert.equal(view.title, 'À conserver jusqu’au 12 mars 2036');
    assert.equal(view.gesture, undefined);
    assert.deepEqual(states(view), ['done', 'current', 'todo', 'todo', 'todo']);
});

test('échéance atteinte : proposer, et dire qu’une proposition a été rejetée', () => {
    const view = retentionSituation(facts({
        events: [event({ status: 'ECHEANCE' })], dispositions: [disposition({ status: 'REJETEE' })] }));
    assert.equal(view.gesture, 'propose');
    assert.match(view.detail, /rejetée/);
    assert.deepEqual(states(view), ['done', 'done', 'current', 'todo', 'todo']);
});

test('trois personnes différentes : ni validation par le proposant, ni exécution par le proposant ou le valideur', () => {
    assert.equal(decided('PROPOSEE').gesture, 'validate');
    const mine = decided('PROPOSEE', {}, { me: 'u1' });
    assert.equal(mine.gesture, undefined);
    assert.match(mine.note, /autre personne/);
    assert.equal(decided('VALIDEE', { validatedBy: 'u2' }).gesture, 'execute');
    assert.equal(decided('VALIDEE', { validatedBy: 'u2' }, { me: 'u2' }).gesture, undefined);
    assert.equal(decided('VALIDEE', { validatedBy: 'u2' }, { me: 'u1' }).gesture, undefined);
    assert.equal(decided('VALIDEE', { validatedBy: 'u2', decision: 'REEXAMINER' }).gesture, 'reexamine');
    assert.deepEqual(states(decided('PROPOSEE')), ['done', 'done', 'done', 'current', 'todo']);
});

test('un gel légal retire tout geste de décision', () => {
    assert.equal(decided('PROPOSEE', {}, { held: true }).gesture, undefined);
    const due = retentionSituation(facts({ events: [event({ status: 'ECHEANCE' })], held: true }));
    assert.equal(due.gesture, undefined);
});

test('échéance close : ce qui a été fait ; sans décision lue, pas de chemin inventé', () => {
    const closed = [event({ status: 'CLOTURE', closedAt: '2036-03-20T10:00:00Z' })];
    const done = retentionSituation(facts({
        events: closed, dispositions: [disposition({ status: 'EXECUTEE', executedAt: '2036-03-20T10:00:00Z' })] }));
    assert.equal(done.title, 'Document éliminé le 20 mars 2036');
    assert.deepEqual(states(done), ['done', 'done', 'done', 'done', 'done']);
    const unknown = retentionSituation(facts({ events: closed }));
    assert.equal(unknown.title, 'Échéance close');
    assert.equal(unknown.steps, undefined);
});
