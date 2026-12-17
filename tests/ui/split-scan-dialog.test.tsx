import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

// Découper un scan en documents : la proposition vient de l'analyse des pages, la personne la relit, puis le scan est remplacé.
const fixture = vi.hoisted(() => ({ analyze: vi.fn(), split: vi.fn(), print: vi.fn() }));
vi.mock('../../src/ui/scanPages', () => ({
    analyzePages: fixture.analyze, splitPages: fixture.split, countPages: vi.fn(), renderPages: vi.fn(),
}));
vi.mock('../../src/ui/printHtml', () => ({ printHtml: fixture.print }));
vi.mock('../../src/ui/PdfPreview', () => ({ default: () => null }));
import { ScanSeriesList } from '../../src/ui/ScanSeriesList';
import { SplitScanDialog } from '../../src/ui/SplitScanDialog';
import type { SeriesScan } from '../../src/ui/useScanSeries';

const scan = (id: string, pages = 8): SeriesScan => ({ id, file: new File(['pdf ' + id], id + '.pdf', { type: 'application/pdf' }), pages, bytes: 1000, dpi: 300 });
const THUMB = 'data:image/jpeg;base64,AA==';
const blank = (number: number) => ({ number, blank: true, codes: [] as string[], thumbnail: THUMB });
const written = (number: number, codes: string[] = []) => ({ number, blank: false, codes, thumbnail: THUMB });
/** Huit pages : deux écrites, une blanche, une écrite, une blanche, trois écrites. */
const pagesOfEight = () => [written(1), written(2), blank(3), written(4), blank(5), written(6), written(7), written(8)];

const open = (scans: SeriesScan[] = [scan('a')], onSplit = vi.fn(), onClose = vi.fn()) => {
    render(<SplitScanDialog scan={scans[0]!} scans={scans} position={1} onSplit={onSplit} onClose={onClose} />);
    return { onSplit, onClose };
};
const confirmButton = (name: RegExp | string = /^Découper/) => screen.getByRole('button', { name });

it('propose un document par paquet de pages entre les pages blanches, sans garder les pages blanches', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    open();
    expect(await screen.findByRole('heading', { name: '3 documents' })).toBeTruthy();
    const list = screen.getAllByRole('list')[0]!;
    expect(within(list).getAllByRole('listitem').map(item => item.textContent)).toEqual([
        'Document 1 : pages 1, 2', 'Document 2 : page 4', 'Document 3 : pages 6-8']);
    expect(fixture.analyze).toHaveBeenCalledWith(expect.any(File), 'NONE', expect.any(Function), expect.any(AbortSignal));
    expect((screen.getByLabelText('Rôle de la page 3') as HTMLSelectElement).value).toBe('SEPARATOR');
    expect((screen.getByLabelText('Rôle de la page 4') as HTMLSelectElement).value).toBe('START');
    expect(confirmButton('Découper en 3 documents')).toBeTruthy();
});

it('découpe : le scan est remplacé par un scan par document, avec ses pages, et rien ne part ailleurs', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    fixture.split.mockImplementation(async (_blob: Blob, _dpi: number, documents: number[][], onPage: (done: number) => void) => {
        onPage(documents.flat().length);
        return documents.map((pages, index) => new Uint8Array(100 + pages.length + index));
    });
    const { onSplit } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Découper en 3 documents' }));
    await waitFor(() => expect(onSplit).toHaveBeenCalledTimes(1));
    expect(fixture.split).toHaveBeenCalledWith(expect.any(File), 300, [[1, 2], [4], [6, 7, 8]], expect.any(Function), expect.any(AbortSignal));
    const [id, parts] = onSplit.mock.calls[0] as [string, SeriesScan[]];
    expect(id).toBe('a');
    expect(parts.map(part => part.pages)).toEqual([2, 1, 3]);
    expect(parts.every(part => part.split && part.dpi === 300 && part.file.type === 'application/pdf')).toBe(true);
    expect(new Set(parts.map(part => part.id)).size).toBe(3);
    expect(parts.map(part => part.bytes)).toEqual([102, 102, 105]);
});

it('une page corrigée à la main change les documents ; changer de méthode refait la proposition', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    open();
    await screen.findByRole('heading', { name: '3 documents' });
    fireEvent.change(screen.getByLabelText('Rôle de la page 7'), { target: { value: 'START' } });
    expect(screen.getByRole('heading', { name: '4 documents' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Rôle de la page 4'), { target: { value: 'REMOVED' } });
    expect(screen.getByRole('heading', { name: '3 documents' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Un code-barres sur la première page/));
    // les pages à code-barres demandent une lecture plus complète : le scan est regardé de nouveau
    await waitFor(() => expect(fixture.analyze).toHaveBeenLastCalledWith(expect.any(File), 'ALL', expect.any(Function), expect.any(AbortSignal)));
    expect(await screen.findByText(/Aucun code-barres n’a été reconnu/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Une page blanche entre deux documents/));
    expect(await screen.findByRole('heading', { name: '3 documents' })).toBeTruthy();
    expect((screen.getByLabelText('Rôle de la page 7') as HTMLSelectElement).value).toBe('PAGE');
    expect(fixture.analyze).toHaveBeenCalledTimes(2);
});

it('avec la feuille séparatrice SNAE : la feuille est reconnue, retirée, et peut être imprimée', async () => {
    fixture.analyze.mockResolvedValue([written(1), written(2, ['SNAE:S:DOC']), written(3), written(4), blank(5), written(6)]);
    open();
    fireEvent.click(await screen.findByLabelText(/Une feuille séparatrice SNAE/));
    await waitFor(() => expect(fixture.analyze).toHaveBeenLastCalledWith(expect.any(File), 'OURS', expect.any(Function), expect.any(AbortSignal)));
    expect(await screen.findByRole('heading', { name: '2 documents' })).toBeTruthy();
    expect(screen.getByText('Feuille séparatrice SNAE')).toBeTruthy();
    expect((screen.getByLabelText('Rôle de la page 2') as HTMLSelectElement).value).toBe('SEPARATOR');
    expect((screen.getByLabelText('Rôle de la page 5') as HTMLSelectElement).value).toBe('PAGE');
    fireEvent.click(screen.getByRole('button', { name: /Imprimer la feuille séparatrice/ }));
    expect(fixture.print).toHaveBeenCalledTimes(1);
    expect(String(fixture.print.mock.calls[0]![0])).toContain('SNAE:S:DOC');
});

it('avec un code-barres : la page qui le porte ouvre un document et reste gardée, le code lu est montré', async () => {
    fixture.analyze.mockResolvedValue([written(1, ['DOSSIER-0042']), written(2), written(3, ['DOSSIER-0043']), written(4)]);
    open();
    fireEvent.click(await screen.findByLabelText(/Un code-barres sur la première page/));
    expect(await screen.findByText('Code lu sur la page : DOSSIER-0042')).toBeTruthy();
    expect(screen.getByText('Code lu sur la page : DOSSIER-0043')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '2 documents' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Découper en 2 documents' })).toBeTruthy();
});

it('sans séparateur reconnu, la page ne se découpe pas et le dit', async () => {
    fixture.analyze.mockResolvedValue([written(1), written(2), written(3)]);
    open();
    expect(await screen.findByText(/Aucune page blanche n’a été reconnue/)).toBeTruthy();
    expect(screen.getByText(/il n’y a qu’un seul document/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Découper' }) as HTMLButtonElement).disabled).toBe(true);
});

it('pas de proposition tant que l’analyse n’est pas finie, et pas d’avertissement prématuré', async () => {
    fixture.analyze.mockReturnValue(new Promise(() => undefined));
    open();
    expect(await screen.findByText('Analyse des pages en cours…')).toBeTruthy();
    expect(screen.queryByText(/Aucune page blanche/)).toBeNull();
    expect((screen.getByRole('button', { name: 'Découper' }) as HTMLButtonElement).disabled).toBe(true);
});

it('une analyse qui échoue se relance', async () => {
    fixture.analyze.mockRejectedValueOnce(new Error('pdf illisible')).mockResolvedValueOnce(pagesOfEight());
    open();
    fireEvent.click(await screen.findByRole('button', { name: /Réessayer/ }));
    expect(await screen.findByRole('heading', { name: '3 documents' })).toBeTruthy();
    expect(fixture.analyze).toHaveBeenCalledTimes(2);
});

it('un scan de plus de 300 pages n’est pas analysé', async () => {
    open([scan('a', 301)]);
    expect(await screen.findByText(/plus de 300 pages/)).toBeTruthy();
    expect(fixture.analyze).not.toHaveBeenCalled();
});

it('la série qui n’a plus de place pour tous les documents refuse le découpage', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    const others = Array.from({ length: 28 }, (_, index) => scan('o' + index, 1));
    open([scan('a'), ...others]);
    expect(await screen.findByText(/ne peut recevoir que 2 documents/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /^Découper/ }) as HTMLButtonElement).disabled).toBe(true);
});

it('un découpage qui échoue garde la fenêtre ouverte et le scan intact', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    fixture.split.mockRejectedValue(new Error('mémoire pleine'));
    const { onSplit } = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Découper en 3 documents' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(onSplit).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Découper en 3 documents' }) as HTMLButtonElement).disabled).toBe(false);
});

it('dans la liste : « Découper » n’est proposé que pour un scan de plusieurs pages, et pas une fois le rangement commencé', () => {
    const props = { onMove: vi.fn(), onRemove: vi.fn(), onSplit: vi.fn(), onClear: vi.fn() };
    const scans = [scan('a', 1), scan('b', 4)];
    const { rerender } = render(<ScanSeriesList scans={scans} locked={false} {...props} />);
    expect(screen.queryByRole('button', { name: 'Découper le scan 1 en documents' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Découper le scan 2 en documents' }) as HTMLButtonElement).disabled).toBe(false);
    rerender(<ScanSeriesList scans={scans} locked {...props} />);
    expect((screen.getByRole('button', { name: 'Découper le scan 2 en documents' }) as HTMLButtonElement).disabled).toBe(true);
});

it('dans la liste : le découpage confirmé remplace le scan et ferme la fenêtre ; un scan issu d’un découpage le dit', async () => {
    fixture.analyze.mockResolvedValue(pagesOfEight());
    fixture.split.mockImplementation(async (_blob: Blob, _dpi: number, documents: number[][]) => documents.map(() => new Uint8Array(10)));
    const onSplit = vi.fn();
    render(<ScanSeriesList scans={[scan('a'), { ...scan('b', 2), split: true }]} locked={false} onMove={vi.fn()} onRemove={vi.fn()}
        onSplit={onSplit} onClear={vi.fn()} />);
    expect(screen.getByText('Issu d’un découpage')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Découper le scan 1 en documents' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Découper en 3 documents' }));
    await waitFor(() => expect(onSplit).toHaveBeenCalledTimes(1));
    expect(onSplit.mock.calls[0]![0]).toBe('a');
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Découper le scan en documents' })).toBeNull());
});
