import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const INSTITUTION = '22345678-1234-4234-8234-123456789012';
const DOCUMENT = '12345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: { permissions: [] as unknown[] },
    api: { get: vi.fn() },
    retention: { backlog: vi.fn(), recalculateBacklog: vi.fn() }
}));
const allowed = vi.hoisted(() => ({ schedule: true }));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => allowed.schedule }));
import { RetentionBacklogPanel } from '../../src/ui/RetentionBacklog';

const page = (total: number) => ({
    total, page: 0, size: 20,
    byReason: total ? { NO_APPLICABLE_RULE: total } : {},
    items: total ? [{
        documentId: DOCUMENT, reference: 'DOC-7', title: 'Bordereau de mars', departmentId: null, closedAt: '2026-11-30T09:00:00Z',
        reason: 'NO_APPLICABLE_RULE', examinedAt: '2026-12-01T00:00:00Z'
    }] : []
});

beforeEach(() => {
    fixture.epoch += 1;
    allowed.schedule = true;
    fixture.retention.backlog.mockResolvedValue(page(1));
    fixture.retention.recalculateBacklog.mockResolvedValue({ examined: 1, planned: 1, blocked: 0, failed: 0, becameDue: 0 });
});

it('chaque document sans échéance dit son motif et quoi faire, et le motif filtre la liste', async () => {
    render(<RetentionBacklogPanel institutionId={INSTITUTION}/>);
    expect(await screen.findByText('DOC-7')).toBeTruthy();
    expect(screen.getByText(/Créez ou activez une règle/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aucune règle applicable (1)' }));
    await waitFor(() => expect(fixture.retention.backlog).toHaveBeenLastCalledWith(
        expect.objectContaining({ institutionId: INSTITUTION, reason: 'NO_APPLICABLE_RULE', page: 0 }), expect.anything()
    ));
});

it('« Calculer maintenant » relance le calcul, rend compte et relit la liste', async () => {
    render(<RetentionBacklogPanel institutionId={INSTITUTION}/>);
    await screen.findByText('DOC-7');
    const reads = fixture.retention.backlog.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Calculer maintenant' }));
    expect(await screen.findByText(/1 document examiné/)).toBeTruthy();
    expect(screen.getByText(/1 échéance calculée/)).toBeTruthy();
    await waitFor(() => expect(fixture.retention.backlog.mock.calls.length).toBeGreaterThan(reads));
});

it('sans le droit de planifier, la liste se lit mais ne se recalcule pas ; vide, elle le dit', async () => {
    allowed.schedule = false;
    fixture.retention.backlog.mockResolvedValue(page(0));
    render(<RetentionBacklogPanel institutionId={INSTITUTION}/>);
    expect(await screen.findByText('Aucun document sans échéance')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Calculer maintenant' })).toBeNull();
});
