import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// La vue nationale de la rétention : chaque section n'apparaît qu'avec son habilitation (le serveur reste l'autorité), l'absence d'institution est dite, et une erreur du serveur n'est jamais
// présentée comme une liste vide.
const fixture = vi.hoisted(() => ({
    retention: { events: vi.fn(), legalHolds: vi.fn(), rules: vi.fn() },
    me: { user: { id: 'u1' } } as unknown, epoch: 1,
    allowed: new Set<string>(), scope: { institutionId: 'i-1' as string | null, departmentId: null as string | null }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
vi.mock('../../src/ui/LegalHoldDialog', () => ({ LegalHoldDialog: () => <div role="dialog" aria-label="Ouvrir un gel légal" /> }));
vi.mock('../../src/pages/Records', () => ({ EventDispositions: ({ eventId }: { eventId: string }) => <div data-testid={'dispositions-' + eventId} />, ReleaseHoldDialog: ({ holdId }: { holdId: string }) => <div role="dialog" aria-label={'Lever le gel ' + holdId} /> }));
vi.mock('../../src/ui/RetentionRules', () => ({ RetentionRulesPanel: () => <div data-testid="rules" /> }));
vi.mock('../../src/ui/RetentionRefresh', () => ({ RefreshDueButton: () => <div data-testid="refresh" /> }));
vi.mock('../../src/ui/Destruction', () => ({ CertificatesPanel: () => <div data-testid="certificates" /> }));
vi.mock('../../src/ui/Bordereaux', () => ({ BordereauxPanel: () => <div data-testid="bordereaux" /> }));
vi.mock('../../src/ui/Intermediate', () => ({ IntermediatePanel: () => <div data-testid="intermediate" /> }));
vi.mock('../../src/ui/ArchiveTransfers', () => ({ ArchiveTransfersPanel: () => <div data-testid="transfers" /> }));
vi.mock('../../src/ui/TriggerEvents', () => ({ TriggerEventTypesPanel: () => <div data-testid="trigger-types" /> }));
vi.mock('../../src/ui/SamplingCampaigns', () => ({ SamplingCampaignsPanel: () => <div data-testid="sampling" /> }));
vi.mock('../../src/ui/RetentionBacklog', () => ({ RetentionBacklogPanel: () => <div data-testid="backlog" /> }));
import { RetentionNationalPage } from '../../src/pages/RetentionNational';

const event = (n: number, over: Record<string, unknown> = {}) => ({ id: 'e' + n, documentId: 'd' + n, dossierId: null, ruleVersionId: 'v1', institutionId: 'i-1', departmentId: null, baseDate: '2020-01-01', dueDate: '2030-01-01', status: 'ACTIF', suspendedFromStatus: null, suspendedAt: null, reviewCount: n, closedAt: null, ...over });
const hold = (n: number, over: Record<string, unknown> = {}) => ({ id: 'h' + n, reference: 'GEL-' + n, reason: 'Enquête en cours ' + n, status: 'ACTIF', institutionId: 'i-1', departmentId: null, openedBy: 'u1', openedAt: '2026-10-01T08:00:00Z', releasedBy: null, releasedAt: null, releaseReference: null, ...over });

beforeEach(() => {
    fixture.allowed = new Set(); fixture.scope = { institutionId: 'i-1', departmentId: null }; fixture.epoch += 1;
    fixture.retention.events.mockReset().mockResolvedValue([event(1), event(2, { status: 'SUSPENDU' })]);
    fixture.retention.legalHolds.mockReset().mockResolvedValue([hold(1), hold(2, { status: 'LEVE' })]);
    fixture.retention.rules.mockReset().mockResolvedValue([]);
    history.replaceState(null, '', '/app/sort-final');
});

it('sans institution dans le périmètre, la page le dit et n’interroge rien', () => {
    fixture.scope = { institutionId: null, departmentId: null };
    render(<RetentionNationalPage />);
    expect(screen.getByRole('alert').textContent).toContain('Choisissez une institution');
    expect(fixture.retention.events).not.toHaveBeenCalled();
});

it('sans aucune habilitation, aucune requête interdite ni panneau ne s’ouvre', async () => {
    render(<RetentionNationalPage />);
    expect(screen.queryByText(/exige une habilitation/)).toBeNull();
    expect(fixture.retention.events).not.toHaveBeenCalled();
    expect(fixture.retention.legalHolds).not.toHaveBeenCalled();
    for (const id of ['rules', 'trigger-types', 'refresh', 'backlog', 'intermediate', 'sampling', 'bordereaux', 'transfers', 'certificates']) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ouvrir un gel' })).toBeNull();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
});

it('la revue ouvre les échéances et les panneaux de suite, mais pas la gestion des règles ni des gels', async () => {
    fixture.allowed = new Set(['RETENTION_REVIEW']);
    render(<RetentionNationalPage />);
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1));
    // les échéances s'ouvrent d'abord, avec leur suite ; les types d'événement déclencheur les suivent faute de gestion des règles
    for (const id of ['refresh', 'backlog', 'trigger-types']) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Échéances2', 'Éliminations et versements']);
    fireEvent.click(screen.getByRole('tab', { name: 'Éliminations et versements' }));
    for (const id of ['intermediate', 'sampling', 'bordereaux', 'transfers', 'certificates']) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryByTestId('backlog')).toBeNull();
    expect(screen.queryByTestId('rules')).toBeNull();
    expect(fixture.retention.legalHolds).not.toHaveBeenCalled();
    expect(fixture.retention.events).toHaveBeenCalledWith('i-1', null, expect.anything());
});

it('les échéances se listent, et se déplient sur leurs dispositions', async () => {
    fixture.allowed = new Set(['RETENTION_REVIEW']);
    render(<RetentionNationalPage />);
    const dispositions = await screen.findByRole('button', { name: /^1 · Dispositions/ });
    expect(screen.getByRole('button', { name: /^2 · Dispositions/ })).toBeTruthy();
    expect(screen.queryByTestId('dispositions-e1')).toBeNull();
    fireEvent.click(dispositions);
    expect(screen.getByTestId('dispositions-e1')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^1 · Masquer/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^1 · Masquer/ }));
    expect(screen.queryByTestId('dispositions-e1')).toBeNull();
});

it('une institution sans échéance le dit, et une erreur du serveur n’est pas présentée comme une liste vide', async () => {
    fixture.allowed = new Set(['RETENTION_REVIEW']);
    fixture.retention.events.mockResolvedValue([]);
    const { unmount } = render(<RetentionNationalPage />);
    expect(await screen.findByText('Aucune échéance de rétention')).toBeTruthy();
    unmount();
    fixture.epoch += 1;
    fixture.retention.events.mockRejectedValue(new Error('Indisponible'));
    render(<RetentionNationalPage />);
    expect(await screen.findByText('Indisponible')).toBeTruthy();
    expect(screen.queryByText('Aucune échéance de rétention')).toBeNull();
});

it('la gestion des gels liste les gels, ne propose de lever que les gels actifs et ouvre les deux dialogues', async () => {
    fixture.allowed = new Set(['LEGAL_HOLD_MANAGE']);
    render(<RetentionNationalPage />);
    expect(await screen.findByText('GEL-1')).toBeTruthy();
    expect(screen.getByText('GEL-2')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Lever' }).length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Lever' }));
    expect(await screen.findByRole('dialog', { name: 'Lever le gel h1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir un gel' }));
    expect(await screen.findByRole('dialog', { name: 'Ouvrir un gel légal' })).toBeTruthy();
});

it('la gestion des règles ouvre le panneau des règles et celui des types d’événement déclencheur', async () => {
    fixture.allowed = new Set(['RETENTION_RULE_MANAGE']);
    render(<RetentionNationalPage />);
    expect(await screen.findByTestId('rules')).toBeTruthy();
    expect(screen.getByTestId('trigger-types')).toBeTruthy();
    expect(screen.queryByTestId('certificates')).toBeNull();
});

it('une proposition de sort final ouvre les bordereaux sans ouvrir la revue des échéances', async () => {
    fixture.allowed = new Set(['DISPOSITION_PROPOSE']);
    render(<RetentionNationalPage />);
    expect(await screen.findByTestId('bordereaux')).toBeTruthy();
    expect(screen.getByTestId('transfers')).toBeTruthy();
    expect(screen.queryByTestId('intermediate')).toBeNull();
    expect(fixture.retention.events).not.toHaveBeenCalled();
});

const rule = (n: number, over: Record<string, unknown> = {}) => ({ id: 'r' + n, code: 'R-' + n, label: 'Règle ' + n, scope: 'NATIONAL', institutionId: null,
    priority: 100, status: 'ACTIF', deletable: false, versions: [{ id: 'v' + n, number: 1, status: 'ACTIVE', effectiveFrom: '2026-10-05' }], ...over });

it('les chiffres en tête comptent les règles en vigueur, les échéances atteintes et les gels actifs, et mènent à leur onglet', async () => {
    fixture.allowed = new Set(['RETENTION_RULE_MANAGE', 'RETENTION_REVIEW', 'LEGAL_HOLD_MANAGE']);
    fixture.retention.rules.mockResolvedValue([rule(1), rule(2), rule(3, { versions: [] })]);
    fixture.retention.events.mockResolvedValue([event(1, { status: 'ECHEANCE' }), event(2, { status: 'PLANIFIE' }), event(3, { status: 'ECHEANCE' })]);
    fixture.retention.legalHolds.mockResolvedValue([hold(1), hold(2, { status: 'LEVE' }), hold(3)]);
    render(<RetentionNationalPage />);
    const figure = async (label: string) => (await screen.findByRole('button', { name: new RegExp('^' + label) })).textContent;
    await waitFor(async () => expect(await figure('Règles en vigueur')).toBe('Règles en vigueur2'));
    expect(await figure('Échéances atteintes')).toBe('Échéances atteintes2à traiter');
    expect(await figure('Gels légaux actifs')).toBe('Gels légaux actifs2');
    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Règles3', 'Échéances3', 'Gels légaux3', 'Éliminations et versements']);
    fireEvent.click(screen.getByRole('button', { name: /^Gels légaux actifs/ }));
    expect(await screen.findByText('GEL-1')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Gels légaux/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByTestId('rules')).toBeNull();
});

it('chaque entrée du menu ouvre l’onglet qui lui correspond, quand la personne le voit', async () => {
    fixture.allowed = new Set(['RETENTION_RULE_MANAGE', 'RETENTION_REVIEW', 'LEGAL_HOLD_MANAGE']);
    history.replaceState(null, '', '/app/gel-legal');
    const gel = render(<RetentionNationalPage />);
    expect(await screen.findByText('GEL-1')).toBeTruthy();
    gel.unmount();
    history.replaceState(null, '', '/app/eliminations');
    const elimination = render(<RetentionNationalPage />);
    expect(await screen.findByTestId('bordereaux')).toBeTruthy();
    elimination.unmount();
    history.replaceState(null, '', '/app/sort-final');
    render(<RetentionNationalPage />);
    expect(await screen.findByTestId('rules')).toBeTruthy();
});

it('sans l’habilitation des gels, l’entrée « Gel légal » ouvre le premier onglet visible', async () => {
    fixture.allowed = new Set(['RETENTION_REVIEW']);
    history.replaceState(null, '', '/app/gel-legal');
    render(<RetentionNationalPage />);
    expect(await screen.findByTestId('refresh')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /^Gels légaux/ })).toBeNull();
});
