import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { beforeEach, expect, it, vi } from 'vitest';

// La page des fichiers reçus : ce que les scanners ont déposé (à trier, archivé, écarté, refusé, déjà reçu), les gestes (archiver, télécharger, écarter)
// et les sources de dépôt (déclarer, mettre en pause, reprendre, essayer). Un fichier reçu ne devient document que par « Archiver ».
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { id: 'u1' } } as unknown, allowed: new Set<string>(),
    scope: { institutionId: null as string | null, departmentId: null as string | null },
    depotAuto: {
        sources: vi.fn(), received: vi.fn(), content: vi.fn(), discard: vi.fn(), archive: vi.fn(), createSource: vi.fn(), updateSource: vi.fn(),
        pause: vi.fn(), resume: vi.fn(), check: vi.fn(), readNow: vi.fn(),
    },
    records: { documentTypes: vi.fn() },
    classification: { nodes: vi.fn() },
    archived: [] as unknown[],
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn() }));
vi.mock('../../src/core/download', () => ({ saveBlob: vi.fn() }));
// la fenêtre « Ajouter un document » a ses propres tests : ici on vérifie ce qu'on lui confie et ce qu'elle fait du fichier reçu
vi.mock('../../src/ui/AddDocumentDialog', () => ({
    AddDocumentDialog: (props: { received: { item: { nomFichier: string }; file: File; onArchived: (id: string) => Promise<unknown> }; onClose: () => void }) =>
        <div role="dialog" aria-label="Ajouter un document">
            <p>{props.received.item.nomFichier} / {props.received.file.name} / {props.received.file.size}</p>
            <button type="button" onClick={() => void props.received.onArchived('doc-1').then(done => fixture.archived.push(done))}>Rattacher</button>
            <button type="button" onClick={props.onClose}>Fermer la fenêtre</button>
        </div>,
}));
import { navigate } from '../../src/ui/navigation';
import { saveBlob } from '../../src/core/download';
import { DepotAutoPage } from '../../src/ui/DepotAuto';

const INSTITUTION = '11111111-1111-4111-8111-111111111111';
const SOURCE = '22222222-2222-4222-8222-222222222222';
const source = (over: Record<string, unknown> = {}) => ({
    id: SOURCE, code: 'SCAN-RH', nom: 'Scanner des ressources humaines', dossierNom: 'scan-rh', institutionId: INSTITUTION, departementId: null,
    typeDocumentId: 't1', noeudClassementId: null, etat: 'ACTIVE', pauseMotif: null, maxFichiersHeure: 120, derniereLectureLe: '2026-12-17T09:00:00Z',
    dernierRecuLe: '2026-12-17T08:59:00Z', derniereErreur: null, aTrier: 2, version: 4, ...over,
});
const received = (over: Record<string, unknown> = {}) => ({
    id: 'r1', sourceId: SOURCE, sourceCode: 'SCAN-RH', sourceNom: 'Scanner des ressources humaines', institutionId: INSTITUTION, departementId: null,
    nomFichier: 'courrier 001.pdf', taille: 183204, typeMedia: 'application/pdf', etat: 'PRET', motifCode: null, doublonDeId: null,
    recuLe: '2026-12-17T08:59:00Z', traiteParId: null, traiteLe: null, documentId: null, ecarteMotif: null, typeDocumentId: 't1',
    noeudClassementId: null, version: 1, ...over,
});

beforeEach(() => {
    fixture.epoch += 1; fixture.allowed = new Set(['DEPOT_AUTO_SORT', 'DEPOT_AUTO_MANAGE']);
    fixture.scope = { institutionId: INSTITUTION, departmentId: null }; fixture.archived = [];
    vi.mocked(navigate).mockReset(); vi.mocked(saveBlob).mockReset();
    const d = fixture.depotAuto;
    d.sources.mockReset().mockResolvedValue([source(), source({ id: 's2', code: 'SCAN-DG', nom: 'Scanner de la direction', etat: 'PAUSE', pauseMotif: 'Maintenance', aTrier: 0 })]);
    d.received.mockReset().mockResolvedValue({
        items: [received(), received({ id: 'r2', nomFichier: 'note.pdf', etat: 'PRET' })], total: 2, aTrier: 2,
    });
    d.content.mockReset().mockResolvedValue(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    d.discard.mockReset().mockResolvedValue(received({ etat: 'ECARTE' }));
    d.archive.mockReset().mockResolvedValue(received({ etat: 'ARCHIVE', documentId: 'doc-1' }));
    d.createSource.mockReset().mockResolvedValue(source());
    d.updateSource.mockReset().mockResolvedValue(source());
    d.pause.mockReset().mockResolvedValue(source({ etat: 'PAUSE' }));
    d.resume.mockReset().mockResolvedValue(source());
    d.check.mockReset().mockResolvedValue({ cheminDossier: 'C:\\depot\\scan-rh', dossierPret: true, fichiersEnAttente: 3, fichiersTraites: 10, fichiersRefuses: 1 });
    d.readNow.mockReset().mockResolvedValue({ sources: 1, received: 2, duplicates: 1, refused: 0, postponed: 0, paused: 0 });
    fixture.records.documentTypes.mockReset().mockResolvedValue([{ id: 't1', code: 'COURRIER', label: 'Courrier' }, { id: 't2', code: 'NOTE', label: 'Note de service' }]);
    fixture.classification.nodes.mockReset().mockResolvedValue([{ id: 'n1', parentId: null, institutionId: INSTITUTION, code: 'COUR', libelle: 'Correspondance' }]);
});

it('sans institution dans le périmètre, la page le dit et ne lit rien', async () => {
    fixture.scope = { institutionId: null, departmentId: null };
    render(<DepotAutoPage />);
    expect(await screen.findByText(/Choisissez une institution dans le périmètre de travail/)).toBeTruthy();
    expect(fixture.depotAuto.received).not.toHaveBeenCalled(); expect(fixture.depotAuto.sources).not.toHaveBeenCalled();
});

it('sans habilitation, la page le dit et ne lit rien', async () => {
    fixture.allowed = new Set();
    render(<DepotAutoPage />);
    expect(await screen.findByText(/exige l’habilitation de trier les fichiers reçus/)).toBeTruthy();
    expect(fixture.depotAuto.received).not.toHaveBeenCalled();
});

it('la liste montre ce qui est à trier, avec le nombre, et rien d’autre que des noms', async () => {
    const { container } = render(<DepotAutoPage />);
    expect(await screen.findByText('courrier 001.pdf')).toBeTruthy();
    expect(fixture.depotAuto.received).toHaveBeenCalledWith(INSTITUTION, { etat: 'PRET', sourceId: undefined }, 0, 25, expect.anything());
    const row = screen.getByText('courrier 001.pdf').closest('tr') as HTMLElement;
    expect(within(row).getByText('À trier')).toBeTruthy();
    expect(within(row).getByText('Scanner des ressources humaines')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'À trier (2)' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(' | '))).toEqual([]);
});

it('les autres états disent pourquoi : refusé, écarté, déjà reçu, archivé avec son document', async () => {
    const d = fixture.depotAuto;
    render(<DepotAutoPage />);
    await screen.findByText('courrier 001.pdf');
    d.received.mockResolvedValue({ items: [received({ id: 'r3', etat: 'REFUSE', motifCode: 'ANTIVIRUS_INFECTED' })], total: 1, aTrier: 2 });
    fireEvent.click(screen.getByRole('tab', { name: 'Refusé' }));
    expect(await screen.findByText(/L’analyse antivirus y a trouvé un programme malveillant/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Archiver/ })).toBeNull();
    d.received.mockResolvedValue({ items: [received({ id: 'r4', etat: 'ECARTE', ecarteMotif: 'Mauvais dossier' })], total: 1, aTrier: 2 });
    fireEvent.click(screen.getByRole('tab', { name: 'Écarté' }));
    expect(await screen.findByText('Mauvais dossier')).toBeTruthy();
    d.received.mockResolvedValue({ items: [received({ id: 'r5', etat: 'ARCHIVE', documentId: 'doc-9' })], total: 1, aTrier: 2 });
    fireEvent.click(screen.getByRole('tab', { name: 'Archivé' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le document' }));
    expect(navigate).toHaveBeenCalledWith('/app/documents/doc-9');
    d.received.mockResolvedValue({ items: [received({ id: 'r6', etat: 'DOUBLON' })], total: 1, aTrier: 2 });
    fireEvent.click(screen.getByRole('tab', { name: 'Déjà reçu' }));
    expect(await screen.findByText(/avait déjà été reçu/)).toBeTruthy();
});

it('« Archiver » télécharge le fichier reçu, le confie à la fenêtre d’ajout, puis le rattache au document créé', async () => {
    const d = fixture.depotAuto;
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archiver courrier 001.pdf' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter un document' });
    expect(d.content).toHaveBeenCalledWith('r1');
    expect(within(dialog).getByText('courrier 001.pdf / courrier 001.pdf / 8')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rattacher' }));
    await waitFor(() => expect(d.archive).toHaveBeenCalledWith('r1', 1, 'doc-1', expect.any(String)));
    await waitFor(() => expect(fixture.archived).toHaveLength(1));
    // la liste est relue : le fichier archivé n'est plus à trier
    await waitFor(() => expect(d.received.mock.calls.length).toBeGreaterThan(1));
});

it('« Télécharger » enregistre le fichier tel qu’il a été déposé', async () => {
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Télécharger note.pdf' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'note.pdf'));
    expect(fixture.depotAuto.content).toHaveBeenCalledWith('r2');
});

it('« Écarter » exige un motif, puis écarte le fichier sans le détruire', async () => {
    const d = fixture.depotAuto;
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Écarter courrier 001.pdf' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/n’est pas détruit/)).toBeTruthy();
    const submit = within(dialog).getByRole('button', { name: 'Écarter le fichier' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Pourquoi l’écarter/), { target: { value: ' Mauvais dossier ' } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(d.discard).toHaveBeenCalledWith('r1', 1, 'Mauvais dossier', expect.any(String)));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('une erreur du serveur au téléchargement se dit, sans ouvrir la fenêtre d’ajout', async () => {
    fixture.depotAuto.content.mockRejectedValue(new Error('Fichier introuvable'));
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archiver courrier 001.pdf' }));
    expect(await screen.findByText(/Fichier introuvable/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('les sources : état, motif de pause, pause et reprise', async () => {
    const d = fixture.depotAuto;
    const { container } = render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Sources de dépôt' }));
    const active = (await screen.findByText('Scanner des ressources humaines')).closest('tr') as HTMLElement;
    expect(within(active).getByText('Active')).toBeTruthy();
    expect(within(active).getByText(/2 à trier · au plus 120 par heure/)).toBeTruthy();
    expect(within(active).getByText('Courrier')).toBeTruthy();
    const paused = screen.getByText('Scanner de la direction').closest('tr') as HTMLElement;
    expect(within(paused).getByText('En pause')).toBeTruthy(); expect(within(paused).getByText('Maintenance')).toBeTruthy();
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map(v => v.id)).toEqual([]);
    fireEvent.click(within(paused).getByRole('button', { name: 'Reprendre la source Scanner de la direction' }));
    await waitFor(() => expect(d.resume).toHaveBeenCalledWith('s2', 4, expect.any(String)));
    fireEvent.click(within(active).getByRole('button', { name: 'Mettre en pause la source Scanner des ressources humaines' }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Mettre en pause' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Pourquoi/), { target: { value: 'Scanner en maintenance' } });
    fireEvent.click(submit);
    await waitFor(() => expect(d.pause).toHaveBeenCalledWith(SOURCE, 4, 'Scanner en maintenance', expect.any(String)));
});

it('« Essayer » montre où déposer et ce qui attend, puis lit le dossier tout de suite', async () => {
    const d = fixture.depotAuto;
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Sources de dépôt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Essayer la source Scanner des ressources humaines' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('C:\\depot\\scan-rh')).toBeTruthy();
    expect(within(dialog).getByText('3')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lire maintenant' }));
    expect(await within(dialog).findByText('2 fichiers reçus, 1 déjà reçu.')).toBeTruthy();
    expect(d.readNow).toHaveBeenCalledWith(SOURCE, expect.any(String));
    // la lecture est suivie d'un nouvel état du dossier
    await waitFor(() => expect(d.check.mock.calls.length).toBeGreaterThan(1));
});

it('déclarer une source : le dossier suit le code, le plafond est contrôlé, et la source se crée avec ce qui est saisi', async () => {
    const d = fixture.depotAuto;
    render(<DepotAutoPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Sources de dépôt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Déclarer une source' }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Déclarer la source' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Code/), { target: { value: 'scan-daf' } });
    fireEvent.change(within(dialog).getByLabelText(/Nom/), { target: { value: 'Scanner de la DAF' } });
    expect((within(dialog).getByLabelText(/^Dossier/) as HTMLInputElement).value).toBe('scan-daf');
    fireEvent.change(within(dialog).getByLabelText(/Fichiers par heure/), { target: { value: '0' } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Fichiers par heure/), { target: { value: '60' } });
    fireEvent.change(within(dialog).getByLabelText(/Type de document proposé/), { target: { value: 't2' } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(d.createSource).toHaveBeenCalledWith({
        nom: 'Scanner de la DAF', institutionId: INSTITUTION, departementId: null, typeDocumentId: 't2', noeudClassementId: null,
        maxFichiersHeure: 60, code: 'SCAN-DAF', dossierNom: 'scan-daf',
    }, expect.any(String)));
});

it('une personne qui ne fait que trier ne voit pas les sources, et celle qui ne fait que gérer ne voit pas les fichiers', async () => {
    fixture.allowed = new Set(['DEPOT_AUTO_SORT']);
    const first = render(<DepotAutoPage />);
    await screen.findByText('courrier 001.pdf');
    expect(screen.queryByRole('tab', { name: 'Sources de dépôt' })).toBeNull();
    first.unmount();
    fixture.allowed = new Set(['DEPOT_AUTO_MANAGE']); fixture.depotAuto.received.mockClear();
    render(<DepotAutoPage />);
    expect(await screen.findByText('Dossiers surveillés')).toBeTruthy();
    expect(fixture.depotAuto.received).not.toHaveBeenCalled();
});
