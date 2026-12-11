import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// La fiche d'un compte : ses rôles en cours d'abord, le reste replié ; sur son propre compte, aucun geste réservé à un autre.
const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: { user: { id: 'moi' }, grants: [] } as unknown,
    api: {
        allAssignments: vi.fn(), allDelegations: vi.fn(), allUserGroups: vi.fn(), accessMail: vi.fn(), sendAccess: vi.fn(), command: vi.fn()
    },
    refresh: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => true, platform: () => true }));
vi.mock('../../src/ui/names', () => ({ EntityName: ({ kind, id }: { kind: string; id: string }) => <span>{kind + ' ' + id}</span> }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
import { UserFiche } from '../../src/pages/UserFiche';
import { IamApi } from '../../src/api/iam';
import type { User } from '../../src/core/types';

const account = (id: string): User => ({
    id, institutionId: 'inst', departmentId: null, ssoId: 'sso-' + id, nom: 'Camara', prenom: 'Aïssatou', email: 'a.camara@exemple.test',
    accountType: 'USER', scope: 'NATIONAL', status: 'ACTIF', authNotBefore: null, version: 2
});
const assignment = (id: string, over: Record<string, unknown> = {}) => ({
    id, userId: 'autre', roleId: 'role-' + id, scope: 'NATIONAL', institutionId: null, departmentId: null,
    startsAt: '2026-10-01T08:00:00Z', endsAt: null, status: 'ACTIF', revokedAt: null, version: 0, ...over
});

beforeEach(() => {
    fixture.epoch += 1;
    const { api } = fixture;
    api.allAssignments.mockReset().mockResolvedValue([
        assignment('a1'),
        assignment('a2', { status: 'REVOQUE', revokedAt: '2026-10-02T08:00:00Z' }),
        assignment('a3', { endsAt: '2026-10-03T08:00:00Z' })
    ]);
    api.allDelegations.mockReset().mockResolvedValue([]);
    api.allUserGroups.mockReset().mockResolvedValue([
        { id: 'g1', institutionId: null, nom: 'Groupe général', status: 'ACTIF', defaultGroup: true }
    ]);
    api.accessMail.mockReset().mockResolvedValue({ available: true, state: 'AUCUN', sentAt: null, errorCode: null });
});
afterEach(cleanup);

const open = (id: string) => render(<main><UserFiche user={account(id)} onChanged={vi.fn()} /></main>);
const folded = (title: string) => screen.getByText(title).closest('details') as HTMLDetailsElement;

it('les rôles en cours se voient, les rôles retirés ou terminés restent repliés avec leur état', async () => {
    const { container } = open('autre');
    expect(await screen.findByText('1 en cours')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Aïssatou Camara' })).toBeTruthy();
    const ended = folded('Rôles retirés ou terminés');
    expect(ended.open).toBe(false);
    expect(within(ended).getByText('roles role-a2')).toBeTruthy();
    expect(within(ended).getByText('Révoqué')).toBeTruthy();
    // enregistré actif, mais sa date de fin est passée
    expect(within(ended).getByText('Expiré')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Révoquer' })).toHaveLength(1);
    expect(folded('Délégations').textContent).toContain('aucune en cours');
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});

it('sur le compte d’une autre personne, les gestes rares sont dans « Autres actions » et le rôle s’attribue depuis la liste', async () => {
    open('autre');
    expect(await screen.findByRole('button', { name: 'Attribuer un rôle' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Autres actions/ }));
    for (const name of ['Modifier', 'Changer le statut', 'Changer le rattachement', 'Couper les accès en cours']) {
        expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(await screen.findByRole('button', { name: 'Renvoyer les accès' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Couper les accès en cours' }));
    expect(screen.getByRole('dialog', { name: 'Couper les accès en cours' })).toBeTruthy();
    expect(screen.queryByText(/C’est votre compte/)).toBeNull();
});

it('sur son propre compte, la fiche le dit et ne propose ni modification, ni attribution, ni retrait', async () => {
    open('moi');
    expect(await screen.findByText('1 en cours')).toBeTruthy();
    expect(screen.getByText(/C’est votre compte/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Autres actions/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Attribuer un rôle' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Révoquer' })).toBeNull();
    expect(await screen.findByText('Groupe général')).toBeTruthy();
    expect(folded('Informations du compte').open).toBe(false);
});

it('les rôles et les délégations se lisent en entier, par pages de la taille que le serveur accepte', async () => {
    const request = vi.fn()
        .mockResolvedValueOnce({ items: [assignment('00000000-0000-4000-8000-0000000000a1')], page: 0, size: 100, hasMore: true })
        .mockResolvedValueOnce({ items: [assignment('00000000-0000-4000-8000-0000000000a2')], page: 1, size: 100, hasMore: false })
        .mockResolvedValueOnce({ items: [], page: 0, size: 100, hasMore: false });
    const api = new IamApi({ request } as never);
    const person = '00000000-0000-4000-8000-000000000001';
    expect(await api.allAssignments(person)).toHaveLength(2);
    expect(await api.allDelegations(person)).toEqual([]);
    expect(request.mock.calls.map(call => call[0])).toEqual([
        `/iam/users/${person}/role-assignments?page=0&size=100`,
        `/iam/users/${person}/role-assignments?page=1&size=100`,
        `/iam/users/${person}/delegations?page=0&size=100`
    ]);
});
