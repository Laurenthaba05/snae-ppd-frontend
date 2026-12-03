import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// « Créer une identité » : une personne reçoit son rôle, donc ses permissions, dès la création ; seuls les rôles de la portée du compte sont proposés.
const INSTITUTION = '00000000-0000-4000-8000-0000000000a1';
const NATIONAL_ROLE = '40000000-0000-4000-8000-0000000000b1';
const INSTITUTION_ROLE = '40000000-0000-4000-8000-0000000000b2';
const EMPTY_ROLE = '40000000-0000-4000-8000-0000000000b3';
const PLATFORM_ROLE = '40000000-0000-4000-8000-0000000000b4';
const role = (id: string, code: string, scope: string) => ({ id, code, nom: 'Rôle ' + code, description: null, scope, status: 'ACTIF', version: 0 });
const grant = (over: Record<string, unknown> = {}) => ({ permission: 'IAM_ASSIGNMENT_MANAGE', roleCode: 'SNAE_PLATFORM_ADMIN', scope: 'NATIONAL', institutionId: null, departmentId: null, delegationId: null, expiresAt: null, ...over });
const platformAdmin = { user: { id: 'u1', status: 'ACTIF', accountType: 'USER', institutionId: null, departmentId: null, scope: 'NATIONAL' }, grants: [grant()] };
const manager = { user: { id: 'u2', status: 'ACTIF', accountType: 'USER', institutionId: INSTITUTION, departmentId: null, scope: 'INSTITUTION' }, grants: [grant({ permission: 'IAM_USER_MANAGE', roleCode: 'GESTION', scope: 'INSTITUTION', institutionId: INSTITUTION })] };
const fixture = vi.hoisted(() => ({
    me: null as unknown, epoch: 0, refresh: vi.fn(),
    api: { command: vi.fn(), loginAccounts: vi.fn(), allActiveRoles: vi.fn(), rolePermissions: vi.fn(), allGroups: vi.fn() },
    scope: { institutionId: null, departmentId: null } as { institutionId: string | null; departmentId: string | null }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/ui/CommandSummary', () => ({ CommandSummary: () => <div>Résumé</div> }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: ({ label, value }: { label: string; value: string }) => <button type="button" aria-label={label}>{value || 'vide'}</button> }));
import { EntityForm } from '../../src/pages/EntityForm';

const roleList = () => screen.getByRole('combobox', { name: 'Rôle du compte' }) as HTMLSelectElement;
const offered = () => [...roleList().options].map(o => o.value).filter(Boolean);
const open = () => render(<EntityForm kind="users" onClose={() => {}} onSuccess={() => {}} />);

beforeEach(() => {
    fixture.me = platformAdmin; fixture.scope = { institutionId: null, departmentId: null };
    fixture.refresh.mockReset(); fixture.api.command.mockReset().mockResolvedValue({});
    fixture.api.allGroups.mockReset().mockResolvedValue([]);
    fixture.api.loginAccounts.mockReset().mockResolvedValue({ enabled: false });
    fixture.api.allActiveRoles.mockReset().mockResolvedValue([role(PLATFORM_ROLE, 'SNAE_PLATFORM_ADMIN', 'NATIONAL'), role(NATIONAL_ROLE, 'ARCHIVES', 'NATIONAL'),
        role(INSTITUTION_ROLE, 'AGENT', 'INSTITUTION'), role(EMPTY_ROLE, 'VIDE', 'INSTITUTION')]);
    fixture.api.rolePermissions.mockReset().mockImplementation(async (id: string) => ({ role: {}, permissions: id === EMPTY_ROLE ? []
        : [{ id: 'p1', code: 'DOCUMENT_READ', description: 'Lire les documents', domain: 'DOCUMENT' }] }));
});

it('montre les permissions du rôle choisi et les envoie avec la création', async () => {
    fixture.scope = { institutionId: INSTITUTION, departmentId: null };
    open();
    await waitFor(() => expect(offered()).toEqual([INSTITUTION_ROLE, EMPTY_ROLE]));
    expect(roleList().required).toBe(true);
    fireEvent.change(roleList(), { target: { value: INSTITUTION_ROLE } });
    expect(await screen.findByText('DOCUMENT_READ')).toBeTruthy();
    expect(screen.getByText('Permissions données par ce rôle').textContent).toBe('Permissions données par ce rôle1');
    fireEvent.change(screen.getByLabelText(/^Identifiant SSO/), { target: { value: 'sujet-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmer/ }));
    await waitFor(() => expect(fixture.api.command).toHaveBeenCalledTimes(1));
    expect(fixture.api.command.mock.calls[0]![1]).toMatchObject({ ssoId: 'sujet-1', scope: 'INSTITUTION', institutionId: INSTITUTION, roleId: INSTITUTION_ROLE });
});

it('propose les rôles de la portée du compte et retire un choix qui n’en est plus', async () => {
    open();
    await waitFor(() => expect(offered()).toEqual([PLATFORM_ROLE, NATIONAL_ROLE]));
    fireEvent.change(roleList(), { target: { value: NATIONAL_ROLE } });
    expect(roleList().value).toBe(NATIONAL_ROLE);
    fireEvent.change(screen.getByLabelText(/^Portée/), { target: { value: 'INSTITUTION' } });
    await waitFor(() => expect(offered()).toEqual([INSTITUTION_ROLE, EMPTY_ROLE]));
    expect(roleList().value).toBe('');
});

it('signale un rôle sans aucune permission', async () => {
    fixture.scope = { institutionId: INSTITUTION, departmentId: null };
    open();
    await waitFor(() => expect(offered()).toContain(EMPTY_ROLE));
    fireEvent.change(roleList(), { target: { value: EMPTY_ROLE } });
    expect(await screen.findByText(/ne contient aucune permission/)).toBeTruthy();
});

it('prévient quand la personne n’attribue pas les rôles, et ne propose pas le rôle de la plateforme', async () => {
    fixture.me = manager;
    open();
    expect(await screen.findByText(/n’attribue pas de rôle sur ce périmètre/)).toBeTruthy();
    await waitFor(() => expect(offered()).not.toContain(PLATFORM_ROLE));
});

it('un compte technique ne demande aucun rôle', async () => {
    open();
    fireEvent.change(screen.getByLabelText(/^Type de compte/), { target: { value: 'SERVICE' } });
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Rôle du compte' })).toBeNull());
});
