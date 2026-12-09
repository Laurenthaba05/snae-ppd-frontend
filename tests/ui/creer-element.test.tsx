import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Créer un élément à numériser : l'original papier et le document se choisissent par leur nom, dans le périmètre du projet.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f', DEPT = '88888888-8888-4888-8888-888888888888';
const PROJECT = '11111111-1111-4111-8111-111111111111', ARCHIVE = '77777777-7777-4777-8777-777777777777';
const DOC = '22222222-2222-4222-8222-222222222222', LOT = '33333333-3333-4333-8333-333333333333';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    digitization: { lotsByProject: vi.fn(), command: vi.fn() },
    physicalArchives: { findArchives: vi.fn() },
    records: { documents: vi.fn(), document: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {} }) }));
import { CreateElementDialog } from '../../src/ui/CreateElementDialog';

const archive = (more: Record<string, unknown> = {}) => ({
    id: ARCHIVE, cote: 'B-12', intitule: 'Registre d’état civil 1954', description: null, documentId: null,
    institutionId: INST, departmentId: DEPT, detruite: false, habituel: { cote: 'B-3', localisation: ['Magasin 1', 'Travée 4'] }, ...more,
});
const scope = { institutionId: INST, departmentId: DEPT };
const onCreated = vi.fn(), onClose = vi.fn();
const open = (withScope = scope) => render(<CreateElementDialog projectId={PROJECT} scope={withScope} onClose={onClose} onCreated={onCreated} />);
const dialogOf = async () => await screen.findByRole('dialog');
const chooseOriginal = async (dialog: HTMLElement) => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir l’original papier' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: /B-12/ }));
};
const chooseDocument = async (dialog: HTMLElement) => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Document numérique' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: /DOC-1/ }));
};
const create = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Créer' }) as HTMLButtonElement;

beforeEach(() => {
    fixture.epoch += 1;
    onCreated.mockReset(); onClose.mockReset();
    fixture.digitization.lotsByProject.mockReset().mockResolvedValue([
        { id: LOT, code: 'LOT-1', nom: 'Registres', statut: 'OUVERT', rectoVerso: true },
        { id: 'closed', code: 'LOT-0', nom: null, statut: 'FERME', rectoVerso: false },
    ]);
    fixture.digitization.command.mockReset().mockResolvedValue({});
    fixture.physicalArchives.findArchives.mockReset().mockResolvedValue({ items: [archive()], hasMore: false });
    fixture.records.documents.mockReset().mockResolvedValue({ items: [{ id: DOC, reference: 'DOC-1', title: 'Registre numérisé' }], hasMore: false });
    fixture.records.document.mockReset().mockResolvedValue({ id: DOC, reference: 'DOC-1', title: 'Registre numérisé' });
});

it('aucun champ ne demande un identifiant, et « Créer » attend un original ou un document', async () => {
    open();
    const dialog = await dialogOf();
    expect(within(dialog).queryByText(/Identifiant/)).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Choisir l’original papier' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Document numérique' })).toBeTruthy();
    expect(within(dialog).getByText('Choisissez l’original papier, le document numérique, ou les deux.')).toBeTruthy();
    expect(create(dialog).disabled).toBe(true);
});

it('l’original se cherche par sa cote dans le périmètre du projet, même s’il a déjà un document', async () => {
    fixture.physicalArchives.findArchives.mockResolvedValue({ items: [archive({ documentId: DOC })], hasMore: false });
    open();
    const dialog = await dialogOf();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir l’original papier' }));
    expect(await within(dialog).findByRole('button', { name: /B-12/ })).toBeTruthy();
    const criteria = fixture.physicalArchives.findArchives.mock.calls[0]![0];
    expect(criteria).toMatchObject({ institutionId: INST, departmentId: DEPT, linked: '' });
});

it('choisir l’original propose la description de la source et le document déjà relié', async () => {
    fixture.physicalArchives.findArchives.mockResolvedValue({ items: [archive({ documentId: DOC })], hasMore: false });
    open();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    expect((within(dialog).getByLabelText('Description de la source') as HTMLTextAreaElement).value).toBe('B-12 · Registre d’état civil 1954');
    expect(await within(dialog).findByText('DOC-1 · Registre numérisé')).toBeTruthy();
    expect(create(dialog).disabled).toBe(false);
});

it('l’original seul suffit : la requête porte son identifiant, sans document', async () => {
    open();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    fireEvent.submit(dialog.querySelector('form')!);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(fixture.digitization.command).toHaveBeenCalledTimes(1);
    const [path, body, , method] = fixture.digitization.command.mock.calls[0]!;
    expect(path).toBe('/elements');
    expect(method).toBe('POST');
    expect(body).toMatchObject({
        projetNumerisationId: PROJECT, archivePhysiqueId: ARCHIVE, documentId: null, descriptionSource: 'B-12 · Registre d’état civil 1954',
        lotId: null, pagesAttendues: null, rectoVerso: false,
    });
    expect(onClose).toHaveBeenCalled();
});

it('le document seul suffit aussi, choisi par sa référence et son titre dans le périmètre du projet', async () => {
    open();
    const dialog = await dialogOf();
    await chooseDocument(dialog);
    expect(fixture.records.documents.mock.calls[0]![0]).toMatchObject({ institutionId: INST, departmentId: DEPT });
    expect(create(dialog).disabled).toBe(false);
    fireEvent.submit(dialog.querySelector('form')!);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]![1]).toMatchObject({ archivePhysiqueId: null, documentId: DOC });
});

it('un lot ouvert reprend ses faces, les lots fermés ne sont pas proposés, et le nombre de pages part en nombre', async () => {
    open();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    const lot = await within(dialog).findByRole('option', { name: 'LOT-1 · Registres' });
    expect(within(dialog).queryByRole('option', { name: /LOT-0/ })).toBeNull();
    fireEvent.change(lot.parentElement!, { target: { value: LOT } });
    expect((within(dialog).getByLabelText('Faces') as HTMLSelectElement).value).toBe('oui');
    fireEvent.change(within(dialog).getByLabelText(/^Pages attendues/), { target: { value: '120' } });
    fireEvent.submit(dialog.querySelector('form')!);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]![1]).toMatchObject({ lotId: LOT, rectoVerso: true, pagesAttendues: 120 });
});

it('retirer l’original désactive de nouveau « Créer » quand il n’y a pas de document', async () => {
    open();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retirer l’original' }));
    expect(create(dialog).disabled).toBe(true);
    expect((within(dialog).getByLabelText('Description de la source') as HTMLTextAreaElement).value).toBe('');
});

it('une source refusée par le serveur est dite à l’écran et le dialogue reste ouvert', async () => {
    fixture.digitization.command.mockRejectedValueOnce(new Error('La source doit appartenir à l’institution du projet.'));
    open();
    const dialog = await dialogOf();
    await chooseOriginal(dialog);
    fireEvent.submit(dialog.querySelector('form')!);
    expect(await within(dialog).findByText('La source doit appartenir à l’institution du projet.')).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
});

it('un ancien projet national, sans institution, propose toutes les sources lisibles', async () => {
    open({ institutionId: null, departmentId: null });
    const dialog = await dialogOf();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choisir l’original papier' }));
    await within(dialog).findByRole('button', { name: /B-12/ });
    expect(fixture.physicalArchives.findArchives.mock.calls[0]![0]).toMatchObject({ institutionId: '', departmentId: '' });
});
