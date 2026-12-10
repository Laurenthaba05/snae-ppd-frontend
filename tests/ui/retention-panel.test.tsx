import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/core/http';
import type { RetentionPlanning } from '../../src/core/types';
const DOC = '80f0f431-a8f1-4da0-b0b2-bbca91b9a739';
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: null as unknown, allowed: new Set<string>(),
    retention: {
        documentEvents: vi.fn(), planning: vi.fn(), schedule: vi.fn(), command: vi.fn(), triggerEvents: vi.fn(), triggerEventTypes: vi.fn(),
        eventDispositions: vi.fn(), documentIntermediate: vi.fn(), documentTransfer: vi.fn(), documentSampling: vi.fn(), documentHolds: vi.fn()
    },
    records: { command: vi.fn(), documentTypes: vi.fn(), document: vi.fn(), classify: vi.fn() },
    classification: { nodes: vi.fn() },
    api: { get: vi.fn(), list: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }), RecordWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../src/ui/names', () => ({
    EntityName: ({ id }: { id: string }) => <>{'Agent ' + id.slice(0, 2)}</>, useEntityName: () => ({ name: null, loading: false })
}));
import { DocumentConservation } from '../../src/ui/DocumentConservation';

const rule = { code: 'CONS-10', label: 'Conservation 10 ans', scope: 'INSTITUTION', versionNumber: 1, trigger: 'DATE_CLOTURE_DOCUMENT', duration: 10, unit: 'ANNEES', finalDisposition: 'CONSERVER_DEFINITIVEMENT' };
const planning = (extra: Partial<RetentionPlanning> = {}): RetentionPlanning => ({ documentClosed: true, scheduled: false, rule, baseDate: '2026-10-05', dueDate: '2036-10-05', blockers: [], ...extra });
const reads = { retention: true, holds: false, heritage: false, ark: false, arkManage: false, premis: false, premisManage: false, packages: false };
const panel = (status: string, onChanged = vi.fn(), over: Partial<typeof reads> = {}) => render(<DocumentConservation
    document={{ id: DOC, businessStatus: status, reference: 'DOC-1', dossierId: null } as never} institutionId={INST}
    reads={{ ...reads, ...over }} onDocumentChanged={onChanged} />);

beforeEach(() => {
    fixture.epoch += 1;
    fixture.allowed = new Set(['DOCUMENT_CLOSE', 'RETENTION_SCHEDULE', 'RETENTION_RULE_MANAGE']);
    for (const fn of [...Object.values(fixture.retention), ...Object.values(fixture.records), ...Object.values(fixture.classification), ...Object.values(fixture.api)]) fn.mockReset();
    fixture.retention.triggerEvents.mockResolvedValue([]);
    fixture.retention.triggerEventTypes.mockResolvedValue([]);
    fixture.retention.documentEvents.mockResolvedValue([]);
    fixture.retention.eventDispositions.mockResolvedValue([]);
    fixture.retention.documentHolds.mockResolvedValue([]);
    for (const read of [fixture.retention.documentIntermediate, fixture.retention.documentTransfer, fixture.retention.documentSampling]) {
        read.mockResolvedValue(null);
    }
    fixture.retention.planning.mockResolvedValue(planning());
    fixture.retention.schedule.mockResolvedValue({});
    fixture.records.command.mockResolvedValue({});
    fixture.records.documentTypes.mockResolvedValue([{ id: 't-rapport', code: 'RAPPORT', label: 'Rapport', family: null, status: 'ACTIF' }]);
    fixture.classification.nodes.mockResolvedValue([]);
    fixture.records.document.mockResolvedValue({ institutionId: INST, departmentId: null, classificationNodeId: 'deja' });
    fixture.records.classify.mockResolvedValue({});
});

it('un document en brouillon dit ce qui manque : le document à clore et la règle qui ne s’applique pas', async () => {
    fixture.retention.planning.mockResolvedValue(planning({ documentClosed: false, rule: null, baseDate: null, dueDate: null, blockers: ['DOCUMENT_NOT_CLOSED', 'NO_APPLICABLE_RULE'] }));
    panel('BROUILLON');
    const box = await screen.findByRole('status', { name: 'Situation de la conservation' });
    expect(screen.getByText('Pas encore de date de fin de conservation')).toBeTruthy();
    expect(within(box).getByText(/n’est pas encore clos/)).toBeTruthy();
    expect(within(box).getByText(/Aucune règle active ne s’applique à ce document/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clore le document' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Planifier la conservation' })).toBeNull();
});

it('une règle applicable dont la date de départ manque est signalée avec le déclencheur en clair', async () => {
    fixture.retention.planning.mockResolvedValue(planning({ rule: { ...rule, trigger: 'DATE_ARCHIVAGE' }, baseDate: null, dueDate: null, blockers: ['BASE_DATE_MISSING'] }));
    panel('CLOS');
    const box = await screen.findByRole('status', { name: 'Situation de la conservation' });
    expect(within(box).getByText('CONS-10', { selector: 'strong' })).toBeTruthy();
    expect(within(box).getByText(/Le délai part de la date d’archivage, et cette date n’existe pas encore/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Planifier la conservation' })).toBeNull();
    expect(document.body.textContent).not.toContain('BASE_DATE_MISSING');
});

it('quand tout est prêt, la règle, la date de départ et l’échéance prévue s’affichent et la planification est possible', async () => {
    panel('CLOS');
    const box = await screen.findByRole('status', { name: 'Situation de la conservation' });
    expect(within(box).getByText(/10 ans après la clôture du document, puis conserver définitivement/)).toBeTruthy();
    expect(within(box).getByText('5 octobre 2036', { selector: 'strong' })).toBeTruthy();
    expect(screen.getByText('Prêt à planifier la conservation')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Planifier la conservation' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fixture.retention.documentEvents.mockResolvedValue([{ id: 'e1', documentId: DOC, dossierId: null, ruleVersionId: 'v1', institutionId: INST, departmentId: null, baseDate: '2026-10-05', dueDate: '2036-10-05', status: 'PLANIFIE', suspendedFromStatus: null, suspendedAt: null, reviewCount: 0, closedAt: null, version: 0 }]);
    fireEvent.click(button);
    await waitFor(() => expect(fixture.retention.schedule).toHaveBeenCalledWith(DOC, expect.any(String)));
    expect(await screen.findByText('À conserver jusqu’au 5 octobre 2036')).toBeTruthy();
    expect(screen.getByText('Planifiée')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Situation de la conservation' })).toBeNull();
});

it('si la situation ne peut pas être lue (serveur plus ancien), l’ancien message et l’ancien bouton restent', async () => {
    fixture.retention.planning.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Introuvable.'));
    panel('CLOS');
    expect(await screen.findByText('Aucune échéance planifiée')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Planifier la conservation' }) as HTMLButtonElement).disabled).toBe(false);
});

it('une planification refusée par le serveur s’affiche', async () => {
    fixture.retention.schedule.mockRejectedValue(new ApiError(422, 'RETENTION_RULE_NOT_FOUND', 'Aucune règle applicable.'));
    panel('CLOS');
    fireEvent.click(await screen.findByRole('button', { name: 'Planifier la conservation' }));
    expect(await screen.findByText('Aucune règle applicable.')).toBeTruthy();
});

it('après la configuration d’une règle, un message la confirme et la situation du document est relue', async () => {
    fixture.retention.command.mockImplementation(async (path: string) => path === '/rules' ? { id: 'rule-1' } : path.endsWith('/versions') ? { id: 'version-1' } : {});
    panel('BROUILLON');
    await screen.findByRole('status', { name: 'Situation de la conservation' });
    expect(fixture.retention.planning).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Configurer une règle' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(await within(dialog).findByLabelText(/^Code/), { target: { value: 'cons-10' } });
    fireEvent.change(within(dialog).getByLabelText(/^Intitulé/), { target: { value: 'Conservation 10 ans' } });
    fireEvent.change(within(dialog).getByLabelText(/^Durée/), { target: { value: '10' } });
    fireEvent.click(await within(dialog).findByLabelText('Rapport'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Créer et activer/ }));
    expect(await screen.findByText(/La règle CONS-10 est active/)).toBeTruthy();
    await waitFor(() => expect(fixture.retention.planning).toHaveBeenCalledTimes(2));
});

/** Ce que le serveur répond pour un document qui n'est pas encore clos. */
const draft = () => fixture.retention.planning.mockResolvedValue(
    planning({ documentClosed: false, baseDate: null, dueDate: null, blockers: ['DOCUMENT_NOT_CLOSED'] }));

/** « Clore le document » sur un document sans rubrique, avec une rubrique disponible ; le droit de classer est donné ou non. */
const closeUnfiled = async (mayClassify: boolean, onChanged = vi.fn()) => {
    if (mayClassify) for (const code of ['DOCUMENT_CLASSIFY', 'CLASSIFICATION_READ']) fixture.allowed.add(code);
    fixture.records.document.mockResolvedValue({ institutionId: INST, departmentId: null, classificationNodeId: null });
    fixture.classification.nodes.mockResolvedValue([
        { id: 'a', institutionId: null, code: 'A', libelle: 'Textes', statut: 'ACTIF', dateDebutValidite: null, dateFinValidite: null },
    ]);
    draft();
    panel('BROUILLON', onChanged);
    fireEvent.click(await screen.findByRole('button', { name: 'Clore le document' }));
    return screen.findByRole('dialog');
};
const confirmButton = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Clore' }) as HTMLButtonElement;

it('un document déjà classé se clôt d’un clic, sans question', async () => {
    const onChanged = vi.fn();
    draft();
    panel('BROUILLON', onChanged);
    fireEvent.click(await screen.findByRole('button', { name: 'Clore le document' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fixture.records.classify).not.toHaveBeenCalled();
    expect(fixture.records.command).toHaveBeenCalledWith(`/documents/${DOC}/close`, {}, expect.any(String), 'POST');
});

it('document non classé : le classement est exigé et enregistré avant la clôture', async () => {
    const onChanged = vi.fn();
    const dialog = await closeUnfiled(true, onChanged);
    expect(confirmButton(dialog).disabled).toBe(true);
    expect(fixture.records.command).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'a' } });
    fireEvent.click(confirmButton(dialog));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(fixture.records.classify).toHaveBeenCalledWith(DOC, 'a', expect.any(String));
    expect(fixture.records.command).toHaveBeenCalledWith(`/documents/${DOC}/close`, {}, expect.any(String));
    expect(fixture.records.classify.mock.invocationCallOrder[0]).toBeLessThan(fixture.records.command.mock.invocationCallOrder[0]);
});

it('classement refusé : le document n’est pas clos', async () => {
    fixture.records.classify.mockRejectedValue(new ApiError(422, 'CLASSIFICATION_INACTIVE', 'Le nœud de classement est inactif.'));
    const dialog = await closeUnfiled(true);
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'a' } });
    fireEvent.click(confirmButton(dialog));
    expect(await within(dialog).findByText('Le nœud de classement est inactif.')).toBeTruthy();
    expect(fixture.records.command).not.toHaveBeenCalled();
});

it('classement enregistré mais clôture refusée : en fermant, la fiche est relue', async () => {
    fixture.records.command.mockRejectedValue(new ApiError(422, 'VERSION_NOT_SEALED', 'Scellez la version avant de clore.'));
    const onChanged = vi.fn();
    const dialog = await closeUnfiled(true, onChanged);
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'a' } });
    fireEvent.click(confirmButton(dialog));
    expect(await within(dialog).findByText('Scellez la version avant de clore.')).toBeTruthy();
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(onChanged).toHaveBeenCalledTimes(1);
});

it('document non classé sans le droit de classer : on prévient, la clôture reste possible', async () => {
    const dialog = await closeUnfiled(false);
    expect(within(dialog).getByText(/votre habilitation ne permet pas/)).toBeTruthy();
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    fireEvent.click(confirmButton(dialog));
    await waitFor(() => expect(fixture.records.command).toHaveBeenCalled());
    expect(fixture.records.classify).not.toHaveBeenCalled();
});

// ---------- les décisions, les gels et les rubriques

const due = (status: string) => ({
    id: 'e1', documentId: DOC, dossierId: null, ruleVersionId: 'v1', institutionId: INST, departmentId: null, baseDate: '2016-03-12',
    dueDate: '2026-03-12', status, suspendedFromStatus: null, suspendedAt: null, reviewCount: 0, closedAt: null, version: 0
});
const proposal = (over = {}) => ({
    id: 'd1', eventId: 'e1', decision: 'ELIMINER', status: 'PROPOSEE', proposedBy: '11-a', validatedBy: null, executedBy: null,
    proposedAt: '2026-03-15T09:00:00Z', validatedAt: null, executedAt: null, ...over
});

it('une décision à valider est proposée en tête, avec le chemin parcouru', async () => {
    fixture.allowed.add('DISPOSITION_VALIDATE');
    fixture.me = { user: { id: '22-b' } };
    fixture.retention.documentEvents.mockResolvedValue([due('EN_DECISION')]);
    fixture.retention.eventDispositions.mockResolvedValue([proposal()]);
    panel('CLOS');
    expect(await screen.findByText('Décision proposée : éliminer le document')).toBeTruthy();
    const steps = screen.getByRole('list', { name: 'Étapes de la conservation' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(5);
    expect(steps.textContent).toContain('Agent 11');
    fireEvent.click(screen.getByRole('button', { name: 'Valider ou rejeter' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
});

it('la personne qui a proposé ne se voit pas offrir de valider', async () => {
    fixture.allowed.add('DISPOSITION_VALIDATE');
    fixture.me = { user: { id: '11-a' } };
    fixture.retention.documentEvents.mockResolvedValue([due('EN_DECISION')]);
    fixture.retention.eventDispositions.mockResolvedValue([proposal()]);
    panel('CLOS');
    expect(await screen.findByText('Vous l’avez proposée : une autre personne doit la valider.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Valider ou rejeter' })).toBeNull();
});

it('une proposition faite depuis la carte relit l’échéance une fois la fenêtre refermée', async () => {
    fixture.allowed.add('DISPOSITION_PROPOSE');
    fixture.retention.documentEvents.mockResolvedValue([due('ECHEANCE')]);
    fixture.retention.command.mockResolvedValue({});
    panel('CLOS');
    fireEvent.click(await screen.findByRole('button', { name: 'Proposer une décision' }));
    const dialog = await screen.findByRole('dialog');
    fixture.retention.documentEvents.mockResolvedValue([due('EN_DECISION')]);
    fixture.retention.eventDispositions.mockResolvedValue([proposal()]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Proposer' }));
    expect(await screen.findByText('Décision proposée : éliminer le document')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('un gel légal est annoncé en tête, résumé sur sa rubrique, et ne laisse aucun geste de décision', async () => {
    fixture.allowed.add('DISPOSITION_PROPOSE');
    fixture.retention.documentEvents.mockResolvedValue([due('ECHEANCE')]);
    fixture.retention.documentHolds.mockResolvedValue([{
        id: 'h1', reference: 'GEL-1', reason: 'Contentieux', status: 'ACTIF', openedAt: '2026-04-01T00:00:00Z' }]);
    panel('CLOS', vi.fn(), { holds: true });
    expect(await screen.findByText(/Gel légal en cours : rien ne peut être décidé/)).toBeTruthy();
    expect(screen.getByText('Gels légaux', { selector: 'summary span' }).closest('summary')!.textContent).toContain('1 en cours');
    expect(screen.queryByRole('button', { name: 'Proposer une décision' })).toBeNull();
});

it('quand aucune règle ne s’applique, la carte propose d’en configurer une, une seule fois', async () => {
    fixture.retention.planning.mockResolvedValue(planning({ rule: null, blockers: ['NO_APPLICABLE_RULE'] }));
    panel('CLOS');
    await screen.findByRole('status', { name: 'Situation de la conservation' });
    expect(screen.getAllByRole('button', { name: 'Configurer une règle' })).toHaveLength(1);
});
