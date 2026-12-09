import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les résultats OCR d'un élément : le fichier se choisit parmi ceux de l'élément, nommés par page, format et rôle.
const ELEMENT = '55555555-5555-4555-8555-555555555555';
const F1 = '77777777-7777-4777-8777-777777777771', F2 = '77777777-7777-4777-8777-777777777772';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    digitization: { fileAssets: vi.fn(), ocrResultsByFile: vi.fn(), command: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {}, reset: () => undefined }) }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
import { OcrSection } from '../../src/pages/Digitization';

const item = (fichierId: string, numeroPage: number | null, role = 'MAITRE_CONSERVATION') => ({
    numeroPage, fichierId, mediaType: 'image/tiff', role, format: null, identifyState: null, identifyError: null, derivatives: [], deriveState: null, deriveError: null,
});
const result = (id: string, fichierId: string) => ({
    id, fichierId, typeReconnaissance: 'TESSERACT', texte: 'Texte', langue: 'fra', moteur: null, versionMoteur: null, confiance: null, numeroPage: 1,
    statutValidation: 'NON_VALIDE', createdAt: '2026-12-01T10:00:00Z', versionLock: 0, hasLayout: false, layoutPages: null,
});
const select = async () => await screen.findByRole('combobox', { name: /^Fichier numérisé/ }) as HTMLSelectElement;

beforeEach(() => {
    fixture.epoch += 1;
    fixture.digitization.fileAssets.mockReset().mockResolvedValue({
        identificationEnabled: false, derivativesEnabled: false,
        items: [item(F1, 1), item(F1, 1), item(F2, null, 'DERIVE_CONSULTATION')],
    });
    fixture.digitization.ocrResultsByFile.mockReset().mockResolvedValue([result('r1', F1)]);
    fixture.digitization.command.mockReset().mockResolvedValue({});
});

it('propose les fichiers de l’élément par page, format et rôle, une seule fois chacun, sans identifiant', async () => {
    const view = render(<OcrSection elementId={ELEMENT} canManage onChanged={vi.fn()} />);
    const list = await select();
    await within(list).findByRole('option', { name: 'Page 1 · image/tiff · Fichier maître' });
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    expect(within(list).getByRole('option', { name: 'Fichier · image/tiff · Copie de consultation' })).toBeTruthy();
    expect(view.container.textContent).not.toContain(F1);
    expect(fixture.digitization.fileAssets).toHaveBeenCalledWith(ELEMENT, expect.anything());
});

it('choisir un fichier affiche ses résultats OCR et permet d’en ajouter', async () => {
    render(<OcrSection elementId={ELEMENT} canManage onChanged={vi.fn()} />);
    const list = await select();
    await within(list).findByRole('option', { name: /Page 1/ });
    expect(screen.queryByText('TESSERACT')).toBeNull();
    fireEvent.change(list, { target: { value: F1 } });
    expect(await screen.findByText('TESSERACT')).toBeTruthy();
    expect(fixture.digitization.ocrResultsByFile).toHaveBeenCalledWith(F1, expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un résultat OCR' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^Type de reconnaissance/), { target: { value: 'TESSERACT' } });
    fireEvent.change(within(dialog).getByLabelText(/^Texte reconnu/), { target: { value: 'Texte lu' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }));
    await waitFor(() => expect(fixture.digitization.command).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]![0]).toBe('/ocr-results');
    expect(fixture.digitization.command.mock.calls[0]![1]).toMatchObject({ fichierId: F1, typeReconnaissance: 'TESSERACT', texte: 'Texte lu' });
});

it('un élément sans fichier numérisé le dit au lieu d’attendre un identifiant', async () => {
    fixture.digitization.fileAssets.mockResolvedValue({ identificationEnabled: false, derivativesEnabled: false, items: [] });
    render(<OcrSection elementId={ELEMENT} canManage onChanged={vi.fn()} />);
    expect(await screen.findByRole('option', { name: 'Aucun fichier numérisé pour cet élément' })).toBeTruthy();
});
