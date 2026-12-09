import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Rattacher un fichier à un élément : on le choisit par son nom parmi ceux du document, et le type de sortie se choisit dans une liste.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f', DEPT = '88888888-8888-4888-8888-888888888888';
const ELEMENT = '55555555-5555-4555-8555-555555555555', DOC = '22222222-2222-4222-8222-222222222222';
const V1 = '66666666-6666-4666-8666-666666666661', V2 = '66666666-6666-4666-8666-666666666662';
const F1 = '77777777-7777-4777-8777-777777777771', F2 = '77777777-7777-4777-8777-777777777772';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    digitization: { command: vi.fn() },
    records: { versions: vi.fn(), files: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    ArchiveRecordPicker: ({ institution, onChange }: { institution: string; onChange: (id: string | null) => void }) =>
        <button onClick={() => onChange(DOC)} data-institution={institution}>Choisir le document</button>,
}));
import { LinkFileDialog } from '../../src/ui/LinkFileDialog';
import { TreatmentProjectScope } from '../../src/ui/TreatmentProjectScope';

const element = (over: Record<string, unknown> = {}) => ({
    id: ELEMENT, projetNumerisationId: 'p', archivePhysiqueId: null, documentId: DOC, ordre: 1, descriptionSource: null, statut: 'EN_COURS',
    dateDebut: null, dateFin: null, versionLock: 0, ...over,
}) as never;
const onClose = vi.fn(), onLinked = vi.fn();
const open = (e = element()) => render(<TreatmentProjectScope scope={{ institutionId: INST, departmentId: DEPT }}>
    <LinkFileDialog element={e} onClose={onClose} onLinked={onLinked} /></TreatmentProjectScope>);
const fileSelect = async () => await screen.findByRole('combobox', { name: /^Fichier/ }) as HTMLSelectElement;

beforeEach(() => {
    fixture.epoch += 1;
    onClose.mockReset(); onLinked.mockReset();
    fixture.digitization.command.mockReset().mockResolvedValue({});
    fixture.records.versions.mockReset().mockResolvedValue([{ id: V1, documentId: DOC, number: 1 }, { id: V2, documentId: DOC, number: 2 }]);
    fixture.records.files.mockReset().mockImplementation(async (versionId: string) => versionId === V1
        ? [{ id: F1, versionId: V1, originalFilename: 'registre_0001.tif', mediaType: 'image/tiff' }]
        : [{ id: F2, versionId: V2, originalFilename: 'registre_0001.pdf', mediaType: 'application/pdf' }]);
});

it('liste les fichiers du document par leur nom, groupés par version, sans identifiant', async () => {
    const view = open();
    const select = await fileSelect();
    await within(select).findByRole('option', { name: 'registre_0001.tif · image/tiff' });
    expect(within(select).getByRole('option', { name: 'registre_0001.pdf · application/pdf' })).toBeTruthy();
    expect(view.container.querySelector('optgroup[label="Version 2"]')).not.toBeNull();
    expect(view.container.textContent).not.toContain(F1);
    expect(fixture.records.versions).toHaveBeenCalledWith(DOC, expect.anything());
});

it('rattache le fichier choisi avec son type de sortie, « fichier maître » par défaut', async () => {
    open();
    const select = await fileSelect();
    await within(select).findByRole('option', { name: /registre_0001\.tif/ });
    expect((screen.getByRole('button', { name: 'Rattacher' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(select, { target: { value: F1 } });
    fireEvent.click(screen.getByRole('button', { name: 'Rattacher' }));
    await waitFor(() => expect(fixture.digitization.command).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]!.slice(0, 2)).toEqual([`/elements/${ELEMENT}/files/${F1}`, { typeSortie: 'MAITRE' }]);
    expect(onLinked).toHaveBeenCalled(); expect(onClose).toHaveBeenCalled();
});

it('le type de sortie se choisit dans la liste ; « autre type » laisse écrire un mot', async () => {
    open();
    const select = await fileSelect();
    await within(select).findByRole('option', { name: /registre_0001\.pdf/ });
    fireEvent.change(select, { target: { value: F2 } });
    fireEvent.change(screen.getByLabelText(/^Type de sortie/), { target: { value: 'DERIVE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rattacher' }));
    await waitFor(() => expect(fixture.digitization.command).toHaveBeenCalledTimes(1));
    expect(fixture.digitization.command.mock.calls[0]![1]).toEqual({ typeSortie: 'DERIVE' });
});

it('« autre type » exige un mot avant de rattacher', async () => {
    open();
    const select = await fileSelect();
    await within(select).findByRole('option', { name: /registre_0001\.pdf/ });
    fireEvent.change(select, { target: { value: F2 } });
    fireEvent.change(screen.getByLabelText(/^Type de sortie/), { target: { value: 'AUTRE' } });
    expect((screen.getByRole('button', { name: 'Rattacher' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Autre type/), { target: { value: 'OCR' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rattacher' }));
    await waitFor(() => expect(fixture.digitization.command).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]![1]).toEqual({ typeSortie: 'OCR' });
});

it('un élément sans document commence par le choix du document, dans le périmètre du projet', async () => {
    open(element({ documentId: null }));
    expect(screen.queryByRole('combobox', { name: /^Fichier/ })).toBeNull();
    const pick = screen.getByRole('button', { name: 'Choisir le document' });
    expect(pick.getAttribute('data-institution')).toBe(INST);
    fireEvent.click(pick);
    await within(await fileSelect()).findByRole('option', { name: /registre_0001\.tif/ });
    expect(fixture.records.versions).toHaveBeenCalledWith(DOC, expect.anything());
});

it('un document sans fichier le dit', async () => {
    fixture.records.files.mockResolvedValue([]);
    open();
    expect(await screen.findByText(/n’a pas encore de fichier/)).toBeTruthy();
});
