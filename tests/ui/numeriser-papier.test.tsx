import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Numériser un document papier : la copie numérique d'un original papier, rangée dans une fiche et reliée à son original.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f', ORIGIN_INST = '88888888-8888-4888-8888-888888888888';
const DOC = '11111111-1111-4111-8111-111111111111', VERSION = '22222222-2222-4222-8222-222222222222';
const TYPE = '33333333-3333-4333-8333-333333333333', FILE = '55555555-5555-4555-8555-555555555555';
const ARCHIVE = '77777777-7777-4777-8777-777777777777';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: {} as unknown, demo: false, denied: new Set<string>(), deniedAnywhere: new Set<string>(), codification: null as unknown,
    classification: { nodes: vi.fn() },
    records: { documentTypes: vi.fn(), command: vi.fn(), versions: vi.fn(), uploadContent: vi.fn(), ingestion: vi.fn(), files: vi.fn(), transport: {} },
    physicalArchives: { findArchives: vi.fn(), command: vi.fn() },
    acquisition: { capabilities: vi.fn(), extract: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/api/acquisition', () => ({
    AcquisitionApi: class { capabilities = fixture.acquisition.capabilities; extract = fixture.acquisition.extract; },
}));
vi.mock('../../src/core/policy', () => ({
    can: (_me: unknown, permission: string) => !fixture.denied.has(permission),
    canAnywhere: (_me: unknown, permission: string) => !fixture.deniedAnywhere.has(permission), platform: () => false,
}));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn(), usePath: () => '/app/documents' }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({
    InstitutionChoice: ({ value, disabled }: { value: string; disabled: boolean }) =>
        <input aria-label="Institution choisie" value={value} disabled={disabled} readOnly />,
}));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: () => null }));
vi.mock('../../src/ui/FinishDialog', () => ({
    FinishDialog: () => <div role="dialog" aria-label="Terminer le document" />,
}));
import { AddDocumentDialog } from '../../src/ui/AddDocumentDialog';

const stored = { id: 'ing-1', status: 'COMPLETED', fileId: FILE, resultCode: null };
const archive = (more: Record<string, unknown> = {}) => ({
    id: ARCHIVE, cote: 'B-12', intitule: 'Registre d’état civil 1954', description: 'Registre relié, 120 feuillets', documentId: null,
    institutionId: ORIGIN_INST, departmentId: null, detruite: false, habituel: { cote: 'B-3', localisation: ['Magasin 1', 'Travée 4'] }, ...more,
});
const original = { id: ARCHIVE, cote: 'B-12', intitule: 'Registre d’état civil 1954', description: 'Registre relié, 120 feuillets',
    institutionId: ORIGIN_INST, departmentId: null, place: 'Magasin 1 › Travée 4 · B-3' };
const dialogOf = async () => await screen.findByRole('dialog');
const field = (dialog: HTMLElement, label: RegExp) => within(dialog).getByLabelText(label) as HTMLInputElement;
const pickFile = (dialog: HTMLElement, name = 'scan_0001.pdf') =>
    fireEvent.change(field(dialog, /^Fichier numérisé/), { target: { files: [new File(['contenu'], name)] } });
const chooseOriginal = async (dialog: HTMLElement) => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir l’original papier' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: /B-12/ }));
};
const complete = async (dialog: HTMLElement) => {
    await within(dialog).findByRole('option', { name: 'Acte administratif' });
    fireEvent.change(field(dialog, /Cote ou référence/), { target: { value: 'REF-1' } });
    fireEvent.change(field(dialog, /^Type de document/), { target: { value: TYPE } });
};
const submit = (dialog: HTMLElement) => fireEvent.submit(dialog.querySelector('form')!);
const renderPaper = (paper: { original?: typeof original | null } = {}) =>
    render(<AddDocumentDialog onClose={vi.fn()} onChanged={vi.fn()} pollMs={1} paper={paper} />);
const sentTo = (path: string) => fixture.records.command.mock.calls.filter(call => call[0] === path);

beforeEach(() => {
    fixture.epoch += 1;
    fixture.denied.clear();
    fixture.deniedAnywhere.clear();
    fixture.demo = false;
    localStorage.clear();
    fixture.records.documentTypes.mockReset().mockResolvedValue([{ id: TYPE, code: 'ACTE', label: 'Acte administratif' }]);
    fixture.classification.nodes.mockReset().mockResolvedValue([]);
    fixture.records.command.mockReset().mockImplementation(async (path: string) => path === '/documents' ? { id: DOC } : {});
    fixture.records.versions.mockReset().mockResolvedValue([{ id: VERSION, documentId: DOC, number: 1, sealed: false }]);
    fixture.records.uploadContent.mockReset().mockResolvedValue(stored);
    fixture.records.ingestion.mockReset().mockResolvedValue(stored);
    fixture.records.files.mockReset().mockResolvedValue([{ id: FILE, versionId: VERSION, scanStatus: 'CLEAN', state: 'QUARANTINED', master: false }]);
    fixture.physicalArchives.findArchives.mockReset().mockResolvedValue({ items: [archive()], page: 0, size: 20, hasMore: false });
    fixture.physicalArchives.command.mockReset().mockResolvedValue({});
    fixture.acquisition.capabilities.mockReset().mockResolvedValue({ extractionEnabled: false, workerEnabled: false });
    fixture.acquisition.extract.mockReset().mockResolvedValue({ id: 'extraction-1' });
});

it('le mode papier se présente comme tel et propose le fichier du scanner', async () => {
    renderPaper();
    const dialog = await dialogOf();
    expect(within(dialog).getByText('Numériser un document papier')).toBeTruthy();
    expect(within(dialog).getByText('Du papier au document numérique, en une fois.')).toBeTruthy();
    expect(field(dialog, /^Fichier numérisé/).accept).toBe('.pdf,.tif,.tiff,.jpg,.jpeg,.png');
    expect(dialog.textContent).toContain('Le PDF ou l’image produit par le scanner. Plusieurs pages : un seul fichier PDF.');
    expect(within(dialog).getByRole('button', { name: 'Ajouter la copie numérique' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Choisir l’original papier' })).toBeTruthy();
});

it('l’ajout ordinaire ne montre rien du papier', async () => {
    render(<AddDocumentDialog onClose={vi.fn()} onChanged={vi.fn()} pollMs={1} />);
    const dialog = await dialogOf();
    expect(within(dialog).getByText('Ajouter un document')).toBeTruthy();
    expect(within(dialog).queryByText(/Original papier/)).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Choisir l’original papier' })).toBeNull();
    expect(field(dialog, /^Fichier/).accept).toBe('');
});

it('on cherche l’original par un mot ; seuls les originaux sans document sont proposés', async () => {
    fixture.physicalArchives.findArchives.mockResolvedValue({
        items: [archive(), archive({ id: 'autre', cote: 'B-13', documentId: DOC }), archive({ id: 'detruit', cote: 'B-14', detruite: true })],
        page: 0, size: 20, hasMore: true,
    });
    renderPaper();
    const dialog = await dialogOf();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir l’original papier' }));
    expect(await within(dialog).findByRole('button', { name: /B-12/ })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /B-13/ })).toBeNull();          // déjà relié à un document
    expect(within(dialog).queryByRole('button', { name: /B-14/ })).toBeNull();          // détruit
    expect(within(dialog).getByText(/précisez votre recherche/)).toBeTruthy();
    expect(within(dialog).getByText('Magasin 1 › Travée 4 · B-3')).toBeTruthy();        // le lieu, pas un identifiant
    fireEvent.change(within(dialog).getByLabelText('Chercher un original papier'), { target: { value: 'registre' } });
    await waitFor(() => expect(fixture.physicalArchives.findArchives).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'registre', linked: 'non', institutionId: INST }), 0, expect.anything()));
});

it('choisir l’original remplit la fiche et verrouille son institution ; le nom du scan ne remplace pas son titre', async () => {
    renderPaper();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    expect(field(dialog, /^Titre/).value).toBe('Registre d’état civil 1954');
    expect(field(dialog, /^Description/).value).toBe('Registre relié, 120 feuillets');
    const institution = within(dialog).getByLabelText('Institution choisie') as HTMLInputElement;
    expect(institution.value).toBe(ORIGIN_INST);
    expect(institution.disabled).toBe(true);
    expect(field(dialog, /^Origine/).value).toBe('NUMERISE');
    pickFile(dialog, 'scan_0001.pdf');
    expect(field(dialog, /^Titre/).value).toBe('Registre d’état civil 1954');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retirer l’original' }));
    expect(within(dialog).getByRole('button', { name: 'Choisir l’original papier' })).toBeTruthy();
});

it('ajouter crée la fiche « Numérisé », relie l’original, envoie le fichier et le valide', async () => {
    renderPaper();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    await complete(dialog);
    pickFile(dialog);
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(sentTo('/documents')[0]![1]).toEqual(expect.objectContaining({
        origin: 'NUMERISE', institutionId: ORIGIN_INST, title: 'Registre d’état civil 1954', reference: 'REF-1' }));
    expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/archives/' + ARCHIVE + '/document/' + DOC, {}, expect.any(String), 'POST');
    expect(fixture.records.uploadContent).toHaveBeenCalled();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(1);
    expect(within(dialog).getByText('Lien avec l’original papier')).toBeTruthy();
    expect(within(dialog).getByText(/L’original papier est relié à ce document/)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Numériser un autre papier' })).toBeTruthy();
});

it('un lien refusé ne bloque rien : le document et son fichier sont bons, et la personne sait quoi faire', async () => {
    fixture.physicalArchives.command.mockRejectedValue(new Error('Cette archive physique est déjà rattachée à un document.'));
    renderPaper();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    await complete(dialog);
    pickFile(dialog);
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(within(dialog).getByText(/l’original papier n’a pas pu lui être relié/)).toBeTruthy();
    expect(within(dialog).getByText(/Reliez-le depuis la fiche de l’archive physique/)).toBeTruthy();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(1);                // la suite a eu lieu
    expect(within(dialog).getByRole('button', { name: 'Ouvrir le document' })).toBeTruthy();
});

it('sans le droit de gérer les archives physiques, on numérise sans choisir d’original', async () => {
    fixture.deniedAnywhere.add('PHYSICALARCHIVES_MANAGE');
    renderPaper();
    const dialog = await dialogOf();
    expect(within(dialog).queryByRole('button', { name: 'Choisir l’original papier' })).toBeNull();
    await complete(dialog);
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Registre' } });
    pickFile(dialog);
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(fixture.physicalArchives.command).not.toHaveBeenCalled();
});

it('en partant de la fiche de l’archive, l’original est imposé : fiche préremplie, lien fait, pas de changement possible', async () => {
    renderPaper({ original });
    const dialog = await dialogOf();
    expect(within(dialog).getByLabelText('Original papier choisi').textContent).toContain('B-12 · Registre d’état civil 1954');
    expect(within(dialog).queryByRole('button', { name: 'Changer' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Retirer l’original' })).toBeNull();
    expect(field(dialog, /^Titre/).value).toBe('Registre d’état civil 1954');
    await complete(dialog);
    pickFile(dialog);
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(fixture.physicalArchives.command).toHaveBeenCalledWith('/archives/' + ARCHIVE + '/document/' + DOC, {}, expect.any(String), 'POST');
});

it('un fichier qui ne ressemble pas à un scan est signalé, sans être refusé', async () => {
    renderPaper();
    const dialog = await dialogOf();
    pickFile(dialog, 'lettre.docx');
    expect(within(dialog).getByRole('note').textContent).toMatch(/ne ressemble pas à un scan/);
    pickFile(dialog, 'lettre.pdf');
    expect(within(dialog).queryByRole('note')).toBeNull();
});

it('la lecture du texte n’est proposée que si le service est actif, puis elle est demandée après la validation', async () => {
    const off = renderPaper();
    let dialog = await dialogOf();
    pickFile(dialog);
    expect(within(dialog).queryByLabelText(/Lire le texte du document/)).toBeNull();
    off.unmount();
    fixture.acquisition.capabilities.mockResolvedValue({ extractionEnabled: true, workerEnabled: true });
    renderPaper();
    dialog = await dialogOf();
    await complete(dialog);
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Registre' } });
    pickFile(dialog);
    expect(await within(dialog).findByLabelText(/Lire le texte du document/)).toBeTruthy();
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(fixture.acquisition.extract).toHaveBeenCalledWith(FILE, { ocr: 'AUTO', language: 'fra+eng' }, expect.any(String));
    expect(within(dialog).getByText('Lecture du texte')).toBeTruthy();
    expect(within(dialog).getByText(/La lecture du texte est lancée/)).toBeTruthy();
});

it('sans validation du fichier, la lecture du texte n’est pas demandée ; si elle échoue, le document reste bon', async () => {
    fixture.acquisition.capabilities.mockResolvedValue({ extractionEnabled: true, workerEnabled: true });
    fixture.denied.add('FILE_VALIDATE_MASTER');
    const first = renderPaper();
    let dialog = await dialogOf();
    await complete(dialog);
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Registre' } });
    pickFile(dialog);
    expect(within(dialog).queryByLabelText(/Lire le texte du document/)).toBeNull();      // le fichier ne sera pas validé
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(fixture.acquisition.extract).not.toHaveBeenCalled();
    first.unmount();
    fixture.denied.clear();
    fixture.acquisition.extract.mockRejectedValue(new Error('Le moteur de lecture est arrêté.'));
    renderPaper();
    dialog = await dialogOf();
    await complete(dialog);
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Registre' } });
    pickFile(dialog);
    submit(dialog);
    await screen.findByText('Document numérisé');
    expect(within(dialog).getByText(/La lecture du texte n’a pas pu être demandée/)).toBeTruthy();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(1);
});
