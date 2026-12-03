import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// « Créer une identité » avec son identifiant de connexion : pas de sub à saisir, le mot de passe provisoire se montre une fois, avant de fermer.
const ROLE = '40000000-0000-4000-8000-0000000000b1';
const grant = { permission: 'IAM_ASSIGNMENT_MANAGE', roleCode: 'SNAE_PLATFORM_ADMIN', scope: 'NATIONAL', institutionId: null, departmentId: null, delegationId: null, expiresAt: null };
const fixture = vi.hoisted(() => ({
    me: null as unknown, epoch: 0, refresh: vi.fn(),
    api: { command: vi.fn(), loginAccounts: vi.fn(), allActiveRoles: vi.fn(), rolePermissions: vi.fn(), allGroups: vi.fn() },
    scope: { institutionId: null, departmentId: null } as { institutionId: string | null; departmentId: string | null }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/ui/CommandSummary', () => ({ CommandSummary: () => <div>Résumé</div> }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => <button type="button">choisir</button> }));
import { EntityForm } from '../../src/pages/EntityForm';

const onClose = vi.fn(), onSuccess = vi.fn();
const open = () => render(<EntityForm kind="users" onClose={onClose} onSuccess={onSuccess}/>);
const choice = () => screen.getByRole('combobox', { name: 'Identifiant de connexion' }) as HTMLSelectElement;
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function fillPerson() {
    await screen.findByRole('combobox', { name: 'Identifiant de connexion' });
    type(/^Nom \*/, 'Camara');
    type(/^Prénom \*/, 'Fanta');
    type(/^Adresse professionnelle \*/, 'Fanta.Camara@example.test');
    await waitFor(() => expect(screen.getByRole('option', { name: /ARCHIVES/ })).toBeTruthy());
    fireEvent.change(screen.getByRole('combobox', { name: 'Rôle du compte' }), { target: { value: ROLE } });
}
async function confirm() {
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmer/ }));
    await waitFor(() => expect(fixture.api.command).toHaveBeenCalledTimes(1));
}
const created = (temporaryPassword: string | null) => ({ user: { id: 'u9' }, username: 'fanta.camara@example.test', temporaryPassword });

beforeEach(() => {
    fixture.me = { user: { id: 'u1', status: 'ACTIF', accountType: 'USER', institutionId: null, departmentId: null, scope: 'NATIONAL' }, grants: [grant] };
    onClose.mockReset(); onSuccess.mockReset();
    fixture.api.command.mockReset().mockResolvedValue(created('Essai-abcd-efgh-jkmn'));
    fixture.api.loginAccounts.mockReset().mockResolvedValue({ enabled: true });
    fixture.api.allGroups.mockReset().mockResolvedValue([]);
    fixture.api.allActiveRoles.mockReset().mockResolvedValue([{ id: ROLE, code: 'ARCHIVES', nom: 'Archives', description: null, scope: 'NATIONAL', status: 'ACTIF', version: 0 }]);
    fixture.api.rolePermissions.mockReset().mockResolvedValue({ role: {}, permissions: [{ id: 'p1', code: 'DOCUMENT_READ', description: 'Lire les documents', domain: 'DOCUMENT' }] });
});

it('crée l’identifiant avec le compte et montre le mot de passe provisoire avant de fermer', async () => {
    open();
    await fillPerson();
    expect(choice().value).toBe('CREATE');
    expect(screen.queryByLabelText(/^Identifiant SSO/)).toBeNull();
    await confirm();
    const [path, body] = fixture.api.command.mock.calls[0]!;
    expect(path).toBe('/users/with-login');
    expect(body).toEqual({ scope: 'NATIONAL', institutionId: null, departmentId: null, nom: 'Camara', prenom: 'Fanta', email: 'fanta.camara@example.test', roleId: ROLE });
    expect((await screen.findByTestId('provisional-password')).textContent).toBe('Essai-abcd-efgh-jkmn');
    expect(screen.getByText('fanta.camara@example.test')).toBeTruthy();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
});

it('copie le mot de passe à la demande, et le dit quand le navigateur refuse', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('refus'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    try {
        open();
        await fillPerson();
        await confirm();
        fireEvent.click(await screen.findByRole('button', { name: /Copier le mot de passe/ }));
        expect(await screen.findByRole('button', { name: /Copié/ })).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith('Essai-abcd-efgh-jkmn');
        fireEvent.click(screen.getByRole('button', { name: /Copié/ }));
        expect(await screen.findByText(/La copie a été refusée/)).toBeTruthy();
    } finally {
        vi.unstubAllGlobals();
    }
});

it('une demande déjà traitée ne montre plus de mot de passe', async () => {
    fixture.api.command.mockResolvedValue(created(null));
    open();
    await fillPerson();
    await confirm();
    expect(await screen.findByText(/ne peut plus être affiché/)).toBeTruthy();
    expect(screen.queryByTestId('provisional-password')).toBeNull();
});

it('permet de rattacher un identifiant existant à la place', async () => {
    fixture.api.command.mockResolvedValue({});
    open();
    await fillPerson();
    fireEvent.change(choice(), { target: { value: 'ATTACH' } });
    type(/^Identifiant SSO/, 'sujet-existant');
    await confirm();
    const [path, body] = fixture.api.command.mock.calls[0]!;
    expect(path).toBe('/users');
    expect(body).toMatchObject({ ssoId: 'sujet-existant', typeCompte: 'USER', roleId: ROLE });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('provisional-password')).toBeNull();
});

it('quand l’installation ne crée pas les identifiants, le sub reste demandé', async () => {
    fixture.api.loginAccounts.mockResolvedValue({ enabled: false });
    open();
    expect(await screen.findByLabelText(/^Identifiant SSO/)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Identifiant de connexion' })).toBeNull();
});

it('un compte technique ne reçoit pas d’identifiant créé ici', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Identifiant de connexion' });
    fireEvent.change(screen.getByLabelText(/^Type de compte/), { target: { value: 'SERVICE' } });
    expect(screen.queryByRole('combobox', { name: 'Identifiant de connexion' })).toBeNull();
    expect(screen.getByLabelText(/^Identifiant SSO/)).toBeTruthy();
});
