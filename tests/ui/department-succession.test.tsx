// Un service supprimé ou fusionné se ferme en désignant celui qui reprend ses droits.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const fixture = vi.hoisted(() => ({
    epoch: 0,
    refresh: vi.fn(),
    api: { departmentSuccession: vi.fn(), departmentImpact: vi.fn(), list: vi.fn(), command: vi.fn(), get: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { DepartmentSuccessionPanel } from '../../src/ui/DepartmentSuccessionPanel';
import type { Department } from '../../src/core/types';

const CLOSED = '20000000-0000-4000-8000-0000000000a1';
const NEXT = '20000000-0000-4000-8000-0000000000a2';
const INSTITUTION = '10000000-0000-4000-8000-0000000000a1';
const department = {
    id: CLOSED, institutionId: INSTITUTION, parentId: null, code: 'DIR1', nom: 'Direction des archives courantes',
    typeUnite: 'DIRECTION', status: 'ACTIF', version: 3,
} as Department;
const successor = { id: NEXT, code: 'DIR2', nom: 'Direction de la documentation' };
const nothing = { departmentId: CLOSED, successor: null, reason: null, actReference: null, closedAt: null, predecessors: [] };
const onChanged = vi.fn();
const open = (canManage = true) => render(<DepartmentSuccessionPanel department={department} canManage={canManage} onChanged={onChanged}/>);

beforeEach(() => {
    fixture.epoch += 1;
    onChanged.mockReset();
    fixture.api.departmentSuccession.mockReset().mockResolvedValue(nothing);
    fixture.api.departmentImpact.mockReset().mockResolvedValue({
        departmentId: CLOSED, version: 3, descendantDepartments: 1, attachedAccounts: 4,
        currentlyEffectiveAccounts: 4, currentOrFutureAssignments: 5, observedAt: '2026-12-08T10:00:00Z',
    });
    fixture.api.list.mockReset().mockResolvedValue({ items: [{ ...department, ...successor }], page: 0, size: 20, hasMore: false });
    fixture.api.get.mockReset().mockResolvedValue({ ...department, ...successor });
    fixture.api.command.mockReset().mockResolvedValue({ ...nothing, successor });
});
afterEach(cleanup);

it('ferme le service en désignant son successeur, après relecture', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer et désigner un successeur' }));
    await screen.findByText(/Comptes rattachés : 4/);
    fireEvent.click(screen.getByRole('button', { name: 'Sélectionner le successeur' }));
    fireEvent.click(await screen.findByRole('button', { name: /Direction de la documentation/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /Motif/ }), { target: { value: 'Fusion des deux directions' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    // la relecture nomme le successeur et annonce les conséquences
    await screen.findByText('Service successeur');
    await screen.findByText(/Les sous-services ferment aussi/);
    expect(fixture.api.command).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le service' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(fixture.api.command).toHaveBeenCalledWith(
        `/departments/${CLOSED}/succession`,
        { successorId: NEXT, reason: 'Fusion des deux directions', actReference: null, expectedVersion: 3 },
        expect.any(String), 'POST',
    );
});

it('un service fermé dit qui l’a repris et ne se referme pas', async () => {
    fixture.api.departmentSuccession.mockResolvedValue({
        ...nothing, successor, reason: 'Fusion', actReference: 'Arrêté 12', closedAt: '2026-12-08T10:00:00Z',
    });
    open();
    await screen.findByRole('button', { name: 'Direction de la documentation' });
    expect(screen.getByText('Arrêté 12')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Fermer et désigner un successeur' })).toBeNull();
});

it('sans droit de gestion et sans histoire, rien ne s’affiche', async () => {
    const view = open(false);
    await waitFor(() => expect(fixture.api.departmentSuccession).toHaveBeenCalled());
    await waitFor(() => expect(view.container.textContent).toBe(''));
});
