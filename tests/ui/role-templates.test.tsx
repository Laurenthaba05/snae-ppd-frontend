import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les rôles types au-dessus de la liste des rôles : un rôle par métier à installer en un clic (administrateur central seulement),
// sans jamais attribuer le rôle à quelqu'un ; un essai interrompu se rejoue avec la même clé, donc sans doublon.
const fixture = vi.hoisted(() => ({
    api: { roleTemplates: vi.fn(), installRoleTemplate: vi.fn(), permissions: vi.fn() }, me: { user: { id: 'u1' } } as unknown, epoch: 1, platform: false, navigate: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ platform: () => fixture.platform }));
vi.mock('../../src/ui/navigation', () => ({ navigate: fixture.navigate }));
import { RoleTemplates } from '../../src/ui/RoleTemplates';

const template = (over: Record<string, unknown> = {}) => ({
    code: 'AGENT_VERSANT', name: 'Agent du service versant', description: 'Crée et dépose les documents de son service.', scope: 'INSTITUTION',
    permissions: ['DOCUMENT_CREATE', 'FILE_INGEST'], installed: false, roleId: null, missingPermissions: [], ...over
});
const installedRole = (id: string) => ({ role: { id, code: 'AGENT_VERSANT', nom: 'Agent du service versant' }, permissions: [] });

beforeEach(() => {
    fixture.platform = true; fixture.epoch += 1; fixture.navigate.mockReset();
    fixture.api.roleTemplates.mockReset().mockResolvedValue([template(), template({ code: 'SUPERVISEUR_NATIONAL', name: 'Superviseur national', scope: 'NATIONAL' })]);
    fixture.api.installRoleTemplate.mockReset().mockResolvedValue(installedRole('r-new'));
    fixture.api.permissions.mockReset().mockResolvedValue({ items: [
        { id: 'p1', code: 'DOCUMENT_CREATE', description: 'Créer un document', domain: 'RECORDS' },
        { id: 'p2', code: 'FILE_INGEST', description: 'Déposer un fichier', domain: 'INGESTION' }
    ], page: 0, size: 100, hasMore: false });
});

it('montre chaque métier avec sa portée, son rôle, le nombre de permissions, et s’ouvre quand rien n’est installé', async () => {
    const { container } = render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findByText('Agent du service versant')).toBeTruthy();
    expect(screen.getByText('Superviseur national')).toBeTruthy();
    expect(screen.getByText('Portée institution')).toBeTruthy();
    expect(screen.getByText('Portée nationale')).toBeTruthy();
    expect(screen.getByText('0 sur 2 installés')).toBeTruthy();
    expect(screen.getAllByText('Ce rôle contient 2 permissions').length).toBe(2);
    expect(container.querySelector('details.fold')!.hasAttribute('open')).toBe(true);
});

it('reste replié quand une partie des modèles est déjà installée, et le dit', async () => {
    fixture.api.roleTemplates.mockResolvedValue([template({ installed: true, roleId: 'r1' }), template({ code: 'B', name: 'Autre' })]);
    const { container } = render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findByText('1 sur 2 installés')).toBeTruthy();
    expect(container.querySelector('details.fold')!.hasAttribute('open')).toBe(false);
});

it('l’administrateur central installe : le rôle est créé, la liste et le catalogue sont relus, aucune attribution n’est promise', async () => {
    const installed = vi.fn();
    render(<RoleTemplates onInstalled={installed} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Installer ce rôle' }))[0]!);
    await waitFor(() => expect(fixture.api.installRoleTemplate).toHaveBeenCalledTimes(1));
    expect(fixture.api.installRoleTemplate).toHaveBeenCalledWith('AGENT_VERSANT', expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(await screen.findByText(/Le rôle « Agent du service versant » est installé, sans attribution\./)).toBeTruthy();
    expect(installed).toHaveBeenCalledTimes(1);
    expect(fixture.api.roleTemplates).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ouvrir le rôle' })[0]!);
    expect(fixture.navigate).toHaveBeenCalledWith('/app/roles/r-new');
});

it('un essai qui échoue est dit, et le nouvel essai reprend la même clé : pas de doublon après une coupure', async () => {
    fixture.api.installRoleTemplate.mockRejectedValueOnce(new Error('réseau coupé')).mockResolvedValue(installedRole('r-new'));
    render(<RoleTemplates onInstalled={() => {}} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Installer ce rôle' }))[0]!);
    await waitFor(() => expect(fixture.api.installRoleTemplate).toHaveBeenCalledTimes(1));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Installer ce rôle' }))[0]!);
    await waitFor(() => expect(fixture.api.installRoleTemplate).toHaveBeenCalledTimes(2));
    const [first, second] = fixture.api.installRoleTemplate.mock.calls;
    expect(second![1]).toBe(first![1]);
    expect(await screen.findByText(/est installé, sans attribution/)).toBeTruthy();
});

it('un rôle déjà installé ne se réinstalle pas : « Déjà installé » et l’accès au rôle', async () => {
    fixture.api.roleTemplates.mockResolvedValue([template({ installed: true, roleId: 'r1' })]);
    render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findByText('Déjà installé')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Installer ce rôle' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le rôle' }));
    expect(fixture.navigate).toHaveBeenCalledWith('/app/roles/r1');
});

it('sans être administrateur central : la liste se lit, rien ne s’installe, et la raison est dite', async () => {
    fixture.platform = false;
    render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findByText('Agent du service versant')).toBeTruthy();
    expect(screen.getByText('Seul l’administrateur central installe un rôle type.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Installer ce rôle' })).toBeNull();
});

it('un modèle dont ce serveur ne connaît pas une permission ne s’installe pas, et dit laquelle', async () => {
    fixture.api.roleTemplates.mockResolvedValue([template({ missingPermissions: ['DEPOT_AUTO_SORT'] })]);
    render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findByText(/Ce serveur ne connaît pas : DEPOT_AUTO_SORT\. Installation impossible\./)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Installer ce rôle' }) as HTMLButtonElement).disabled).toBe(true);
});

it('une lecture impossible est une erreur dite, avec « Réessayer »', async () => {
    fixture.api.roleTemplates.mockRejectedValueOnce(new Error('serveur indisponible')).mockResolvedValue([template()]);
    render(<RoleTemplates onInstalled={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Réessayer/ }));
    expect(await screen.findByText('Agent du service versant')).toBeTruthy();
});

it('la liste des permissions se lit en phrases par domaine, avec le code en infobulle', async () => {
    render(<RoleTemplates onInstalled={() => {}} />);
    const [summary] = await screen.findAllByText('Ce rôle contient 2 permissions');
    fireEvent.click(summary!);
    expect(await screen.findAllByText('Créer un document')).toBeTruthy();
    expect(screen.getAllByText('Déposer un fichier')[0]!.getAttribute('title')).toBe('FILE_INGEST');
    expect(screen.getAllByText('Documents et dossiers').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dépôt de fichiers').length).toBeGreaterThan(0);
});

it('si le catalogue des permissions ne se charge pas, les codes restent affichés et l’installation reste possible', async () => {
    fixture.api.permissions.mockRejectedValue(new Error('catalogue indisponible'));
    render(<RoleTemplates onInstalled={() => {}} />);
    expect(await screen.findAllByText('DOCUMENT_CREATE')).toBeTruthy();
    expect(screen.getAllByText('Autres droits').length).toBeGreaterThan(0);
    expect((screen.getAllByRole('button', { name: 'Installer ce rôle' })[0] as HTMLButtonElement).disabled).toBe(false);
});
