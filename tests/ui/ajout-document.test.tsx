import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Ajouter un document en un geste : créer, envoyer le fichier, attendre l'analyse antivirus, le valider, puis terminer.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const DOC = '11111111-1111-4111-8111-111111111111', VERSION = '22222222-2222-4222-8222-222222222222';
const TYPE = '33333333-3333-4333-8333-333333333333', OTHER_TYPE = '33333333-3333-4333-8333-333333333334';
const NODE = '44444444-4444-4444-8444-444444444444', FILE = '55555555-5555-4555-8555-555555555555';
const DOSSIER = '66666666-6666-4666-8666-666666666666';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { institutionId: '97571d20-3f49-497e-a185-dac22208eb3f' } } as unknown, denied: new Set<string>(),
    codification: null as unknown,
    classification: { nodes: vi.fn() },
    records: {
        documentTypes: vi.fn(), command: vi.fn(), versions: vi.fn(), uploadContent: vi.fn(), ingestion: vi.fn(), files: vi.fn(), dossier: vi.fn(),
    },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({
    can: (_me: unknown, permission: string) => !fixture.denied.has(permission), canAnywhere: () => false, platform: () => false,
}));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn(), usePath: () => '/app/documents' }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    // dans un champ étiqueté, un bouton prend le nom du champ : comme le vrai sélecteur, celui-ci porte son propre nom
    ArchiveRecordPicker: ({ onChange }: { onChange: (id: string) => void }) =>
        <button type="button" aria-label="Choisir le dossier" onClick={() => onChange(DOSSIER)}>Dossier</button>,
}));
vi.mock('../../src/ui/FinishDialog', () => ({
    FinishDialog: ({ item, onDone, onClose }: { item: { documentId: string; versionId: string }; onDone: () => void; onClose: () => void }) =>
        <div role="dialog" aria-label="Terminer le document"><p>{item.documentId + ' / ' + item.versionId}</p>
            <button type="button" onClick={onDone}>Confirmer la fin</button><button type="button" onClick={onClose}>Retour</button></div>,
}));
import { navigate } from '../../src/ui/navigation';
import { AddDocumentDialog } from '../../src/ui/AddDocumentDialog';

const stored = { id: 'ing-1', status: 'COMPLETED', fileId: FILE, resultCode: null };
const scanned = (scanStatus: string) => [{ id: FILE, versionId: VERSION, scanStatus, state: 'QUARANTINED', master: false }];
const dialogOf = async () => await screen.findByRole('dialog');
const field = (dialog: HTMLElement, label: RegExp) => within(dialog).getByLabelText(label) as HTMLInputElement;
const pick = (dialog: HTMLElement, name = 'Note_de_service.pdf') =>
    fireEvent.change(field(dialog, /^Fichier/), { target: { files: [new File(['contenu'], name)] } });
const fillOut = async (dialog: HTMLElement) => {
    await within(dialog).findByRole('option', { name: 'Acte administratif' });
    fireEvent.change(field(dialog, /Cote ou référence/), { target: { value: 'REF-1' } });
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Décision' } });
    fireEvent.change(field(dialog, /^Type de document/), { target: { value: TYPE } });
};
const submit = (dialog: HTMLElement) => fireEvent.submit(dialog.querySelector('form')!);
const renderDialog = (onChanged = vi.fn(), onClose = vi.fn()) => ({ onChanged, onClose, ...render(<AddDocumentDialog onClose={onClose} onChanged={onChanged} pollMs={1} />) });
const sentTo = (path: string) => fixture.records.command.mock.calls.filter(call => call[0] === path);

beforeEach(() => {
    fixture.epoch += 1;
    fixture.denied.clear();
    fixture.codification = null;
    localStorage.clear();
    vi.mocked(navigate).mockReset();
    fixture.records.documentTypes.mockReset().mockResolvedValue([
        { id: TYPE, code: 'ACTE', label: 'Acte administratif' }, { id: OTHER_TYPE, code: 'NOTE', label: 'Note' }]);
    fixture.classification.nodes.mockReset().mockResolvedValue([{ id: NODE, code: 'A1', libelle: 'Gouvernance', statut: 'ACTIF', institutionId: null }]);
    fixture.records.command.mockReset().mockImplementation(async (path: string) => path === '/documents' ? { id: DOC } : {});
    fixture.records.versions.mockReset().mockResolvedValue([{ id: VERSION, documentId: DOC, number: 1, sealed: false }]);
    fixture.records.uploadContent.mockReset().mockResolvedValue(stored);
    fixture.records.ingestion.mockReset().mockResolvedValue(stored);
    fixture.records.files.mockReset().mockResolvedValue(scanned('CLEAN'));
    fixture.records.dossier.mockReset().mockResolvedValue({ id: DOSSIER, institutionId: INST, departmentId: null });
});

it('le formulaire montre d’abord l’essentiel : le fichier en tête, le reste dans « Informations complémentaires »', async () => {
    renderDialog();
    const dialog = await dialogOf();
    const more = within(dialog).getByText('Informations complémentaires').closest('details') as HTMLDetailsElement;
    expect(more.open).toBe(false);
    for (const label of [/^Origine/, /^Date du document/, /^Description/, /^Rubrique du plan de classement/])
        expect(more.contains(within(dialog).getByLabelText(label, { selector: 'input,select,textarea' }))).toBe(true);
    for (const label of [/^Titre/, /^Confidentialité/, /^Type de document/])
        expect(more.contains(within(dialog).getByLabelText(label, { selector: 'input,select' }))).toBe(false);
    expect((dialog.querySelector('form input, form select') as HTMLInputElement).type).toBe('file');
    expect(dialog.textContent).toContain('Texte, image, son ou vidéo : tous les formats sont acceptés.');
});

it('choisir un fichier remplit le titre, sans jamais remplacer un titre saisi', async () => {
    renderDialog();
    const dialog = await dialogOf();
    const title = field(dialog, /^Titre/);
    pick(dialog, 'Note_de_service.pdf');
    expect(title.value).toBe('Note de service');
    pick(dialog, 'Autre_note.pdf');                          // le titre était proposé : il suit le nouveau fichier
    expect(title.value).toBe('Autre note');
    fireEvent.change(title, { target: { value: 'Mon titre' } });
    pick(dialog, 'Troisieme.pdf');                           // le titre a été saisi : on le garde
    expect(title.value).toBe('Mon titre');
});

it('du fichier au document : crée, envoie comme maître, attend l’analyse, valide, puis propose de terminer', async () => {
    fixture.records.files.mockResolvedValueOnce(scanned('PENDING_SCAN')).mockResolvedValue(scanned('CLEAN'));
    const { onChanged } = renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog);
    pick(dialog);
    submit(dialog);
    expect(await screen.findByRole('heading', { name: 'Document ajouté' })).toBeTruthy();
    expect(fixture.records.command.mock.calls.map(call => call[0])).toEqual(['/documents', '/files/' + FILE + '/validate-master']);
    expect(sentTo('/documents')[0]![1]).toMatchObject({ reference: 'REF-1', title: 'Décision', institutionId: INST, typeDocumentId: TYPE });
    expect(fixture.records.uploadContent).toHaveBeenCalledWith(VERSION, expect.any(File), 'MAITRE_CONSERVATION', expect.any(String), expect.anything(), expect.any(Function));
    expect(fixture.records.files.mock.calls.length).toBeGreaterThanOrEqual(2);       // l'analyse n'était pas finie au premier regard
    expect(onChanged).toHaveBeenCalledTimes(1);
    for (const step of ['Création du document', 'Envoi du fichier', 'Contrôle antivirus', 'Validation du fichier'])
        expect((screen.getByText(step).closest('li') as HTMLElement).className).toContain('is-done');
    expect(screen.getByText(/Le fichier est validé\. Il ne reste qu’à terminer/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Terminer' })).toBeTruthy();
    expect(localStorage.getItem('snae.dernier-type-de-document')).toBe(TYPE);
});

it('« Terminer » ouvre la fin du document, puis mène à sa page', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog); submit(dialog);
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    expect((await screen.findByRole('dialog', { name: 'Terminer le document' })).textContent).toContain(DOC + ' / ' + VERSION);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer la fin' }));
    expect(navigate).toHaveBeenCalledWith('/app/documents/' + DOC);
});

it('« Ouvrir le document » mène à sa page et ferme la fenêtre', async () => {
    const { onClose } = renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog); submit(dialog);
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le document' }));
    expect(onClose).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/app/documents/' + DOC);
});

it('une étape qui échoue se reprend à cette étape : le document n’est pas recréé et le fichier garde sa clé', async () => {
    fixture.records.uploadContent.mockRejectedValueOnce(new Error('Réseau coupé'));
    const { onChanged } = renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog); submit(dialog);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByText('Envoi du fichier').closest('li') as HTMLElement).className).toContain('is-failed');
    expect((screen.getByText('Création du document').closest('li') as HTMLElement).className).toContain('is-done');
    expect(onChanged).toHaveBeenCalledTimes(1);                      // le document existe déjà : la liste se relit
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: 'Document ajouté' })).toBeTruthy();
    expect(sentTo('/documents')).toHaveLength(1);
    expect(fixture.records.uploadContent).toHaveBeenCalledTimes(2);
    expect(fixture.records.uploadContent.mock.calls[1]![3]).toBe(fixture.records.uploadContent.mock.calls[0]![3]);
    expect(onChanged).toHaveBeenCalledTimes(1);
});

it('un fichier refusé par l’antivirus se dit, sans « Réessayer », et le document reste ouvrable', async () => {
    fixture.records.files.mockResolvedValue(scanned('INFECTED'));
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog); submit(dialog);
    expect(await screen.findByText(/L’analyse antivirus a refusé ce fichier/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ouvrir le document' })).toBeTruthy();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(0);
    expect((screen.getByText('Contrôle antivirus').closest('li') as HTMLElement).className).toContain('is-failed');
});

it('sans le droit de valider, le fichier est envoyé et contrôlé, mais la validation reste à faire', async () => {
    fixture.denied.add('FILE_VALIDATE_MASTER');
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog);
    expect(within(dialog).queryByLabelText(/Valider le fichier tout de suite/)).toBeNull();
    submit(dialog);
    expect(await screen.findByRole('heading', { name: 'Document ajouté' })).toBeTruthy();
    expect(screen.queryByText('Validation du fichier')).toBeNull();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(0);
    expect(screen.getByText(/Le fichier doit encore être validé/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Terminer' })).toBeNull();
});

it('la personne peut décocher la validation : le fichier est envoyé et contrôlé, pas validé', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); pick(dialog);
    fireEvent.click(within(dialog).getByLabelText(/Valider le fichier tout de suite/));
    submit(dialog);
    expect(await screen.findByRole('heading', { name: 'Document ajouté' })).toBeTruthy();
    expect(sentTo('/files/' + FILE + '/validate-master')).toHaveLength(0);
});

it('sans fichier, seul le document est créé, et on dit comment en ajouter un', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog);
    submit(dialog);
    expect(await screen.findByRole('heading', { name: 'Document ajouté' })).toBeTruthy();
    expect(fixture.records.uploadContent).not.toHaveBeenCalled();
    expect(screen.getByText(/Aucun fichier pour l’instant/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Terminer' })).toBeNull();
});

it('un choix obligatoire oublié se dit par son nom, sans rien créer', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await within(dialog).findByRole('option', { name: 'Acte administratif' });
    fireEvent.change(field(dialog, /^Titre/), { target: { value: 'Décision' } });
    fireEvent.change(field(dialog, /Cote ou référence/), { target: { value: 'REF-1' } });
    submit(dialog);
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Choisissez un type de document.');
    expect(fixture.records.command).not.toHaveBeenCalled();
});

it('la rubrique et le dossier choisis partent avec la création', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog);
    await within(dialog).findByRole('option', { name: 'A1 · Gouvernance' });
    fireEvent.change(within(dialog).getByLabelText('Rubrique du plan de classement'), { target: { value: NODE } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir le dossier' }));
    submit(dialog);
    await screen.findByRole('heading', { name: 'Document ajouté' });
    expect(sentTo('/documents')[0]![1]).toMatchObject({ classificationNodeId: NODE, dossierId: DOSSIER, institutionId: INST });
});

it('un dossier d’un département y range le document : le département du dossier est repris, et dit', async () => {
    const DEPARTMENT = '77777777-7777-4777-8777-777777777777';
    fixture.records.dossier.mockResolvedValue({ id: DOSSIER, institutionId: INST, departmentId: DEPARTMENT });
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir le dossier' }));
    await within(dialog).findByText(/même département/);
    submit(dialog);
    await screen.findByRole('heading', { name: 'Document ajouté' });
    expect(sentTo('/documents')[0]![1]).toMatchObject({ dossierId: DOSSIER, departmentId: DEPARTMENT });
});

it('un dossier sans département ne change pas celui du formulaire, et un dossier illisible ne bloque rien', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir le dossier' }));
    await waitFor(() => expect(fixture.records.dossier).toHaveBeenCalledWith(DOSSIER));
    expect(within(dialog).queryByText(/même département/)).toBeNull();
    fixture.records.dossier.mockRejectedValue(new Error('Dossier illisible'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir le dossier' }));
    submit(dialog);
    await screen.findByRole('heading', { name: 'Document ajouté' });
    expect(sentTo('/documents')[0]![1]).toMatchObject({ dossierId: DOSSIER, departmentId: null });
});

it('le type pris la dernière fois est repris ; le seul type qui existe est choisi d’office', async () => {
    localStorage.setItem('snae.dernier-type-de-document', OTHER_TYPE);
    const first = renderDialog();
    const dialog = await dialogOf();
    await within(dialog).findByRole('option', { name: 'Note' });
    await waitFor(() => expect(field(dialog, /^Type de document/).value).toBe(OTHER_TYPE));
    first.unmount();
    localStorage.clear();
    fixture.records.documentTypes.mockResolvedValue([{ id: TYPE, code: 'ACTE', label: 'Acte administratif' }]);
    renderDialog();
    const second = await dialogOf();
    await waitFor(() => expect(field(second, /^Type de document/).value).toBe(TYPE));
});

it('un modèle de codification fait proposer la référence d’elle-même, sans jamais écraser une référence saisie', async () => {
    const model = { id: 'm', institutionId: INST, kind: 'DOCUMENT', label: null, segments: [], mode: 'INDICATIF', version: 1, pattern: 'DOC-{annee}-{compteur}', example: null };
    fixture.codification = { model: vi.fn().mockResolvedValue(model), check: vi.fn().mockResolvedValue(null), proposal: vi.fn() };
    (fixture.codification as { proposal: ReturnType<typeof vi.fn> }).proposal.mockResolvedValue({ code: 'DOC-2026-0042', counter: 42, pattern: model.pattern, mode: 'INDICATIF' });
    renderDialog();
    const dialog = await dialogOf();
    await waitFor(() => expect(field(dialog, /Cote ou référence/).value).toBe('DOC-2026-0042'));
    expect((fixture.codification as { proposal: ReturnType<typeof vi.fn> }).proposal).toHaveBeenCalledWith('DOCUMENT', INST, null, null, undefined, null);
    fireEvent.change(field(dialog, /Cote ou référence/), { target: { value: 'MA-REFERENCE' } });
    await within(dialog).findByRole('option', { name: 'A1 · Gouvernance' });
    fireEvent.change(within(dialog).getByLabelText('Rubrique du plan de classement'), { target: { value: NODE } });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(field(dialog, /Cote ou référence/).value).toBe('MA-REFERENCE');
});

it('sans modèle de codification, la référence reste un champ libre', async () => {
    fixture.codification = { model: vi.fn().mockResolvedValue(null), check: vi.fn(), proposal: vi.fn() };
    renderDialog();
    const dialog = await dialogOf();
    await waitFor(() => expect((fixture.codification as { model: ReturnType<typeof vi.fn> }).model).toHaveBeenCalledWith('DOCUMENT', INST, expect.anything(), null));
    expect(within(dialog).queryByRole('button', { name: 'Proposer la prochaine référence' })).toBeNull();
    expect((fixture.codification as { proposal: ReturnType<typeof vi.fn> }).proposal).not.toHaveBeenCalled();
    fireEvent.change(field(dialog, /Cote ou référence/), { target: { value: 'LIBRE-1' } });
    expect(field(dialog, /Cote ou référence/).value).toBe('LIBRE-1');
});

it('« Ajouter un autre document » repart d’un formulaire vide', async () => {
    renderDialog();
    const dialog = await dialogOf();
    await fillOut(dialog); submit(dialog);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un autre document' }));
    const next = await dialogOf();
    expect(field(next, /^Titre/).value).toBe('');
    expect(field(next, /Cote ou référence/).value).toBe('');
});
