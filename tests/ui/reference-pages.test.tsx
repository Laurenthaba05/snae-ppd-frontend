import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Les fiches d'une institution, d'un département et d'un rôle : l'identité en tête, les gestes à leur place, le reste propre à chacune.
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { id: 'moi' }, grants: [] } as unknown, entity: null as unknown, central: true, allowed: true,
    api: { get: vi.fn(), rolePermissions: vi.fn() },
    records: { transport: { request: vi.fn() } }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => fixture.allowed, platform: () => fixture.central }));
vi.mock('../../src/ui/names', () => ({ EntityName: ({ kind }: { kind: string }) => <span>{'nom ' + kind}</span> }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: ({ label }: { label: string }) => <button type="button">{label}</button> }));
vi.mock('../../src/ui/DepartmentSuccessionPanel', () => ({ DepartmentSuccessionPanel: () => <div>Succession</div> }));
vi.mock('../../src/pages/UserFiche', () => ({ UserFiche: () => null }));
vi.mock('../../src/pages/EntityForm', () => ({ EntityForm: () => <div role="dialog" aria-label="Modifier" /> }));
vi.mock('../../src/pages/Actions', () => ({ StatusDialog: () => <div role="dialog" aria-label="Statut" /> }));
vi.mock('../../src/pages/RolePermissions', () => ({ RolePermissionsDialog: () => <div role="dialog" aria-label="Permissions" /> }));
import { DetailPage } from '../../src/pages/Detail';

const INST = '22222222-2222-4222-8222-222222222222';
const institution = { id: INST, code: 'IPILOTE', nom: 'Institution pilote', sigle: null, typeInstitution: 'MINISTERE', status: 'ACTIF', version: 0 };
const department = { id: 'd1', institutionId: INST, parentId: 'd0', code: 'DAF', nom: 'Direction administrative', typeUnite: 'DIRECTION', status: 'ACTIF', version: 3 };
const role = { id: 'r1', code: 'ARCHIVISTE', nom: 'Archiviste', description: 'Décrit et classe les archives.', scope: 'INSTITUTION', status: 'ACTIF', version: 1 };
const emptyFiche = { input: { institutionId: INST, version: 0, codePays: 'GN', tutelleInstitutionId: null }, code: 'IPILOTE', nom: 'Institution pilote',
    sigle: null, tutelleNom: null, version: 0, updatedAt: null };

beforeEach(() => {
    fixture.epoch += 1; fixture.central = true; fixture.allowed = true;
    fixture.api.get.mockReset().mockImplementation(async () => fixture.entity);
    fixture.api.rolePermissions.mockReset().mockResolvedValue({ role, permissions: [{ id: 'p1', code: 'DOCUMENT_READ', description: 'Lire', domain: 'DOCUMENT' }] });
    fixture.records.transport.request.mockReset().mockResolvedValue(emptyFiche);
});
afterEach(cleanup);

const show = (kind: 'institutions' | 'departments' | 'roles', entity: unknown) => {
    fixture.entity = entity;
    return render(<main><DetailPage kind={kind} id="x" /></main>);
};

it('la fiche d’une institution montre son identité en tête, avec le type en toutes lettres et la tutelle', async () => {
    fixture.records.transport.request.mockResolvedValue({ ...emptyFiche, tutelleNom: 'Présidence' });
    const { container } = show('institutions', institution);
    expect(await screen.findByRole('heading', { level: 1, name: 'Institution pilote' })).toBeTruthy();
    expect(screen.getByText('Ministère')).toBeTruthy();
    expect(await screen.findByText(/Code IPILOTE · Tutelle : Présidence/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Changer le statut' })).toBeTruthy();
    expect(screen.queryByText('FICHE DE RÉFÉRENCE')).toBeNull();
    expect(folded('Informations techniques').open).toBe(false);
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([]);
});

it('une institution sans droit de modification se lit sans bouton, avec la raison', async () => {
    fixture.central = false;
    show('institutions', institution);
    expect(await screen.findByText(/Modification indisponible/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Modifier' })).toBeNull();
    expect(await screen.findByText('Tutelle non renseignée', { exact: false })).toBeTruthy();
});

it('modifier ou changer le statut d’une institution ouvre sa fenêtre', async () => {
    show('institutions', institution);
    fireEvent.click(await screen.findByRole('button', { name: 'Changer le statut' }));
    expect(screen.getByRole('dialog', { name: 'Statut' })).toBeTruthy();
});

it('la fiche d’un département garde Modifier et Changer le statut, son impact et sa succession', async () => {
    show('departments', department);
    expect(await screen.findByRole('heading', { level: 1, name: 'Direction administrative' })).toBeTruthy();
    expect(screen.getByText('Direction')).toBeTruthy();
    expect(screen.getByText(/Rattaché à/)).toBeTruthy();
    for (const name of ['Modifier', 'Changer le statut', 'Consulter l’impact du département']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByText('Succession')).toBeTruthy();
});

it('la fiche d’un rôle met les permissions en geste principal et range Modifier et Changer le statut sous « Autres actions »', async () => {
    show('roles', role);
    expect(await screen.findByRole('heading', { level: 1, name: 'Archiviste' })).toBeTruthy();
    expect(screen.getByText('Décrit et classe les archives.')).toBeTruthy();
    expect(await screen.findByText('DOCUMENT_READ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Impact & demandes de changement' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Configurer les permissions' }));
    expect(screen.getByRole('dialog', { name: 'Permissions' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Autres actions/ }));
    const menu = screen.getByRole('button', { name: /Autres actions/ }).parentElement as HTMLElement;
    expect(within(menu).getByRole('button', { name: 'Modifier' })).toBeTruthy();
    expect(within(menu).getByRole('button', { name: 'Changer le statut' })).toBeTruthy();
});

it('le rôle d’administration de la plateforme ne se modifie pas', async () => {
    show('roles', { ...role, code: 'SNAE_PLATFORM_ADMIN' });
    expect(await screen.findByText(/Modification indisponible/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Configurer les permissions' })).toBeNull();
});

function folded(title: string) { return screen.getByText(title).closest('details') as HTMLDetailsElement; }
