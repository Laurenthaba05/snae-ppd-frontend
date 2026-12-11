import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Le profil : « Mon profil » montre les droits que le serveur a donnés (filtrables, avec leur origine), la synthèse d'une autre personne ne montre ni ses droits ni la fermeture de session.
const fixture = vi.hoisted(() => ({
    api: { summary: vi.fn() }, logout: vi.fn(), refresh: vi.fn(), epoch: 1,
    me: null as unknown, permissions: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/pages/AccountRoles', () => ({ AccountRoles: ({ title }: { title?: string }) => <div data-testid="associated">{title}</div> }));
vi.mock('../../src/pages/RolePermissions', () => ({ allPermissions: (...args: unknown[]) => fixture.permissions(...args) }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => <span>Institution pilote</span> }));
import { ProfilePage } from '../../src/pages/Profile';

const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const summary = (over: Record<string, unknown> = {}) => ({
    user: { id: ME, prenom: 'Mariama', nom: 'Diallo', email: 'mariama@exemple.test', status: 'ACTIF', scope: 'NATIONAL' },
    effectiveAccountActive: true, effectiveDirectGrants: 7, effectiveDelegatedGrants: 2, scheduledAssignments: 0, distinctPermissions: 9, delegationsWithChangedRole: 1, observedAt: '2026-10-16T08:00:00Z', ...over
});
const grants = [
    { permission: 'DOCUMENT_READ', roleCode: 'ARCHIVISTE', scope: 'INSTITUTION', delegationId: null, expiresAt: null },
    { permission: 'AUDIT_READ', roleCode: 'AUDITEUR', scope: 'NATIONAL', delegationId: 'd-1', expiresAt: '2027-01-01T00:00:00Z' }
];

beforeEach(() => {
    localStorage.setItem('snae.details-techniques', '1');
    fixture.epoch += 1; fixture.me = { user: { id: ME }, grants, truncated: false };
    fixture.api.summary.mockReset().mockResolvedValue(summary());
    fixture.permissions.mockReset().mockResolvedValue([]);
    fixture.logout.mockReset().mockResolvedValue(undefined); fixture.refresh.mockReset().mockResolvedValue(undefined);
});

it('mon profil montre ma synthèse et les compteurs du serveur', async () => {
    render(<ProfilePage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' })).toBeTruthy();
    expect(screen.getByText(/Mon profil · mariama@exemple\.test/)).toBeTruthy();
    expect(screen.getByTestId('associated').textContent).toBe('Mes rôles');
    expect(screen.getByText('Droits directs effectifs').nextSibling!.textContent).toBe('7');
    expect(screen.getByText('Droits délégués effectifs').nextSibling!.textContent).toBe('2');
    expect(screen.getByText('Délégations à réinstruire').nextSibling!.textContent).toBe('1');
    expect(fixture.api.summary).toHaveBeenCalledWith(ME, expect.anything());
});

it('mes droits se listent avec leur origine et leur échéance, et se filtrent par permission ou par rôle', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    const table = screen.getByRole('table');
    expect(within(table).getByText('DOCUMENT_READ')).toBeTruthy();
    expect(within(table).getByText('Attribution directe')).toBeTruthy();
    expect(within(table).getByText('Délégation')).toBeTruthy();
    expect(within(table).getByText('Sans échéance')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filtrer mes permissions'), { target: { value: 'auditeur' } });
    expect(within(table).queryByText('DOCUMENT_READ')).toBeNull();
    expect(within(table).getByText('AUDIT_READ')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filtrer mes permissions'), { target: { value: 'document' } });
    expect(within(table).getByText('DOCUMENT_READ')).toBeTruthy();
    expect(within(table).queryByText('AUDIT_READ')).toBeNull();
});

it('une liste de droits tronquée par le serveur le dit', async () => {
    fixture.me = { user: { id: ME }, grants, truncated: true };
    render(<ProfilePage />);
    expect(await screen.findByText('Le serveur a transmis une liste incomplète de droits. Une mise à jour du serveur est nécessaire.')).toBeTruthy();
});

it('revérifier les droits relit le profil auprès du serveur, et la fermeture de session passe par le contexte', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    fireEvent.click(screen.getByRole('button', { name: /Revérifier mes droits/ }));
    expect(fixture.refresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer ma session' }));
    expect(fixture.logout).toHaveBeenCalledTimes(1);
});

it('la synthèse d’une autre personne ne montre ni mes droits, ni la fermeture de session, ni la revérification', async () => {
    fixture.api.summary.mockResolvedValue(summary({ user: { id: OTHER, prenom: 'Ousmane', nom: null, email: null, status: 'SUSPENDU', scope: 'INSTITUTION' } }));
    render(<ProfilePage userId={OTHER} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ousmane' })).toBeTruthy();
    expect(screen.getByText(/Synthèse des accès · Adresse non renseignée/)).toBeTruthy();
    expect(screen.getByTestId('associated').textContent).toBe('Rôles');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fermer ma session' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Revérifier mes droits/ })).toBeNull();
    expect(fixture.api.summary).toHaveBeenCalledWith(OTHER, expect.anything());
});

it('une erreur du serveur est dite avec une relecture possible, sans afficher de compteurs', async () => {
    fixture.api.summary.mockRejectedValueOnce(new Error('Indisponible'));
    render(<ProfilePage />);
    expect(await screen.findByText('Indisponible')).toBeTruthy();
    expect(screen.queryByText('Droits directs effectifs')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Réessayer la lecture/ }));
    expect(await screen.findByText('Droits directs effectifs')).toBeTruthy();
});

it('le texte rappelle qu’aucun jeton ni mot de passe n’est gardé dans le navigateur', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    expect(screen.getByText(/Aucun mot de passe ni code d’accès n’est enregistré par le navigateur/)).toBeTruthy();
});

it('les droits après la 500e ligne restent filtrables et accessibles par pagination', async () => {
    fixture.me = { user: { id: ME }, truncated: false, grants: Array.from({length: 620}, (_, i) => ({...grants[0], permission: 'PERMISSION_' + i, roleCode: i === 619 ? 'ULTIME_ROLE' : 'LECTEUR'})) };
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    expect(screen.getAllByRole('row')).toHaveLength(101);
    expect(screen.queryByText('PERMISSION_619')).toBeNull();
    for(let i=0;i<6;i++) fireEvent.click(screen.getByRole('button',{name:'Suivante'}));
    expect(screen.getByText('PERMISSION_619')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(21);
    fireEvent.change(screen.getByLabelText('Filtrer mes permissions'),{target:{value:'ultime_role'}});
    expect(screen.getByText('PERMISSION_619')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('button',{name:'Précédente'}).hasAttribute('disabled')).toBe(true);
});

it('par défaut, mon profil dit mes rôles en clair et garde les compteurs, les codes de droits et l’identifiant repliés', async () => {
    localStorage.removeItem('snae.details-techniques');
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    expect(screen.getByTestId('associated')).toBeTruthy();
    expect(screen.queryByText('Droits directs effectifs')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('DOCUMENT_READ')).toBeNull();
    expect(screen.queryByText(ME)).toBeNull();
    const fold = screen.getByText('Détails techniques').closest('details') as HTMLDetailsElement;
    fold.open = true; fireEvent(fold, new Event('toggle'));
    expect(screen.getByText('Droits directs effectifs')).toBeTruthy();
    expect(within(screen.getByRole('table')).getByText('DOCUMENT_READ')).toBeTruthy();
    expect(localStorage.getItem('snae.details-techniques')).toBe('1');
    fold.open = false; fireEvent(fold, new Event('toggle'));
    expect(screen.queryByRole('table')).toBeNull();
    expect(localStorage.getItem('snae.details-techniques')).toBe('0');
});

it('la synthèse des accès d’une autre personne garde ses compteurs visibles : elle s’adresse à un administrateur', async () => {
    localStorage.removeItem('snae.details-techniques');
    fixture.api.summary.mockResolvedValue(summary({ user: { id: OTHER, prenom: 'Ousmane', nom: 'Bah', email: 'o@exemple.test', status: 'ACTIF', scope: 'INSTITUTION' } }));
    render(<ProfilePage userId={OTHER} />);
    expect(await screen.findByText('Droits directs effectifs')).toBeTruthy();
    expect(screen.queryByText('Détails techniques')).toBeNull();
});

const ACTIVE = { id: ME, status: 'ACTIF', accountType: 'USER' };
const grantOf = (permission: string) => ({ permission, roleCode: 'ADMIN', scope: 'NATIONAL', institutionId: null, departmentId: null, expiresAt: null,
    delegationId: null });
const catalog = (pairs: Array<[string, string]>) => pairs.map(([code, domain]) => ({ id: code, code, domain, description: null }));

it('mes droits se rangent par domaine, en clair, quand je peux lire le catalogue des permissions', async () => {
    fixture.me = { user: ACTIVE, truncated: false, grants: ['DOCUMENT_READ', 'DOCUMENT_WRITE', 'AUDIT_READ', 'IAM_ROLE_READ', 'INCONNU_X'].map(grantOf) };
    fixture.permissions.mockResolvedValue(catalog([['DOCUMENT_READ', 'RECORDS'], ['DOCUMENT_WRITE', 'RECORDS'], ['AUDIT_READ', 'AUDIT'], ['IAM_ROLE_READ', 'IAM']]));
    const { container } = render(<ProfilePage />);
    expect(await screen.findByText('5 droits dans 4 domaines')).toBeTruthy();
    expect(Array.from(container.querySelectorAll('.domain-chip')).map(chip => chip.textContent))
        .toEqual(['Documents et dossiers 2', 'Identité et habilitations 1', 'Journal d’audit 1', 'Autres droits 1']);
});

it('sans le droit de lire les rôles, le bloc des domaines n’apparaît pas et le catalogue n’est pas demandé', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { level: 1, name: 'Mariama Diallo' });
    expect(screen.queryByText('Mes droits par domaine')).toBeNull();
    expect(fixture.permissions).not.toHaveBeenCalled();
});

it('au-delà de huit domaines, les autres se montrent à la demande', async () => {
    const domains = Array.from({ length: 10 }, (_, i) => 'DOMAINE_' + i);
    fixture.me = { user: ACTIVE, truncated: false, grants: [grantOf('IAM_ROLE_READ'), ...domains.map(d => grantOf('DROIT_' + d))] };
    fixture.permissions.mockResolvedValue(catalog([['IAM_ROLE_READ', 'IAM'], ...domains.map((d): [string, string] => ['DROIT_' + d, d])]));
    const { container } = render(<ProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: '+ 3 autres domaines' }));
    expect(container.querySelectorAll('.domain-chip:not(.domain-more)')).toHaveLength(11);
    fireEvent.click(screen.getByRole('button', { name: 'Voir moins' }));
    expect(container.querySelectorAll('.domain-chip:not(.domain-more)')).toHaveLength(8);
});
