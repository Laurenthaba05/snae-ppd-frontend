import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Dossier, RecordDocument } from '../../src/core/types';

const DOS = '55555555-5555-4555-8555-555555555555';
const PARENT = '66666666-6666-4666-8666-666666666666';
const CHILD = '88888888-8888-4888-8888-888888888888';
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn() }));
const added = vi.hoisted(() => ({ into: null as unknown }));
const session = vi.hoisted(() => ({ epoch: 1, records: null as unknown }));
vi.mock('../../src/auth/session', () => ({ useSession: () => session }));
vi.mock('../../src/ui/AddDocumentDialog', () => ({
    AddDocumentDialog: ({ into, onClose, onChanged }: { into: unknown; onClose: () => void; onChanged: () => void }) => {
        added.into = into;
        return <div role="dialog"><button type="button" onClick={onChanged}>créé</button><button type="button" onClick={onClose}>fermer</button></div>;
    }
}));
vi.mock('../../src/ui/RecordInfo', () => ({ DossierProfilePanel: () => <p>profil</p> }));
import { DossierContents, type DossierReader } from '../../src/ui/DossierContents';
import { DossierOverview } from '../../src/ui/DossierOverview';
import { navigate } from '../../src/ui/navigation';

const dossier = (over: Partial<Dossier> = {}) => ({ id: DOS, reference: 'DOS-1', institutionId: 'i1', departmentId: 'd1', title: 'Appels d’offres',
    businessStatus: 'ACTIF', archivalStatus: 'ACTIF', confidentiality: 'INTERNE', openedOn: '2026-01-01', closedOn: null, parentId: null, level: 1, ...over }) as Dossier;
const document = (n: number | string) => ({ id: 'doc-' + n, reference: 'DOC-' + n, title: 'Pièce ' + n, archivalStatus: 'ACTIF' }) as unknown as RecordDocument;
const volumetry = (over: Record<string, number> = {}) => ({ subDossiers: 0, directSubDossiers: 0, documents: 0, directDocuments: 0,
    destroyedDocuments: 0, computedStartDate: null, computedEndDate: null, totalBytes: 0, ...over });
const reader = {
    dossier: vi.fn<DossierReader['dossier']>(), dossierChildren: vi.fn<DossierReader['dossierChildren']>(),
    dossierDocuments: vi.fn<DossierReader['dossierDocuments']>(), dossierVolumetry: vi.fn<DossierReader['dossierVolumetry']>(),
};
const page = (items: RecordDocument[], hasMore = false, number = 0) => ({ items, page: number, size: 20, hasMore });
const show = (d = dossier(), over: { mayAddDocument?: boolean; mayAddFolder?: boolean } = {}) => {
    const actions = { onAddDocument: vi.fn(), onCreateFolder: vi.fn() };
    const view = render(<DossierContents dossier={d} reader={reader} session={1} mayAddDocument mayAddFolder {...over} {...actions} />);
    return { ...actions, view };
};

beforeEach(() => {
    for (const fn of Object.values(reader)) fn.mockReset();
    reader.dossierChildren.mockResolvedValue([]);
    reader.dossierDocuments.mockResolvedValue(page([]));
    reader.dossierVolumetry.mockResolvedValue(volumetry());
    session.records = reader;
    vi.mocked(navigate).mockReset();
});

it('un dossier vide dit quoi faire et propose les deux gestes, une seule fois', async () => {
    const { onAddDocument, onCreateFolder } = show();
    expect(await screen.findByText('Ce dossier est vide')).toBeTruthy();
    expect(screen.getByText(/ou créez un sous-dossier/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un document' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer un sous-dossier' }));
    expect(onAddDocument).toHaveBeenCalledOnce();
    expect(onCreateFolder).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Suivante' })).toBeNull();
});

it('un dossier clos ne propose rien à ajouter et le dit', async () => {
    show(dossier({ businessStatus: 'CLOS' }));
    expect(await screen.findByText('Il est clos : on n’y ajoute plus rien.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ajouter|Créer/ })).toBeNull();
});

it('au dernier niveau on ne crée plus de sous-dossier ; sans droit, aucun bouton', async () => {
    const { view } = show(dossier({ level: 8 }));
    expect(await screen.findByText('Ajoutez-y un document.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Créer un sous-dossier' })).toBeNull();
    view.unmount();
    show(dossier(), { mayAddDocument: false, mayAddFolder: false });
    expect(await screen.findByText('Rien à afficher pour le moment.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ajouter|Créer/ })).toBeNull();
});

it('le contenu montre l’emplacement, les sous-dossiers avec leur nombre d’éléments, qui se déplient, puis les documents', async () => {
    reader.dossier.mockResolvedValue(dossier({ id: PARENT, title: 'Marchés publics' }));
    reader.dossierChildren.mockImplementation(async id => id === DOS ? [dossier({ id: CHILD, reference: 'DOS-1-A', title: 'Soumissions', level: 2 })] : []);
    reader.dossierDocuments.mockImplementation(async id => page(id === DOS ? [document(1)] : [document(2)]));
    reader.dossierVolumetry.mockImplementation(async id => id === CHILD ? volumetry({ directDocuments: 6, documents: 6 })
        : volumetry({ subDossiers: 1, directSubDossiers: 1, documents: 7, directDocuments: 1, totalBytes: 2048 }));
    show(dossier({ parentId: PARENT, level: 2 }));
    const panel = screen.getByRole('region', { name: 'Contenu du dossier' });
    expect(await within(panel).findByRole('button', { name: 'Marchés publics' })).toBeTruthy();
    expect(await within(panel).findByText('7 documents dans 1 sous-dossier')).toBeTruthy();
    expect(await within(panel).findByText('6 documents')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: /Pièce 1 DOC-1/ })).toBeTruthy();
    expect(within(panel).queryByText('Pièce 2')).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Déplier DOS-1-A' }));
    expect(await within(panel).findByText('Pièce 2')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Replier DOS-1-A' }));
    expect(within(panel).queryByText('Pièce 2')).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: /Soumissions DOS-1-A/ }));
    expect(navigate).toHaveBeenCalledWith('/app/dossiers/' + CHILD);
    expect(panel.textContent).not.toContain(PARENT);
    expect(panel.textContent).not.toContain(CHILD);
});

it('un dossier parent illisible laisse le chemin commencer par des points de suspension', async () => {
    reader.dossier.mockRejectedValue(new Error('refusé'));
    show(dossier({ parentId: PARENT, level: 2 }));
    const path = await screen.findByRole('navigation', { name: 'Emplacement du dossier' });
    await screen.findByText('…');
    expect(path.textContent).toContain('Appels d’offres');
});

it('parcourt les documents après les vingt premiers et revient à la première page pour un autre dossier', async () => {
    reader.dossierDocuments.mockImplementation(async (_id, { page: n }) =>
        page(n === 0 ? Array.from({ length: 20 }, (_, i) => document(i + 1)) : [document(21)], n === 0, n));
    const { view } = show();
    await screen.findByText('Pièce 20');
    fireEvent.click(screen.getByRole('button', { name: 'Suivante' }));
    await screen.findByText('Pièce 21');
    expect(screen.queryByText('Pièce 20')).toBeNull();
    view.rerender(<DossierContents dossier={dossier({ id: PARENT })} reader={reader} session={1} mayAddDocument mayAddFolder
        onAddDocument={() => {}} onCreateFolder={() => {}} />);
    await screen.findByText('Pièce 20');
    expect(reader.dossierDocuments).toHaveBeenLastCalledWith(PARENT, { page: 0, size: 20 }, expect.any(AbortSignal));
});

it('ajouter un document depuis un dossier l’y range d’avance, et le contenu se relit sans fermer la fenêtre', async () => {
    render(<DossierOverview dossier={dossier()} mayAddDocument mayAddFolder mayEdit onCreateFolder={() => {}} onChanged={() => {}}>
        <p>description</p></DossierOverview>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un document' }));
    expect(added.into).toEqual({ dossierId: DOS, institutionId: 'i1', departmentId: 'd1' });
    reader.dossierDocuments.mockResolvedValue(page([document(9)]));
    fireEvent.click(screen.getByRole('button', { name: 'créé' }));
    expect(await screen.findByText('Pièce 9')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
});
