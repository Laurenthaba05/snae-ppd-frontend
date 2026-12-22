import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les référentiels (institutions, départements, identités, rôles) : les départements ne se consultent que dans une institution choisie, la création est réservée à qui en a le droit
// (la plateforme pour les institutions et les rôles), la recherche porte sur toutes les pages, et la pagination suit le serveur.
const fixture = vi.hoisted(() => ({
    api: { list: vi.fn(), userOverview: vi.fn() }, me: { user: { id: 'u1' } } as unknown, epoch: 1,
    scope: { institutionId: null as string | null, departmentId: null as string | null }, setScope: vi.fn(),
    allowed: new Set<string>(), platform: false, navigate: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope, setScope: fixture.setScope }) }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code), platform: () => fixture.platform }));
vi.mock('../../src/ui/navigation', () => ({ navigate: fixture.navigate }));
vi.mock('../../src/ui/names', () => ({ EntityName: ({ id, fallback }: { id: string | null; fallback?: string }) => <span>{id ? 'Institution ' + id : fallback ?? '—'}</span> }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: ({ onChange }: { onChange: (v: string) => void }) => <button onClick={() => onChange('inst-9')}>Choisir inst-9</button> }));
vi.mock('../../src/pages/EntityForm', () => ({ EntityForm: ({ kind, onSuccess, onClose }: { kind: string; onSuccess: () => void; onClose: () => void }) => <div role="dialog" aria-label={'Formulaire ' + kind}><button onClick={() => { onSuccess(); onClose(); }}>Enregistrer le formulaire</button></div> }));
vi.mock('../../src/ui/InstitutionImport', () => ({ InstitutionImport: ({ onClose }: { onClose: () => void }) => <div role="dialog" aria-label="Import des institutions"><button onClick={onClose}>Fermer l’import</button></div> }));
vi.mock('../../src/ui/DepartmentImport', () => ({ DepartmentImport: ({ initialInstitutionId }: { initialInstitutionId: string | null }) => <div role="dialog" aria-label="Import des départements">{initialInstitutionId}</div> }));
vi.mock('../../src/ui/RoleTemplates', () => ({ RoleTemplates: () => <div data-testid="role-templates" /> }));
vi.mock('../../src/ui/UserImport', () => ({ UserImport: ({ initialInstitutionId }: { initialInstitutionId: string | null }) => <div role="dialog" aria-label="Import des utilisateurs">{initialInstitutionId}</div> }));
import { CatalogPage } from '../../src/pages/Catalog';

const page = (items: unknown[], hasMore = false, p = 0) => ({ items, page: p, size: 20, hasMore });
const institution = (n: number, over: Record<string, unknown> = {}) => ({ id: 'i' + n, nom: 'Institution ' + n, sigle: 'I' + n, code: 'INS-' + n, typeInstitution: 'MINISTERE', status: 'ACTIF', version: n, ...over });
const person = (n: number, over: Record<string, unknown> = {}) => ({ id: 'u' + n, prenom: 'Aïssatou', nom: 'Barry ' + n, email: n + '@exemple.test',
    institutionId: 'i1', accountType: 'USER', scope: 'INSTITUTION', ssoId: 'sujet-' + n, status: 'SUSPENDU', version: 2, ...over });
const overview = (over: Record<string, unknown> = {}) => ({ total: 11, active: 11, inactive: 0, suspended: 0, archived: 0, human: 11, service: 0,
    missingEmail: 0, missingSso: 0, missingName: 0, ...over });

beforeEach(() => {
    fixture.allowed = new Set(); fixture.platform = false; fixture.epoch += 1; fixture.navigate.mockReset(); fixture.setScope.mockReset();
    fixture.scope = { institutionId: null, departmentId: null };
    fixture.api.list.mockReset().mockResolvedValue(page([institution(1), institution(2, { status: 'ARCHIVE', typeInstitution: 'COLLECTIVITE' })]));
    fixture.api.userOverview.mockReset().mockResolvedValue(overview());
});

it('les institutions s’affichent avec leur sigle, leur code, leur type en clair et leur statut, sans numéro de version', async () => {
    render(<CatalogPage kind="institutions" />);
    expect(await screen.findByText('Institution 1')).toBeTruthy();
    expect(fixture.api.list).toHaveBeenCalledWith('institutions', { page: 0, size: 20, institutionId: null }, expect.anything());
    expect(screen.getByText('I1 · INS-1')).toBeTruthy();
    expect(screen.getByText('Ministère')).toBeTruthy();
    expect(screen.getByText('Collectivité')).toBeTruthy();
    expect(screen.queryByText('v2')).toBeNull();
    expect(screen.getByText('Archivé')).toBeTruthy();
});

it('ouvrir une ligne par son nom va à la fiche de la ressource', async () => {
    render(<CatalogPage kind="institutions" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Institution 1' }));
    expect(fixture.navigate).toHaveBeenCalledWith('/app/institutions/i1');
    fireEvent.click(screen.getByRole('button', { name: 'Institution 2' }));
    expect(fixture.navigate).toHaveBeenCalledWith('/app/institutions/i2');
});

it('les départements exigent une institution : rien n’est lu tant qu’elle n’est pas choisie, puis le choix fixe le périmètre', async () => {
    render(<CatalogPage kind="departments" />);
    expect(await screen.findByText('Choisissez une institution')).toBeTruthy();
    expect(fixture.api.list).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Filtrer Départements')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choisir inst-9' }));
    expect(fixture.setScope).toHaveBeenCalledWith({ institutionId: 'inst-9', departmentId: null });
});

it('les départements d’une institution se lisent dans son périmètre, avec leur type d’unité et leur rattachement', async () => {
    fixture.scope = { institutionId: 'i1', departmentId: null };
    fixture.api.list.mockResolvedValue(page([{ id: 'd1', nom: 'Direction des archives', code: 'DA', typeUnite: 'DIRECTION', institutionId: 'i1', status: 'ACTIF', version: 1 }]));
    render(<CatalogPage kind="departments" />);
    expect(await screen.findByText('Direction des archives')).toBeTruthy();
    expect(fixture.api.list).toHaveBeenCalledWith('departments', { page: 0, size: 20, institutionId: 'i1', departmentId: null }, expect.anything());
    expect(screen.getByText('DA · Direction')).toBeTruthy();
    expect(screen.getAllByText('Institution i1')).toHaveLength(2);
});

it('les identités montrent le prénom, le nom, le contact et une institution nommée, jamais un identifiant seul', async () => {
    fixture.api.list.mockResolvedValue(page([person(1), person(2, { prenom: null, nom: null, email: null, institutionId: null, scope: 'NATIONAL' })]));
    render(<CatalogPage kind="users" />);
    expect(await screen.findByText('Aïssatou Barry 1')).toBeTruthy();
    expect(screen.getByText('1@exemple.test')).toBeTruthy();
    expect(screen.getByText('Institution i1')).toBeTruthy();
    expect(screen.getByText('Compte sans nom')).toBeTruthy();
    expect(screen.getByText('Adresse non renseignée')).toBeTruthy();
    // un compte national ne dit « National » qu'une fois : par sa portée, sans institution
    expect(screen.getAllByText('National')).toHaveLength(1);
    expect(screen.getAllByText('Suspendu')).toHaveLength(2);
});

it('un compte ne dit que ce qui lui manque : un nom absent et un identifiant de connexion absent, pas une mention sur chaque ligne', async () => {
    fixture.api.list.mockResolvedValue(page([person(1), person(2, { prenom: null, nom: null, ssoId: null })]));
    render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1');
    expect(screen.getAllByText('Nom manquant')).toHaveLength(1);
    expect(screen.getAllByText('Sans identifiant de connexion')).toHaveLength(1);
    expect(screen.queryByText('Identifiant SSO renseigné')).toBeNull();
});

it('recherche et statut sont transmis au serveur avant pagination', async () => {
    fixture.api.list.mockImplementation(async (_k: string, params: {q?:string;status?:string}) =>
        page(params.status ? [] : params.q ? [institution(31,{code:'INS-31'})] : [institution(1)]));
    render(<CatalogPage kind="institutions" />);
    await screen.findByText('Institution 1');
    fireEvent.change(screen.getByLabelText('Filtrer Institutions'), {target:{value:'INS-31'}});
    expect(await screen.findByText('Institution 31')).toBeTruthy();
    expect(screen.queryByText('Institution 1')).toBeNull();
    expect(fixture.api.list).toHaveBeenLastCalledWith('institutions',expect.objectContaining({q:'INS-31',page:0}),expect.anything());
    fireEvent.change(screen.getByLabelText('Statut dans le catalogue'),{target:{value:'ACTIF'}});
    expect(await screen.findByText('Aucun résultat dans ce périmètre')).toBeTruthy();
    expect(fixture.api.list).toHaveBeenLastCalledWith('institutions',expect.objectContaining({q:'INS-31',status:'ACTIF',page:0}),expect.anything());
    fireEvent.click(screen.getByRole('button',{name:'Effacer les filtres'}));
    expect(await screen.findByText('Institution 1')).toBeTruthy();
});

it('un périmètre sans ressource le dit autrement qu’un filtre sans résultat', async () => {
    fixture.api.list.mockResolvedValue(page([]));
    render(<CatalogPage kind="roles" />);
    expect(await screen.findByText('Aucune ressource dans ce périmètre')).toBeTruthy();
    expect(fixture.api.list).toHaveBeenCalledWith('roles', { page: 0, size: 20 }, expect.anything());
});

it('une erreur du serveur est dite avec une relecture, et Actualiser relit la liste', async () => {
    fixture.api.list.mockRejectedValueOnce(new Error('Annuaire indisponible'));
    render(<CatalogPage kind="institutions" />);
    expect(await screen.findByText('Annuaire indisponible')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer la lecture' }));
    expect(await screen.findByText('Institution 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Actualiser la liste' }));
    await waitFor(() => expect(fixture.api.list).toHaveBeenCalledTimes(3));
});

it('la pagination suit le serveur : suivante demande la page d’après, précédente est inactive sur la première', async () => {
    fixture.api.list.mockImplementation(async (_k: string, params: { page: number }) => params.page === 0 ? page([institution(1)], true, 0) : page([institution(3)], false, 1));
    render(<CatalogPage kind="institutions" />);
    await screen.findByText('Institution 1');
    expect((screen.getByRole('button', { name: 'Précédente' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Suivante' }));
    expect(await screen.findByText('Institution 3')).toBeTruthy();
    expect(fixture.api.list).toHaveBeenLastCalledWith('institutions', expect.objectContaining({ page: 1 }), expect.anything());
    expect((screen.getByRole('button', { name: 'Suivante' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Précédente' }));
    expect(await screen.findByText('Institution 1')).toBeTruthy();
});

it('changer de périmètre revient à la première page et efface les filtres', async () => {
    fixture.scope = { institutionId: 'i1', departmentId: null };
    fixture.api.list.mockImplementation(async (_k: string, params: { page: number }) => params.page === 0 ? page([person(1)], true, 0) : page([person(2)], false, 1));
    const view = render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1');
    fireEvent.change(screen.getByLabelText('Filtrer Utilisateurs'), { target: { value: 'barry' } });
    await screen.findByText('Aïssatou Barry 1');
    fireEvent.click(screen.getByRole('button', { name: 'Suivante' }));
    await screen.findByText('Aïssatou Barry 2');
    fixture.scope = { institutionId: 'i2', departmentId: null };
    fixture.epoch += 1;
    view.rerender(<CatalogPage kind="users" />);
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users', expect.objectContaining({ page: 0, institutionId: 'i2' }), expect.anything()));
    expect((screen.getByLabelText('Filtrer Utilisateurs') as HTMLInputElement).value).toBe('');
});

it('sans droit de gestion, aucune création n’est proposée ; avec, le bouton dit ce qu’il ajoute', async () => {
    const first = render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1').catch(() => null);
    expect(screen.queryByRole('button', { name: /Ajouter/ })).toBeNull();
    first.unmount();
    fixture.epoch += 1; fixture.allowed = new Set(['IAM_USER_MANAGE']);
    render(<CatalogPage kind="users" />);
    expect(await screen.findByRole('button', { name: 'Ajouter un utilisateur' })).toBeTruthy();
});

it('les institutions et les rôles ne se créent que par la plateforme ; l’import n’existe que pour les institutions et les départements', async () => {
    fixture.allowed = new Set(['IAM_INSTITUTION_MANAGE', 'IAM_ROLE_MANAGE']);
    const first = render(<CatalogPage kind="institutions" />);
    await screen.findByText('Institution 1');
    expect(screen.queryByRole('button', { name: /Ajouter/ })).toBeNull();
    first.unmount();
    fixture.epoch += 1; fixture.platform = true;
    const second = render(<CatalogPage kind="institutions" />);
    expect(await screen.findByRole('button', { name: 'Ajouter une institution' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importer depuis Excel' })).toBeTruthy();
    second.unmount();
    fixture.epoch += 1; fixture.api.list.mockResolvedValue(page([]));
    render(<CatalogPage kind="roles" />);
    expect(await screen.findByRole('button', { name: 'Ajouter un rôle' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Importer depuis Excel' })).toBeNull();
});

it('créer une ressource ouvre le formulaire de son type, et l’enregistrer relit la liste', async () => {
    fixture.platform = true;
    render(<CatalogPage kind="institutions" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter une institution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Formulaire institutions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer le formulaire' }));
    await waitFor(() => expect(fixture.api.list).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('l’import des départements reçoit l’institution du périmètre ; celui des institutions se referme', async () => {
    fixture.scope = { institutionId: 'i1', departmentId: null };
    fixture.allowed = new Set(['IAM_DEPARTMENT_MANAGE']);
    fixture.api.list.mockResolvedValue(page([]));
    const first = render(<CatalogPage kind="departments" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Importer depuis Excel' }));
    expect((await screen.findByRole('dialog', { name: 'Import des départements' })).textContent).toBe('i1');
    first.unmount();
    fixture.epoch += 1; fixture.platform = true; fixture.scope = { institutionId: null, departmentId: null };
    render(<CatalogPage kind="institutions" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Importer depuis Excel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer l’import' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('les filtres des comptes et la taille de page sont transmis au backend', async () => {
    fixture.api.list.mockResolvedValue(page([person(1)]));
    render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1');
    expect(screen.queryByLabelText('Type de compte')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.change(screen.getByLabelText('Type de compte'), { target: { value: 'USER' } });
    fireEvent.change(screen.getByLabelText('Portée du compte'), { target: { value: 'INSTITUTION' } });
    fireEvent.change(screen.getByLabelText('Informations manquantes'), { target: { value: 'MISSING_EMAIL' } });
    fireEvent.change(await screen.findByLabelText('Lignes par page'), { target: { value: '100' } });
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users',
        expect.objectContaining({ accountType: 'USER', accountScope: 'INSTITUTION', completeness: 'MISSING_EMAIL', size: 100, page: 0 }), expect.anything()));
    fireEvent.click(screen.getByText('Effacer les filtres'));
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users', { page: 0, size: 100, institutionId: null, departmentId: null }, expect.anything()));
});

it('chaque filtre de compte actif devient une pastille que l’on retire d’un clic, et le bouton Filtres en donne le nombre', async () => {
    fixture.api.list.mockResolvedValue(page([person(1)]));
    render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1');
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.change(screen.getByLabelText('Type de compte'), { target: { value: 'SERVICE' } });
    fireEvent.change(screen.getByLabelText('Portée du compte'), { target: { value: 'INSTITUTION' } });
    fireEvent.change(screen.getByLabelText('Informations manquantes'), { target: { value: 'MISSING_NAME' } });
    expect(screen.getByRole('button', { name: 'Filtres3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retirer le filtre : Portée : Institution' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retirer le filtre : Comptes techniques' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre : Sans nom' }));
    expect(screen.queryByRole('button', { name: 'Retirer le filtre : Sans nom' })).toBeNull();
    expect((screen.getByLabelText('Informations manquantes') as HTMLSelectElement).value).toBe('');
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users', expect.not.objectContaining({ completeness: expect.anything() }), expect.anything()));
    expect(fixture.api.list).toHaveBeenLastCalledWith('users', expect.objectContaining({ accountType: 'SERVICE' }), expect.anything());
});

it('les onglets de statut portent les compteurs du serveur et filtrent la liste sans changer les compteurs de statut', async () => {
    fixture.api.userOverview.mockResolvedValue(overview({ total: 11, active: 8, suspended: 2, inactive: 1 }));
    fixture.api.list.mockResolvedValue(page([person(1)]));
    render(<CatalogPage kind="users" />);
    expect(await screen.findByText('11 comptes')).toBeTruthy();
    const tabs = within(screen.getByRole('group', { name: 'Statut des comptes' }));
    expect(tabs.getByRole('button', { name: 'Suspendus2' })).toBeTruthy();
    expect(tabs.getByRole('button', { name: 'Tous11' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tabs.getByRole('button', { name: 'Suspendus2' }));
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users', expect.objectContaining({ status: 'SUSPENDU', page: 0 }), expect.anything()));
    expect(tabs.getByRole('button', { name: 'Suspendus2' }).getAttribute('aria-pressed')).toBe('true');
    // les compteurs gardent tous les statuts : le statut choisi n’est pas envoyé
    expect(fixture.api.userOverview).toHaveBeenLastCalledWith(expect.not.objectContaining({ status: expect.anything() }), expect.anything());
    fireEvent.click(tabs.getByRole('button', { name: 'Tous11' }));
    await waitFor(() => expect(fixture.api.list).toHaveBeenLastCalledWith('users', expect.not.objectContaining({ status: expect.anything() }), expect.anything()));
});

it('une recherche réduit la liste : la ligne sous le titre dit combien de comptes y correspondent', async () => {
    fixture.api.userOverview.mockImplementation(async (params: { q?: string }) => params.q ? overview({ total: 3 }) : overview());
    fixture.api.list.mockResolvedValue(page([person(1)]));
    render(<CatalogPage kind="users" />);
    expect(await screen.findByText('11 comptes')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filtrer Utilisateurs'), { target: { value: 'barry' } });
    expect(await screen.findByText('3 comptes correspondant à la recherche')).toBeTruthy();
});

it('des compteurs qui ne se lisent pas ne cassent ni la liste ni les onglets, qui restent sans nombre', async () => {
    fixture.api.userOverview.mockRejectedValue(new Error('Compteurs indisponibles'));
    fixture.api.list.mockResolvedValue(page([person(1)]));
    render(<CatalogPage kind="users" />);
    expect(await screen.findByText('Aïssatou Barry 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suspendus' })).toBeTruthy();
    expect(screen.queryByText(/^\d+ comptes/)).toBeNull();
});

it('les institutions, départements et rôles n’ont ni onglets de statut ni compteurs : un simple filtre de statut', async () => {
    render(<CatalogPage kind="institutions" />);
    await screen.findByText('Institution 1');
    expect(screen.queryByRole('group', { name: 'Statut des comptes' })).toBeNull();
    expect(fixture.api.userOverview).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Statut dans le catalogue')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Filtres' })).toBeNull();
});

it('une liste de départements dit de quelle institution ils sont', async () => {
    fixture.scope = { institutionId: 'i1', departmentId: null };
    fixture.api.list.mockResolvedValue(page([]));
    render(<CatalogPage kind="departments" />);
    expect(await screen.findByText(/^Institution :/)).toBeTruthy();
});

it('l’ajout en masse des comptes n’est proposé qu’à qui peut créer des comptes, attribuer des rôles et importer', async () => {
    fixture.api.list.mockResolvedValue(page([person(1)]));
    fixture.scope = { institutionId: 'i1', departmentId: null };
    fixture.allowed = new Set(['IAM_USER_MANAGE', 'IAM_ASSIGNMENT_MANAGE', 'ACQUISITION_IMPORT_PREVIEW']);
    const view = render(<CatalogPage kind="users" />);
    await screen.findByText('Aïssatou Barry 1');
    expect(screen.queryByRole('button', { name: 'Importer depuis Excel' })).toBeNull();
    fixture.allowed.add('ACQUISITION_IMPORT_EXECUTE');
    view.rerender(<CatalogPage kind="users" />);
    fireEvent.click(screen.getByRole('button', { name: 'Importer depuis Excel' }));
    expect(screen.getByRole('dialog', { name: 'Import des utilisateurs' }).textContent).toBe('i1');
});
