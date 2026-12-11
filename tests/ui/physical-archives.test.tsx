import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les archives physiques : des onglets ; dans « Magasins », l'arbre des lieux, puis les unités du lieu choisi et les archives de l'unité ouverte ; les actions de gestion ne se proposent qu'avec l'habilitation, activer ou
// désactiver passe par une commande avec sa clé, et un refus du serveur est dit à l'écran (jamais avalé en silence).
const fixture = vi.hoisted(() => ({
    physicalArchives: {
        locations: vi.fn(), storageUnits: vi.fn(), storageUnitsByLocation: vi.fn(), archivesByStorageUnit: vi.fn(), archive: vi.fn(), command: vi.fn(), restorations: vi.fn(),
        movementsByArchive: vi.fn(), restorationsByArchive: vi.fn(), placement: vi.fn(), findArchives: vi.fn(), vocabulary: vi.fn(), readings: vi.fn(), conditionAlerts: vi.fn(), exitRequestsByArchive: vi.fn(),
        exitRequests: vi.fn(), placementGaps: vi.fn()
    },
    me: { user: { id: 'u1' } } as unknown, epoch: 1, allowed: new Set<string>(), navigate: vi.fn(), print: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
// un droit est donné « partout » (code seul) ou pour un propriétaire précis (code@institution) ; sans propriétaire (dépôt national), seul le code seul le couvre
vi.mock('../../src/core/policy', () => ({
    can: (_me: unknown, code: string, target?: { institutionId?: string | null }) => target?.institutionId ? fixture.allowed.has(code + '@' + target.institutionId) || fixture.allowed.has(code + '@*') : fixture.allowed.has(code),
    canAnywhere: (_me: unknown, code: string) => [...fixture.allowed].some(a => a === code || a.startsWith(code + '@'))
}));
vi.mock('../../src/ui/InstitutionChoice', () => ({
    InstitutionChoice: ({ value, onChange }: { value: string; onChange: (id: string) => void }) => <select aria-label="Institution propriétaire" value={value} onChange={e => onChange(e.target.value)}><option value="">Dépôt national</option><option value="inst-a">Institution A</option></select>
}));
vi.mock('../../src/ui/navigation', () => ({ navigate: fixture.navigate }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {} }) }));
vi.mock('../../src/ui/PhysicalElimination', () => ({ PhysicalEliminationSection: () => <div data-testid="elimination" /> }));
vi.mock('../../src/ui/PhysicalRisk', () => ({ PhysicalRiskSection: () => <div data-testid="risk" /> }));
vi.mock('../../src/ui/printHtml', () => ({ printHtml: fixture.print }));
vi.mock('../../src/ui/PhysicalInventory', () => ({ PhysicalInventoryDialog: ({ unit, archives, onClose }: { unit: { cote: string }; archives: unknown[]; onClose: () => void }) => <div role="dialog" aria-label="Récolement"><span>Récolement de {unit.cote} : {archives.length} archives</span><button type="button" onClick={onClose}>Fermer le récolement</button></div> }));
vi.mock('../../src/ui/PhysicalGaps', () => ({ PhysicalGapsSection: () => <div data-testid="gaps" /> }));
vi.mock('../../src/ui/PhysicalOccupation', () => ({ PhysicalOccupationSection: () => <div data-testid="occupation" /> }));
// La file et les demandes de sortie ont leurs propres tests (physical-exit) : ici, on vérifie seulement la place qu'elles prennent dans la page et dans la fiche.
vi.mock('../../src/ui/PhysicalExit', () => ({
    ExitQueueSection: () => <div data-testid="exit-queue" />,
    ArchiveExits: ({ canRequest, request }: { canRequest: boolean; request?: { open: boolean } }) =>
        <div data-testid="archive-exits">{canRequest ? 'Droit de demander' : 'Lecture seule'}{request?.open ? ' · demande ouverte' : ''}</div>
}));
// La recherche et la fiche d'emplacement ont leurs propres tests : ici, on vérifie seulement comment la page les accueille.
vi.mock('../../src/ui/PhysicalArchiveFinder', () => ({
    PhysicalArchiveFinder: ({ onOpen }: { onOpen: (found: unknown) => void }) => <button type="button" onClick={() => onOpen({ id: 'a1', cote: 'ARCH-1950-001', habituel: { unitId: 'u1' } })}>Archive trouvée</button>
}));
vi.mock('../../src/ui/ArchiveWhere', () => ({ ArchiveWhere: () => <div data-testid="where" /> }));
vi.mock('../../src/ui/HeritagePlacement', () => ({ PlacementHistory: () => <div data-testid="history" /> }));
vi.mock('../../src/ui/names', () => ({
    DocumentName: ({ id }: { id: string }) => <span>{id === 'doc-1' ? 'Registre des naissances' : 'Document'}</span>,
    EntityName: ({ id }: { id: string }) => <span>{'Institution ' + id}</span>
}));
// « Numériser cet original » ouvre la fenêtre d'ajout en mode papier (testée à part) ; le choix d'un document passe par un sélecteur nommé.
vi.mock('../../src/ui/AddDocumentDialog', () => ({
    AddDocumentDialog: ({ paper }: { paper?: { original?: { cote: string; place: string; institutionId: string | null } } }) =>
        <div role="dialog" aria-label="Numériser un document papier"><span>{paper?.original?.cote}</span><span>{paper?.original?.place}</span></div>
}));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    ArchiveRecordPicker: ({ institution, onChange }: { institution: string; onChange: (id: string) => void }) =>
        <button type="button" aria-label="Choisir le document" data-institution={institution}
            onClick={() => onChange('99999999-9999-4999-8999-999999999999')}>Choisir</button>
}));
import { PhysicalArchivesPage, RestorationListPage } from '../../src/pages/PhysicalArchives';

const location = (id: string, libelle: string, over: Record<string, unknown> = {}) => ({ id, libelle, typeLocalisation: 'MAGASIN', code: null, statut: 'ACTIVE', parentId: null, ...over });
const unit = (id: string, cote: string, over: Record<string, unknown> = {}) => ({ id, cote, typeUnite: 'BOITE', capacite: 40, statut: 'ACTIVE', localisationId: 'l1', ...over });
const archive = (id: string, cote: string, over: Record<string, unknown> = {}) => ({ id, cote, support: 'PAPIER', etatPhysique: 'BON', documentId: null, uniteStockageId: 'u1', versionLock: 3, intitule: null, ...over });

beforeEach(() => {
    fixture.allowed = new Set(); fixture.epoch += 1; fixture.navigate.mockReset();
    const api = fixture.physicalArchives;
    api.locations.mockReset().mockResolvedValue([location('l2', 'Rayonnage B', { parentId: 'l1', code: 'R-B' }), location('l1', 'Magasin central', { typeLocalisation: 'BATIMENT' }), location('l3', 'Annexe', { statut: 'INACTIVE' })]);
    api.storageUnits.mockReset().mockResolvedValue([unit('u1', 'BOITE-001')]);
    api.storageUnitsByLocation.mockReset().mockResolvedValue([unit('u1', 'BOITE-001'), unit('u2', 'BOITE-002', { statut: 'INACTIVE', capacite: null })]);
    api.archivesByStorageUnit.mockReset().mockResolvedValue([archive('a1', 'ARCH-1950-001', { documentId: 'doc-1' }), archive('a2', 'ARCH-1950-002', { support: null, etatPhysique: 'DEGRADE' })]);
    api.archive.mockReset().mockResolvedValue(archive('a1', 'ARCH-1950-001', { uniteStockageId: 'u1' }));
    api.command.mockReset().mockResolvedValue({});
    api.restorations.mockReset().mockResolvedValue([]);
    api.placement.mockReset().mockResolvedValue({ archiveId: 'a1', cote: 'ARCH-1950-001', ecarts: [] });
    api.findArchives.mockReset().mockResolvedValue({ items: [], page: 0, size: 20, hasMore: false });
    api.vocabulary.mockReset().mockResolvedValue([]);
    api.readings.mockReset().mockResolvedValue({ items: [], page: 0, size: 20, hasMore: false });
    api.conditionAlerts.mockReset().mockResolvedValue({ items: [], page: 0, size: 20, hasMore: false });
    api.exitRequestsByArchive.mockReset().mockResolvedValue([]);
    api.movementsByArchive.mockReset().mockResolvedValue([]); api.restorationsByArchive.mockReset().mockResolvedValue([]);
    api.exitRequests.mockReset().mockResolvedValue({ items: [], page: 0, size: 20, hasMore: false });
    api.placementGaps.mockReset().mockResolvedValue({ items: [], page: 0, size: 1, total: 0, hasMore: false });
});

const tree = () => screen.findByRole('navigation', { name: 'Lieux de conservation' });
const choose = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const menu = () => fireEvent.click(screen.getByRole('button', { name: 'Autres actions' }));
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const card = async (cote: string) => (await screen.findByRole('button', { name: cote })).closest('li') as HTMLElement;
const createLocation = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer un emplacement' }));
    return await screen.findByRole('dialog', { name: 'Créer un emplacement' });
};

it('les lieux s’affichent en arbre : le parent d’abord, ses enfants en retrait, le reste trié par libellé', async () => {
    render(<PhysicalArchivesPage />);
    const nav = await tree();
    await within(nav).findByText('Magasin central');
    const buttons = within(nav).getAllByRole('button');
    expect(buttons.map(item => item.querySelector('.pa-tree-name')!.textContent)).toEqual(['Annexe', 'Magasin central', 'Rayonnage B']);
    expect(parseInt(buttons[2]!.style.paddingLeft)).toBeGreaterThan(parseInt(buttons[1]!.style.paddingLeft));
    expect(screen.getByText('Choisissez un lieu')).toBeTruthy();
    await choose('Rayonnage B');
    expect(screen.getByText('R-B')).toBeTruthy();
});

it('une seule chose à la fois : chaque travail a son onglet, avec ce qui attend quelqu’un', async () => {
    fixture.allowed = new Set(['DISPOSITION_PROPOSE', 'PHYSICALARCHIVES_READ']);
    fixture.physicalArchives.exitRequests.mockResolvedValue({ items: [{ id: 'r1' }, { id: 'r2' }], page: 0, size: 20, hasMore: false });
    fixture.physicalArchives.placementGaps.mockResolvedValue({ items: [], page: 0, size: 1, total: 3, hasMore: false });
    fixture.physicalArchives.conditionAlerts.mockResolvedValue({ items: [], page: 0, size: 20, hasMore: false });
    render(<PhysicalArchivesPage />);
    expect(await screen.findByRole('tab', { name: /^Sorties 2$/ })).toBeTruthy();
    expect(await screen.findByRole('tab', { name: /^Écarts et alertes 3$/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Magasins' }).getAttribute('aria-selected')).toBe('true');
    for (const id of ['exit-queue', 'gaps', 'occupation', 'elimination', 'risk']) expect(screen.queryByTestId(id)).toBeNull();
    openTab(/^Sorties/);
    expect(screen.getByTestId('exit-queue')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Lieux de conservation' })).toBeNull();
    openTab(/^Écarts/);
    expect(screen.getByTestId('gaps')).toBeTruthy();
    openTab(/^Occupation/);
    expect(screen.getByTestId('occupation')).toBeTruthy();
    openTab(/^Élimination/);
    expect(screen.getByTestId('elimination')).toBeTruthy();
    openTab(/^Risques/);
    expect(screen.getByTestId('risk')).toBeTruthy();
});

it('un onglet réservé n’est pas proposé à qui n’en a pas le droit', async () => {
    render(<PhysicalArchivesPage />);
    await tree();
    expect(screen.queryByRole('tab', { name: /^Élimination/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: /^Risques/ })).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
});

it('sans habilitation, aucune action de gestion n’est proposée', async () => {
    render(<PhysicalArchivesPage />);
    await choose('Magasin central');
    await screen.findByText('BOITE-001');
    menu();
    expect(screen.queryByRole('button', { name: 'Plus' })).toBeNull();
    for (const name of ['Créer un emplacement', 'Ajouter une unité', 'Désactiver le lieu', 'Désactiver', 'Activer']) {
        expect(screen.queryByRole('button', { name })).toBeNull();
    }
});

it('aucun emplacement, ou une erreur du serveur : l’écran le dit sans confondre les deux', async () => {
    fixture.physicalArchives.locations.mockResolvedValue([]);
    const first = render(<PhysicalArchivesPage />);
    expect(await screen.findByText('Aucun emplacement')).toBeTruthy();
    first.unmount();
    fixture.epoch += 1;
    fixture.physicalArchives.locations.mockRejectedValue(new Error('Magasin indisponible'));
    render(<PhysicalArchivesPage />);
    expect(await screen.findByText('Magasin indisponible')).toBeTruthy();
    expect(screen.queryByText('Aucun emplacement')).toBeNull();
});

it('choisir un emplacement liste ses unités, choisir une unité liste ses archives avec le nom du document', async () => {
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    expect(await screen.findByText('BOITE-001')).toBeTruthy();
    expect(fixture.physicalArchives.storageUnitsByLocation).toHaveBeenCalledWith('l1', expect.anything());
    expect(screen.getByText('BOITE-002')).toBeTruthy();
    expect(screen.queryByText('ARCH-1950-001')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'BOITE-001' }));
    expect(await screen.findByText('ARCH-1950-001')).toBeTruthy();
    expect(screen.getByText('Registre des naissances')).toBeTruthy();
    expect(screen.queryByText('doc-1')).toBeNull();
    expect(fixture.physicalArchives.archivesByStorageUnit).toHaveBeenCalledWith('u1', expect.anything());
});

it('changer d’emplacement referme la liste des archives de l’unité précédente', async () => {
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    fireEvent.click(await screen.findByRole('button', { name: 'BOITE-001' }));
    await screen.findByText('ARCH-1950-001');
    fireEvent.click(screen.getByRole('button', { name: 'Rayonnage B' }));
    await waitFor(() => expect(screen.queryByText('ARCH-1950-001')).toBeNull());
});

it('une unité sans archive, et un emplacement sans unité, le disent', async () => {
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([]);
    const first = render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    expect(await screen.findByText('Aucune unité de stockage')).toBeTruthy();
    first.unmount();
    fixture.epoch += 1;
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit('u1', 'BOITE-001')]);
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([]);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    fireEvent.click(await screen.findByRole('button', { name: 'BOITE-001' }));
    expect(await screen.findByText('Aucune archive physique')).toBeTruthy();
});

it('désactiver un lieu actif envoie la commande avec une clé, puis relit la liste ; activer un inactif envoie l’autre', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE']);
    render(<PhysicalArchivesPage />);
    await choose('Magasin central');
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Désactiver le lieu' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/locations/l1/deactivate', {}, expect.stringMatching(/^[0-9a-f-]{36}$/), 'POST'));
    await waitFor(() => expect(fixture.physicalArchives.locations).toHaveBeenCalledTimes(2));
    await choose(/^Annexe/);
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Activer le lieu' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/locations/l3/activate', {}, expect.any(String), 'POST'));
});

it('un refus du serveur à la désactivation est dit à l’écran et ne laisse pas le bouton bloqué', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE']);
    fixture.physicalArchives.command.mockRejectedValue(new Error('Cet emplacement contient des unités actives'));
    render(<PhysicalArchivesPage />);
    await choose('Magasin central');
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Désactiver le lieu' }));
    expect(await screen.findByText('Cet emplacement contient des unités actives')).toBeTruthy();
    menu();
    expect((screen.getByRole('button', { name: 'Désactiver le lieu' }) as HTMLButtonElement).disabled).toBe(false);
    expect(fixture.physicalArchives.locations).toHaveBeenCalledTimes(1);
});

it('un refus à la désactivation d’une unité est dit de la même façon', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE']);
    fixture.physicalArchives.command.mockRejectedValue(new Error('Cette unité contient des archives'));
    render(<PhysicalArchivesPage />);
    await choose('Magasin central');
    fireEvent.click(within(await card('BOITE-001')).getByRole('button', { name: 'Désactiver' }));
    expect(await screen.findByText('Cette unité contient des archives')).toBeTruthy();
    expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/storage-units/u1/deactivate', {}, expect.any(String), 'POST');
});

it('créer un emplacement envoie les champs nettoyés, le parent choisi et une clé, puis recharge la liste', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE']);
    render(<PhysicalArchivesPage />);
    const dialog = await createLocation();
    fireEvent.change(within(dialog).getByLabelText(/^Libellé/), { target: { value: '  Salle des plans  ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Type/), { target: { value: ' SALLE ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Emplacement parent/), { target: { value: 'l1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/locations', expect.objectContaining({ parentId: 'l1', typeLocalisation: 'SALLE', libelle: 'Salle des plans', code: null, adresse: null }), expect.any(String), 'POST'));
    await waitFor(() => expect(fixture.physicalArchives.locations).toHaveBeenCalledTimes(2));
});

it('un lien profond vers une archive ouvre son unité', async () => {
    fixture.physicalArchives.locations.mockResolvedValue([location('l1', 'Magasin central')]);
    render(<PhysicalArchivesPage initialArchiveId="a1" />);
    await waitFor(() => expect(fixture.physicalArchives.archive).toHaveBeenCalledWith('a1'));
    await waitFor(() => expect(fixture.physicalArchives.archivesByStorageUnit).toHaveBeenCalledWith('u1', expect.anything()));
});

it('la liste des restaurations ouvre l’archive concernée, et dit quand il n’y en a aucune', async () => {
    fixture.physicalArchives.restorations.mockResolvedValue([{ id: 'x1', archiveCote: 'ARCH-1950-001', archivePhysiqueId: 'a 1', intitule: 'Désacidification', statut: 'EN_COURS', dateDiagnostic: '2026-09-01T00:00:00Z' }]);
    const first = render(<RestorationListPage />);
    expect(await screen.findByText('Désacidification')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(fixture.navigate).toHaveBeenCalledWith('/app/archives-physiques?archive=a%201');
    first.unmount();
    fixture.epoch += 1;
    fixture.physicalArchives.restorations.mockResolvedValue([]);
    render(<RestorationListPage />);
    expect(await screen.findByText('Aucune intervention')).toBeTruthy();
});

it('ouvrir une archive trouvée place l’arbre sur son lieu et ouvre sa fiche, avec « Où la trouver »', async () => {
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    const dialog = await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
    await waitFor(() => expect(fixture.physicalArchives.storageUnitsByLocation).toHaveBeenCalledWith('l1', expect.anything()));
    expect(fixture.physicalArchives.archivesByStorageUnit).toHaveBeenCalledWith('u1', expect.anything());
    expect(await within(dialog).findByTestId('where')).toBeTruthy();
    expect(fixture.physicalArchives.placement).toHaveBeenCalledWith('a1', expect.anything());
});

it('décrire une archive envoie la version lue et les champs nettoyés, puis recharge ; sans habilitation, rien n’est proposé', async () => {
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive('a1', 'ARCH-1950-001', { quantite: '12.000', uniteQuantite: 'boîtes' })]);
    const first = render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
    expect(screen.queryByRole('button', { name: 'Décrire' })).toBeNull();
    first.unmount();
    fixture.epoch += 1;
    fixture.allowed = new Set(['PHYSICALARCHIVES_MANAGE']);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Décrire' }));
    const form = await screen.findByRole('dialog', { name: 'Décrire l’archive' });
    expect((within(form).getByLabelText(/^Quantité/) as HTMLInputElement).value).toBe('12');
    fireEvent.change(within(form).getByLabelText(/^Intitulé/), { target: { value: '  Registre des naissances 1950  ' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/archives/a1/describe', expect.objectContaining({
        versionLock: 3, intitule: 'Registre des naissances 1950', support: 'PAPIER', quantite: 12, uniteQuantite: 'boîtes', dateExtremeDebut: null }), expect.any(String), 'POST'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Décrire l’archive' })).toBeNull());
    await waitFor(() => expect(fixture.physicalArchives.archivesByStorageUnit.mock.calls.length).toBeGreaterThan(1));
});

it('un refus de la correction (archive modifiée entre-temps) est dit et laisse le formulaire ouvert', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_MANAGE']);
    fixture.physicalArchives.command.mockRejectedValue(new Error('Cette archive a été modifiée par quelqu’un d’autre'));
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Décrire' }));
    const form = await screen.findByRole('dialog', { name: 'Décrire l’archive' });
    fireEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(form).findByText('Cette archive a été modifiée par quelqu’un d’autre')).toBeTruthy();
    expect((within(form).getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement).disabled).toBe(false);
});

// Les droits suivent le propriétaire : une institution gère ses lieux, ses unités et ses archives sans toucher à ceux des autres ni au dépôt national.
const owned = (id: string, libelle: string, institutionId: string | null, over: Record<string, unknown> = {}) => ({ ...location(id, libelle), institutionId, ...over });

const placePanel = (name: string) => screen.getByRole('region', { name: 'Lieu ' + name });

it('le propriétaire de chaque lieu est dit, et chaque lieu ne se gère que par ceux qui couvrent son propriétaire', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_READ', 'PHYSICALARCHIVES_LOCATION_MANAGE@inst-a']);
    fixture.physicalArchives.locations.mockResolvedValue([owned('l1', 'Salle de A', 'inst-a'), owned('l2', 'Dépôt central', null), owned('l3', 'Salle de B', 'inst-b')]);
    render(<PhysicalArchivesPage />);
    for (const [name, owner, managed] of [['Salle de A', 'Institution inst-a', true], ['Dépôt central', 'Dépôt national', false], ['Salle de B', 'Institution inst-b', false]] as const) {
        await choose(name);
        const panel = placePanel(name);
        expect(within(panel).getByText(owner)).toBeTruthy();
        fireEvent.click(within(panel).getByRole('button', { name: 'Autres actions' }));
        expect(!!within(panel).queryByRole('button', { name: 'Désactiver le lieu' })).toBe(managed);
        expect(!!within(panel).queryByRole('button', { name: 'Ajouter une unité' })).toBe(managed);
    }
    // créer un emplacement est proposé à qui gère des lieux quelque part
    expect(screen.getByRole('button', { name: 'Plus' })).toBeTruthy();
});

it('un rôle national gère tous les lieux, le dépôt national compris', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE', 'PHYSICALARCHIVES_LOCATION_MANAGE@*']);
    fixture.physicalArchives.locations.mockResolvedValue([owned('l1', 'Salle de A', 'inst-a'), owned('l2', 'Dépôt central', null)]);
    render(<PhysicalArchivesPage />);
    for (const name of ['Salle de A', 'Dépôt central']) {
        await choose(name);
        menu();
        expect(screen.getByRole('button', { name: 'Désactiver le lieu' })).toBeTruthy();
    }
});

it('sans droit de gestion nulle part, rien ne se crée ni ne se désactive', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_READ']);
    fixture.physicalArchives.locations.mockResolvedValue([owned('l1', 'Salle de A', 'inst-a')]);
    render(<PhysicalArchivesPage />);
    await choose('Salle de A');
    menu();
    for (const name of ['Plus', 'Désactiver le lieu', 'Ajouter une unité']) expect(screen.queryByRole('button', { name })).toBeNull();
});

it('créer un emplacement envoie le propriétaire choisi ; un sous-emplacement prend celui de son parent', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE', 'PHYSICALARCHIVES_LOCATION_MANAGE@*']);
    fixture.physicalArchives.locations.mockResolvedValue([owned('l1', 'Salle de A', 'inst-a')]);
    render(<PhysicalArchivesPage />);
    const dialog = await createLocation();
    fireEvent.change(within(dialog).getByLabelText(/^Libellé/), { target: { value: 'Rayonnage A1' } });
    fireEvent.change(within(dialog).getByLabelText(/^Type/), { target: { value: 'RAYONNAGE' } });
    fireEvent.change(within(dialog).getByLabelText('Institution propriétaire'), { target: { value: 'inst-a' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/locations', expect.objectContaining({ institutionId: 'inst-a', parentId: null, libelle: 'Rayonnage A1' }), expect.any(String), 'POST'));
    // avec un parent, le propriétaire n'est plus demandé : le serveur reprend celui du parent
    fixture.physicalArchives.command.mockClear();
    const second = await createLocation();
    fireEvent.change(within(second).getByLabelText(/^Libellé/), { target: { value: 'Travée 1' } });
    fireEvent.change(within(second).getByLabelText(/^Type/), { target: { value: 'TRAVEE' } });
    fireEvent.change(within(second).getByLabelText(/^Emplacement parent/), { target: { value: 'l1' } });
    expect(within(second).queryByLabelText('Institution propriétaire')).toBeNull();
    expect(within(second).getByText(/même institution que son emplacement parent/)).toBeTruthy();
    fireEvent.click(within(second).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/locations', expect.objectContaining({ institutionId: null, parentId: 'l1' }), expect.any(String), 'POST'));
});

it('la fiche d’une archive ne propose de la décrire qu’à qui gère son propriétaire', async () => {
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive('a1', 'ARCH-1950-001', { institutionId: 'inst-b' })]);
    fixture.allowed = new Set(['PHYSICALARCHIVES_MANAGE@inst-a']);
    const first = render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
    expect(screen.queryByRole('button', { name: 'Décrire' })).toBeNull();
    first.unmount();
    fixture.epoch += 1;
    fixture.allowed = new Set(['PHYSICALARCHIVES_MANAGE@inst-b']);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    expect(await screen.findByRole('button', { name: 'Décrire' })).toBeTruthy();
});

it('la file des demandes de sortie est sur la page, et la fiche d’une archive propose la demande selon le propriétaire', async () => {
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive('a1', 'ARCH-1950-001', { institutionId: 'inst-b' })]);
    fixture.allowed = new Set(['PHYSICALARCHIVES_EXIT_REQUEST@inst-a']);
    const first = render(<PhysicalArchivesPage />);
    openTab(/^Sorties/);
    expect(await screen.findByTestId('exit-queue')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
    expect(screen.getByTestId('archive-exits').textContent).toBe('Lecture seule');
    expect(screen.queryByRole('button', { name: 'Demander la sortie' })).toBeNull();
    first.unmount();
    fixture.epoch += 1;
    fixture.allowed = new Set(['PHYSICALARCHIVES_EXIT_REQUEST@inst-b']);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    await waitFor(() => expect(screen.getByTestId('archive-exits').textContent).toBe('Droit de demander'));
    // le bouton est sur la rubrique repliée : un clic l'ouvre avec la demande
    fireEvent.click(await screen.findByRole('button', { name: 'Demander la sortie' }));
    await waitFor(() => expect(screen.getByTestId('archive-exits').textContent).toBe('Droit de demander · demande ouverte'));
    expect(screen.getByTestId('archive-exits').closest('details')!.open).toBe(true);
    expect(fixture.physicalArchives.exitRequestsByArchive).toHaveBeenCalledWith('a1', expect.anything());
});

it('une sortie née d’une demande ne se réintègre pas par le mouvement : elle se rend par la demande', async () => {
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive('a1', 'ARCH-1950-001', { institutionId: 'inst-b' })]);
    fixture.allowed = new Set(['PHYSICALARCHIVES_MANAGE@inst-b']);
    fixture.physicalArchives.movementsByArchive.mockResolvedValue([
        { id: 'm1', typeMouvement: 'CONSULTATION', motif: 'Sortie demandée', statut: 'EN_COURS', dateSortie: '2026-10-03T09:00:00Z' },
        { id: 'm2', typeMouvement: 'TRANSFERT', motif: 'Ancienne sortie directe', statut: 'EN_COURS', dateSortie: '2026-09-03T09:00:00Z' }]);
    fixture.physicalArchives.exitRequestsByArchive.mockResolvedValue([{ id: 'r1', statut: 'REMISE', mouvementId: 'm1' }]);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    await screen.findByText('Ancienne sortie directe');
    await screen.findByText('Se rend par la demande de sortie');
    expect(screen.getAllByRole('button', { name: 'Réintégrer' })).toHaveLength(1);
});

// Les étiquettes (QR + Code 128) s'impriment pour les unités d'un lieu, les archives d'une unité et une archive seule ; rien ne s'imprime sans identifiant valide.
const UNIT_ID = '8b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const ARCHIVE_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

it('imprime les étiquettes des unités du lieu et des archives de l’unité, avec le chemin du lieu', async () => {
    fixture.print.mockReset();
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit(UNIT_ID, 'BOITE-001', { localisationId: 'l2' })]);
    fixture.physicalArchives.storageUnits.mockResolvedValue([unit(UNIT_ID, 'BOITE-001', { localisationId: 'l2' })]);
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive(ARCHIVE_ID, 'ARCH-1950-001', { uniteStockageId: UNIT_ID, intitule: 'Registre des naissances 1950' })]);
    render(<PhysicalArchivesPage />);
    await choose('Rayonnage B');
    await screen.findByText('BOITE-001');
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Étiquettes des unités' }));
    expect(fixture.print).toHaveBeenCalledTimes(1);
    const unitsDoc = fixture.print.mock.calls[0]![0] as string;
    expect(unitsDoc).toContain('SNAE:U:' + UNIT_ID.toUpperCase());
    expect(unitsDoc).toContain('Magasin central › Rayonnage B');
    fireEvent.click(screen.getByRole('button', { name: 'BOITE-001' }));
    await screen.findByText('ARCH-1950-001');
    fireEvent.click(screen.getByRole('button', { name: 'Étiquettes des archives' }));
    expect(fixture.print).toHaveBeenCalledTimes(2);
    const archivesDoc = fixture.print.mock.calls[1]![0] as string;
    expect(archivesDoc).toContain('SNAE:A:' + ARCHIVE_ID.toUpperCase());
    expect(archivesDoc).toContain('Registre des naissances 1950');
    expect(archivesDoc).toContain('Magasin central › Rayonnage B · BOITE-001');
});

it('l’étiquette d’une archive se prépare depuis sa fiche, quand son emplacement est connu', async () => {
    fixture.print.mockReset();
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive(ARCHIVE_ID, 'ARCH-1950-001')]);
    fixture.physicalArchives.placement.mockResolvedValue({ archiveId: ARCHIVE_ID, cote: 'ARCH-1950-001', ecarts: [],
        habituel: { unitId: 'u1', cote: 'BOITE-001', typeUnite: 'BOITE', localisation: ['Magasin central'], actif: true } });
    fixture.physicalArchives.archive.mockResolvedValue(archive(ARCHIVE_ID, 'ARCH-1950-001'));
    render(<PhysicalArchivesPage initialArchiveId={ARCHIVE_ID} />);
    const dialog = await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
    await waitFor(() => expect((within(dialog).getByRole('button', { name: 'Imprimer l’étiquette' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Imprimer l’étiquette' }));
    expect(fixture.print).toHaveBeenCalledTimes(1);
    expect(fixture.print.mock.calls[0]![0]).toContain('Magasin central · BOITE-001');
});

it('un identifiant invalide ne produit aucune impression et le dit', async () => {
    fixture.print.mockReset();
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit('pas-un-uuid', 'BOITE-001')]);
    render(<PhysicalArchivesPage />);
    await choose('Magasin central');
    await screen.findByText('BOITE-001');
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Étiquettes des unités' }));
    expect(fixture.print).not.toHaveBeenCalled();
    expect((await screen.findByRole('alert')).textContent).toMatch(/UUID/);
});

it('le récolement par lecture n’est proposé qu’à qui peut constater la présence dans l’unité, et s’ouvre sur ses archives', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_VERIFY@inst-a']);
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit('u1', 'BOITE-001', { institutionId: 'inst-b' })]);
    const first = render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    fireEvent.click(await screen.findByRole('button', { name: 'BOITE-001' }));
    await screen.findByText('ARCH-1950-001');
    expect(screen.queryByRole('button', { name: 'Récolement par lecture' })).toBeNull();
    first.unmount();
    fixture.epoch += 1;
    fixture.allowed = new Set(['PHYSICALARCHIVES_VERIFY@inst-b']);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    fireEvent.click(await screen.findByRole('button', { name: 'BOITE-001' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Récolement par lecture' }));
    expect(await screen.findByText('Récolement de BOITE-001 : 2 archives')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le récolement' }));
    expect(screen.queryByRole('dialog', { name: 'Récolement' })).toBeNull();
});

// Capacité et conditions d'une unité : ce qui est rangé se compare à la capacité, le dernier relevé se montre, et les réglages comme les relevés suivent les droits du propriétaire.
it('montre la capacité comparée à ce qui est rangé et le dernier relevé de chaque unité', async () => {
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit('u1', 'BOITE-001', { capacite: '10.000', uniteCapacite: 'boîtes',
        occupation: { utilise: 9, unite: 'boîtes', taux: 0.9, nonCompte: 0 }, releves: [{ mesure: 'TEMPERATURE', valeur: '24.50', releveLe: '2026-10-22T08:00:00Z', etat: 'TROP_HAUT' }] })]);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    const row = await card('BOITE-001');
    expect(within(row).getByText(/9 \/ 10 boîtes \(90 %\)/)).toBeTruthy();
    expect(within(row).getByText('Presque pleine')).toBeTruthy();
    expect(within(row).getByText(/Température : 24,5 °C/)).toBeTruthy();
    expect(within(row).getByText('Trop haut')).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Relevés' })).toBeTruthy();
    expect(within(row).queryByRole('button', { name: 'Réglages' })).toBeNull();
});

it('les réglages d’une unité ne sont proposés qu’à qui gère son propriétaire, et ouvrent le formulaire de capacité et de seuils', async () => {
    fixture.allowed = new Set(['PHYSICALARCHIVES_LOCATION_MANAGE@inst-a']);
    fixture.physicalArchives.storageUnitsByLocation.mockResolvedValue([unit('u1', 'BOITE-A', { institutionId: 'inst-a' }), unit('u2', 'BOITE-B', { institutionId: 'inst-b' })]);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Magasin central' }));
    const mine = await card('BOITE-A');
    const theirs = await card('BOITE-B');
    expect(within(theirs).queryByRole('button', { name: 'Réglages' })).toBeNull();
    fireEvent.click(within(mine).getByRole('button', { name: 'Réglages' }));
    expect(await screen.findByRole('dialog', { name: 'Capacité et conditions de conservation' })).toBeTruthy();
});

const openUnlinked = async (rights: string[]) => {
    fixture.physicalArchives.archivesByStorageUnit.mockResolvedValue([archive('a1', 'ARCH-1950-001', { institutionId: 'inst-a', description: 'Registre relié' })]);
    fixture.physicalArchives.placement.mockResolvedValue({
        archiveId: 'a1', cote: 'ARCH-1950-001', ecarts: [], habituel: { cote: 'B-3', localisation: ['Magasin central'] } });
    fixture.allowed = new Set(rights);
    render(<PhysicalArchivesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive trouvée' }));
    return await screen.findByRole('dialog', { name: /Archive ARCH-1950-001/ });
};

it('« Numériser cet original » n’est proposé qu’à qui gère l’archive, crée des documents et dépose des fichiers ; il ouvre la fenêtre en mode papier', async () => {
    const dialog = await openUnlinked(['PHYSICALARCHIVES_MANAGE@inst-a', 'DOCUMENT_CREATE@inst-a', 'FILE_INGEST@inst-a']);
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Numériser cet original' }));
    const scan = await screen.findByRole('dialog', { name: 'Numériser un document papier' });
    expect(within(scan).getByText('ARCH-1950-001')).toBeTruthy();
    expect(within(scan).getByText('Magasin central · B-3')).toBeTruthy();                   // le lieu, écrit pour une personne
});

it('sans le droit de créer un document ou de déposer un fichier, « Numériser cet original » n’est pas proposé', async () => {
    const dialog = await openUnlinked(['PHYSICALARCHIVES_MANAGE@inst-a', 'DOCUMENT_CREATE@inst-a']);
    await within(dialog).findByRole('button', { name: 'Rattacher un document' });
    expect(within(dialog).queryByRole('button', { name: 'Numériser cet original' })).toBeNull();
});

it('rattacher un document se fait en le choisissant par son nom, parmi ceux de l’origine de l’archive, sans saisir d’identifiant', async () => {
    const dialog = await openUnlinked(['PHYSICALARCHIVES_MANAGE@inst-a']);
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Rattacher un document' }));
    const attach = await screen.findByRole('dialog', { name: 'Rattacher un document' });
    expect(within(attach).queryByLabelText('Identifiant du document')).toBeNull();
    const submit = within(attach).getByRole('button', { name: 'Rattacher' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);                                                     // rien n'est choisi
    const picker = within(attach).getByRole('button', { name: 'Choisir le document' });
    expect(picker.getAttribute('data-institution')).toBe('inst-a');
    fireEvent.click(picker);
    fireEvent.click(submit);
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalledWith(
        '/archives/a1/document/99999999-9999-4999-8999-999999999999', {}, expect.any(String), 'POST'));
});
