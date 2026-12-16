import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ContentHit, Me } from '../../src/core/types';

const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: null as Me | null,
    scope: { institutionId: '42345678-1234-4234-8234-123456789012' },
    search: { search: vi.fn(), content: vi.fn(), status: vi.fn(), reindexStatus: vi.fn() },
    records: { versions: vi.fn(), files: vi.fn() },
    heritage: { assets: vi.fn() },
    api: { list: vi.fn() },
    classification: { nodes: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/ui/Vocabularies', () => ({ KeywordFilter: () => null }));
vi.mock('../../src/ui/PersistentDocumentLookup', () => ({ PersistentDocumentLookup: () => null }));
vi.mock('../../src/ui/FileContentDialog', () => ({
    FileContentDialog: (props: { file: { id: string }; ocrFocus?: unknown }) =>
        <div data-testid="file-dialog">{props.file.id}|{JSON.stringify(props.ocrFocus ?? null)}</div>
}));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('../../src/ui/navigation', () => ({ navigate }));
import { SearchPage } from '../../src/pages/Search';

const reader = (...permissions: string[]): Me => ({
    user: { status: 'ACTIF', accountType: 'USER' },
    grants: permissions.map(permission => ({ permission, scope: 'NATIONAL', institutionId: null, expiresAt: null }))
} as unknown as Me);

const REGISTER: ContentHit = {
    documentId: 'doc-9f2c', titre: 'Registre foncier de Conakry', reference: 'DOC-2024-17', score: 4.2, pagesTrouvees: 7,
    passages: [{
        page: 2, fichierId: 'file-1', resultatId: 'res-1', verifie: true, lignesEnPlus: 2,
        lignes: [{ ligne: 2, ligneFin: null, segments: [{ texte: 'Signé par ', trouve: false }, { texte: 'Mamadou Diallo', trouve: true }] }]
    }, {
        page: null, fichierId: 'file-1', resultatId: 'res-2', verifie: false, lignesEnPlus: 0,
        lignes: [{ ligne: null, ligneFin: null, segments: [{ texte: 'Le dossier de ', trouve: false }, { texte: 'Diallo', trouve: true }] }]
    }],
    emplacements: [{
        archiveId: 'arch-77aa', cote: 'REG-1', intitule: 'Registre foncier papier', lien: 'DIRECT', etat: 'SORTIE',
        habituel: { chemin: ['Site central', 'Salle 3'], unite: 'RAY-B', typeUnite: 'RAYONNAGE' },
        actuel: { chemin: ['Salle de lecture'], unite: 'TAB-1', typeUnite: 'TABLE' },
        sortiLe: '2026-12-01T00:00:00Z', retourPrevu: '2026-12-24T00:00:00Z', verifieLe: '2026-11-02T00:00:00Z', resultatVerification: 'PRESENT'
    }],
    emplacementsMasques: 1
};

const page = (hits: ContentHit[], hasMore = false) => ({ hits, page: 0, size: 10, hasMore });

const find = async (words: string) => {
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'CONTENT' } });
    fireEvent.change(screen.getByLabelText('Rechercher'), { target: { value: words } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
    await waitFor(() => expect(fixture.search.content).toHaveBeenCalled());
};

beforeEach(() => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ');
    fixture.search.search.mockReset().mockResolvedValue({ hits: [], page: 0, size: 20, hasMore: false });
    fixture.search.content.mockReset().mockResolvedValue(page([REGISTER]));
    fixture.search.status.mockResolvedValue({ status: 'OK', indexes: [] });
    fixture.records.versions.mockReset().mockResolvedValue([{ id: 'v1', number: 1 }, { id: 'v2', number: 2 }]);
    fixture.records.files.mockReset().mockResolvedValue([
        { id: 'file-1', versionId: 'v2', originalFilename: 'registre.pdf', mediaType: 'application/pdf', size: 10, state: 'VALIDE', validatedAt: '2026-01-01T00:00:00Z' }]);
    fixture.heritage.assets.mockReset();
    fixture.api.list.mockResolvedValue({ items: [] });
    fixture.classification.nodes.mockResolvedValue([]);
    navigate.mockReset();
});
afterEach(cleanup);

it('l’option « Dans le texte des documents » ne se propose qu’à qui peut lire le texte', () => {
    fixture.me = reader('SEARCH_READ');
    render(<SearchPage/>);
    expect(screen.queryByRole('option', { name: 'Dans le texte des documents' })).toBeNull();
    cleanup();
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ');
    render(<SearchPage/>);
    expect(screen.getByRole('option', { name: 'Dans le texte des documents' })).toBeTruthy();
});

it('cherche dans le texte, pas dans les fiches, et la tolérance part avec la demande', async () => {
    render(<SearchPage/>);
    await find('"Mamadou Diallo"');
    expect(fixture.search.search).not.toHaveBeenCalled();
    expect(fixture.search.content.mock.lastCall![0]).toBe('"Mamadou Diallo"');
    expect(fixture.search.content.mock.lastCall![1]).toBe(0);
    expect(fixture.search.content.mock.lastCall![4]).toMatchObject({ verifiedOnly: false, tolerant: false });

    fireEvent.click(screen.getByLabelText('Tolérer les erreurs de lecture'));
    await waitFor(() => expect(fixture.search.content.mock.lastCall![4]).toMatchObject({ tolerant: true }));
});

it('chaque document montre ses pages et ses lignes, mots surlignés, puis où est le papier', async () => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ', 'DOCUMENT_READ', 'FILE_CONTENT_DOWNLOAD');
    render(<SearchPage/>);
    await find('Diallo');
    expect(await screen.findByText('Registre foncier de Conakry')).toBeTruthy();
    expect(screen.getByText('Référence : DOC-2024-17')).toBeTruthy();
    expect(screen.getByText('Trouvé sur 7 pages')).toBeTruthy();

    const secondPage = screen.getByRole('region', { name: 'Page 2' });
    expect(within(secondPage).getByText('ligne 2')).toBeTruthy();
    expect(within(secondPage).getByText('Mamadou Diallo').tagName).toBe('MARK');
    expect(within(secondPage).getByText('+ 2 autres lignes sur cette page')).toBeTruthy();

    // un texte que le système ne découpe pas en pages : ni page ni ligne inventées, et le texte non vérifié est signalé
    const unpaged = screen.getByRole('region', { name: 'Page non repérée' });
    expect(within(unpaged).getByText('Texte non vérifié')).toBeTruthy();
    expect(within(unpaged).queryByText(/^ligne/)).toBeNull();
    expect(within(unpaged).getByRole('button', { name: 'Ouvrir le fichier' })).toBeTruthy();

    const places = screen.getByRole('region', { name: 'Où est le papier' });
    expect(within(places).getByText('Site central › Salle 3 · RAY-B')).toBeTruthy();
    expect(within(places).getByText('Sortie de réserve')).toBeTruthy();
    expect(within(places).getByText('En ce moment : Salle de lecture · TAB-1')).toBeTruthy();
    expect(within(places).getByText(/^Retour prévu le .*2026$/)).toBeTruthy();
    expect(within(places).getByText('REG-1')).toBeTruthy();
    expect(within(places).getByText('Archive reliée au document')).toBeTruthy();
    expect(within(places).getByText(/^Présence vérifiée le .*2026$/)).toBeTruthy();
    expect(within(places).getByText(/^Une autre archive physique existe pour ce document/)).toBeTruthy();
    // jamais un identifiant à l'écran
    for (const id of ['doc-9f2c', 'arch-77aa', 'res-1', 'file-1']) expect(document.body.textContent).not.toContain(id);
});

it('une archive qui contient seulement le dossier ne promet pas la boîte exacte', async () => {
    fixture.search.content.mockResolvedValue(page([{
        ...REGISTER, emplacementsMasques: 0,
        emplacements: [{ ...REGISTER.emplacements[0]!, lien: 'DOSSIER', etat: 'EN_PLACE', actuel: null }]
    }]));
    render(<SearchPage/>);
    await find('Diallo');
    expect(await screen.findByText('La boîte exacte n’est pas connue.')).toBeTruthy();
    expect(screen.getByText('À son emplacement habituel')).toBeTruthy();
});

it('sans archive reliée, le système le dit au lieu de se taire', async () => {
    fixture.search.content.mockResolvedValue(page([{ ...REGISTER, emplacements: [], emplacementsMasques: 0 }]));
    render(<SearchPage/>);
    await find('Diallo');
    expect(await screen.findByText(/Aucune archive physique n’est reliée à ce document/)).toBeTruthy();
});

it('« Voir la page » ouvre le fichier à la page trouvée, avec les mots cherchés sans guillemets', async () => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ', 'DOCUMENT_READ', 'FILE_CONTENT_DOWNLOAD');
    render(<SearchPage/>);
    await find('"Mamadou Diallo"');
    const secondPage = await screen.findByRole('region', { name: 'Page 2' });
    fireEvent.click(within(secondPage).getByRole('button', { name: 'Voir la page' }));

    const dialog = await screen.findByTestId('file-dialog');
    expect(fixture.records.versions).toHaveBeenCalledWith('doc-9f2c', expect.anything());
    expect(fixture.records.files).toHaveBeenCalledWith('v2', expect.anything());   // la dernière version
    expect(dialog.textContent).toBe('file-1|' + JSON.stringify({ resultId: 'res-1', page: 2, query: 'Mamadou Diallo' }));
});

it('un texte non vérifié ouvre la page en le signalant, un texte sans page ouvre le fichier sans cible', async () => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ', 'DOCUMENT_READ', 'FILE_CONTENT_DOWNLOAD');
    render(<SearchPage/>);
    await find('Diallo');
    const unpaged = await screen.findByRole('region', { name: 'Page non repérée' });
    fireEvent.click(within(unpaged).getByRole('button', { name: 'Ouvrir le fichier' }));
    expect((await screen.findByTestId('file-dialog')).textContent).toBe('file-1|null');
});

it('sans le droit d’ouvrir les fichiers, le bouton n’est pas proposé', async () => {
    render(<SearchPage/>);
    await find('Diallo');
    await screen.findByText('Registre foncier de Conakry');
    expect(screen.queryByRole('button', { name: 'Voir la page' })).toBeNull();
});

it('un fichier remplacé par une version plus récente est dit, sans cul-de-sac', async () => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ', 'DOCUMENT_READ', 'FILE_CONTENT_DOWNLOAD');
    fixture.records.files.mockResolvedValue([]);
    render(<SearchPage/>);
    await find('Diallo');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Page 2' })).getByRole('button', { name: 'Voir la page' }));
    expect(await screen.findByText(/Ce fichier ne peut pas être affiché/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la notice' }));
    expect(navigate).toHaveBeenCalledWith('/app/documents/doc-9f2c');
});

it('un fichier pas encore validé est dit tel quel, pas confondu avec un fichier remplacé', async () => {
    fixture.me = reader('SEARCH_READ', 'DIGITIZATION_READ', 'DOCUMENT_READ', 'FILE_CONTENT_DOWNLOAD');
    fixture.records.files.mockResolvedValue([
        { id: 'file-1', versionId: 'v2', originalFilename: 'registre.pdf', mediaType: 'application/pdf', size: 10, state: 'QUARANTINED', validatedAt: null }]);
    render(<SearchPage/>);
    await find('Diallo');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Page 2' })).getByRole('button', { name: 'Voir la page' }));
    expect(await screen.findByText(/Ce fichier n’est pas encore validé/)).toBeTruthy();
    expect(screen.queryByText(/Ce fichier ne peut pas être affiché/)).toBeNull();
});

it('sans résultat, l’écran explique quoi essayer', async () => {
    fixture.search.content.mockResolvedValue(page([]));
    render(<SearchPage/>);
    await find('Inconnu');
    expect(await screen.findByText('Aucun passage trouvé')).toBeTruthy();
    expect(screen.getByText(/Tolérer les erreurs de lecture/, { selector: '.empty-state p, p, div' })).toBeTruthy();
});

it('la page suivante se demande quand le serveur en annonce une', async () => {
    fixture.search.content.mockResolvedValue(page([REGISTER], true));
    render(<SearchPage/>);
    await find('Diallo');
    await screen.findByText('Registre foncier de Conakry');
    fireEvent.click(screen.getByRole('button', { name: 'Suivante' }));
    await waitFor(() => expect(fixture.search.content.mock.lastCall![1]).toBe(1));
});

it('revenir aux fiches relance la recherche ordinaire, sans le filtre de tolérance', async () => {
    render(<SearchPage/>);
    await find('Diallo');
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'DOCUMENT' } });
    await waitFor(() => expect(fixture.search.search).toHaveBeenCalled());
    expect(screen.queryByLabelText('Tolérer les erreurs de lecture')).toBeNull();
});
