import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Attribuer un rôle : la portée suit le rôle choisi, pour que le serveur ne refuse plus un rôle d'institution laissé en portée nationale.
const USER = '76b6ef64-bc87-491e-b290-5b8458ed5a3e';
const NATIONAL = '11111111-1111-4111-8111-111111111111';
const INSTITUTION_ROLE = '22222222-2222-4222-8222-222222222222';
const DEPARTMENT_ROLE = '33333333-3333-4333-8333-333333333333';
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const fixture = vi.hoisted(() => ({ epoch: 1, me: {} as unknown, refresh: vi.fn(), api: { command: vi.fn(), allActiveRoles: vi.fn() } }));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ platform: () => true }));
vi.mock('../../src/ui/CommandSummary', () => ({ CommandSummary: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: ({ label, onChange }: { label: string; onChange: (id: string) => void }) => <button type="button" aria-label={label} onClick={() => onChange(INST)}>{label}</button> }));
import { AssignmentDialog } from '../../src/pages/AssignmentDialog';

const role = (id: string, nom: string, scope: string) => ({ id, code: nom.toUpperCase(), nom, description: null, scope, status: 'ACTIF', version: 0 });
const account = (scope: string, institutionId: string | null = null) => ({ id: USER, institutionId, departmentId: null, ssoId: 's', nom: 'Haba', prenom: 'Pierre', email: null, accountType: 'USER' as const, scope: scope as 'NATIONAL', status: 'ACTIF' as const, authNotBefore: null, version: 0 });

beforeEach(() => {
    fixture.epoch += 1;
    fixture.api.command.mockReset().mockResolvedValue({});
    fixture.api.allActiveRoles.mockReset().mockResolvedValue([role(NATIONAL, 'Pilotage', 'NATIONAL'), role(INSTITUTION_ROLE, 'Conservation', 'INSTITUTION'), role(DEPARTMENT_ROLE, 'Agent', 'DEPARTEMENT')]);
});

const choose = async (id: string) => {
    const select = screen.getByRole('combobox', { name: 'Rôle à attribuer' }) as HTMLSelectElement;
    await waitFor(() => expect(select.options.length).toBeGreaterThan(1));
    fireEvent.change(select, { target: { value: id } });
};

it('un rôle d’institution donné à un compte national demande l’institution et part avec la bonne portée', async () => {
    render(<AssignmentDialog user={account('NATIONAL')} onClose={() => {}} onSuccess={() => {}} />);
    await choose(INSTITUTION_ROLE);
    expect(screen.getByText('Ce rôle s’exerce dans une institution : indiquez laquelle.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sélectionner une institution' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Motif/ }), { target: { value: 'Prise de fonction' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(fixture.api.command).toHaveBeenCalledTimes(1));
    expect(fixture.api.command.mock.calls[0]![1]).toMatchObject({ roleId: INSTITUTION_ROLE, scope: 'INSTITUTION', institutionId: INST, departmentId: null });
});

it('un rôle national ne demande aucun endroit, même après un détour par un rôle d’institution', async () => {
    render(<AssignmentDialog user={account('NATIONAL')} onClose={() => {}} onSuccess={() => {}} />);
    await choose(INSTITUTION_ROLE);
    fireEvent.click(screen.getByRole('button', { name: 'Sélectionner une institution' }));
    await choose(NATIONAL);
    expect(screen.queryByRole('button', { name: 'Sélectionner une institution' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: /Motif/ }), { target: { value: 'Prise de fonction' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(fixture.api.command).toHaveBeenCalledTimes(1));
    expect(fixture.api.command.mock.calls[0]![1]).toMatchObject({ scope: 'NATIONAL', institutionId: null, departmentId: null });
});

it('seuls les rôles compatibles avec le rattachement du compte sont proposés, et un début passé est refusé avant l’envoi', async () => {
    render(<AssignmentDialog user={account('INSTITUTION', INST)} onClose={() => {}} onSuccess={() => {}} />);
    await choose(INSTITUTION_ROLE);
    expect(screen.queryByRole('option', { name: /Pilotage/ })).toBeNull();
    expect(screen.getByRole('option', { name: /Agent/ })).toBeTruthy();
    fireEvent.change(document.querySelector('input[type="datetime-local"]')!, { target: { value: '2020-01-01T08:00' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Motif/ }), { target: { value: 'Prise de fonction' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(await screen.findByText(/Le début ne peut pas être passé/)).toBeTruthy();
    expect(fixture.api.command).not.toHaveBeenCalled();
});
