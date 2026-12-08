import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Me } from '../../src/core/types';

const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: null as Me | null,
    scope: { institutionId: '42345678-1234-4234-8234-123456789012' },
    search: { search: vi.fn(), status: vi.fn(), reindexStatus: vi.fn() },
    records: { documentTypes: vi.fn(), transport: { request: vi.fn() } },
    heritage: { assets: vi.fn() },
    api: { list: vi.fn() },
    classification: { nodes: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/ui/Vocabularies', () => ({ KeywordFilter: () => null }));
vi.mock('../../src/ui/PersistentDocumentLookup', () => ({ PersistentDocumentLookup: () => null }));
import { SearchPage } from '../../src/pages/Search';

const reader = (...permissions: string[]): Me => ({
    user: { status: 'ACTIF', accountType: 'USER' },
    grants: permissions.map(permission => ({ permission, scope: 'NATIONAL', institutionId: null, expiresAt: null }))
} as unknown as Me);

const find = async (words: string) => {
    fireEvent.change(screen.getByLabelText('Rechercher'), { target: { value: words } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }));
    await waitFor(() => expect(fixture.search.search).toHaveBeenCalled());
};

beforeEach(() => {
    fixture.me = reader('SEARCH_READ');
    fixture.search.search.mockReset().mockResolvedValue({ hits: [], page: 0, size: 20, hasMore: false });
    fixture.search.status.mockResolvedValue({ status: 'OK', indexes: [] });
    fixture.records.documentTypes.mockReset().mockResolvedValue([{ id: 'type-1', code: 'RAP', label: 'Rapport' }]);
    fixture.heritage.assets.mockReset();
    fixture.api.list.mockResolvedValue({ items: [] });
    fixture.classification.nodes.mockResolvedValue([]);
});

it('les filtres choisis et le tri partent avec la recherche', async () => {
    render(<SearchPage/>);
    await find('budget');
    expect(fixture.records.documentTypes).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2024-01-01' } });
    fireEvent.change(await screen.findByLabelText('Type de document'), { target: { value: 'type-1' } });
    fireEvent.change(screen.getByLabelText('Trier'), { target: { value: 'RECENT' } });

    await waitFor(() => expect(fixture.search.search.mock.lastCall![8]).toMatchObject({
        from: '2024-01-01', documentType: 'type-1', sort: 'RECENT'
    }));
    expect(screen.getByText('Avec un type de document, seuls les documents sont cherchés.')).toBeTruthy();
});

it('une période à l’envers est signalée et la recherche ne part pas', async () => {
    render(<SearchPage/>);
    await find('budget');
    fireEvent.click(screen.getByRole('button', { name: 'Filtres' }));
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2024-05-01' } });
    await waitFor(() => expect(fixture.search.search.mock.lastCall![8]).toMatchObject({ from: '2024-05-01' }));
    const calls = fixture.search.search.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2024-01-01' } });

    expect(screen.getByText('La fin de la période doit suivre son début.')).toBeTruthy();
    expect(fixture.search.search.mock.calls.length).toBe(calls);
});

it('chaque résultat montre le passage trouvé, mots surlignés', async () => {
    fixture.search.search.mockResolvedValue({
        page: 0, size: 20, hasMore: false,
        hits: [{
            id: 'doc-1', type: 'DOCUMENT', titre: 'Loi de finances', description: null, score: 1,
            extrait: { origine: 'TEXTE', segments: [{ texte: 'le ', trouve: false }, { texte: 'budget', trouve: true }] }
        }]
    });
    render(<SearchPage/>);
    await find('budget');

    expect((await screen.findByText('budget')).tagName).toBe('MARK');
    expect(screen.getByText('Dans le texte')).toBeTruthy();
});

it('une archive physique garde son emplacement sous l’extrait de sa description', async () => {
    fixture.search.search.mockResolvedValue({
        page: 0, size: 20, hasMore: false,
        hits: [{
            id: 'arc-1', type: 'ARCHIVE_PHYSIQUE', titre: 'Registres', description: 'Salle 3 › RAY-B', score: 1,
            extrait: { origine: 'DESCRIPTION', segments: [{ texte: 'budget', trouve: true }] }
        }]
    });
    render(<SearchPage/>);
    await find('budget');

    expect(await screen.findByText('Salle 3 › RAY-B')).toBeTruthy();
    expect(screen.getByText('Dans la description')).toBeTruthy();
});

it('le patrimoine répond à part, avec ses propres droits', async () => {
    fixture.me = reader('SEARCH_READ', 'HERITAGE_READ');
    fixture.heritage.assets.mockResolvedValue({
        total: 1, items: [{ id: 'bien-1', identifiant: 'PAT-001', intitule: 'Masque ancien' }]
    });
    render(<SearchPage/>);
    await find('masque');

    const link = await screen.findByRole('link', { name: /Masque ancien/ });
    expect(link.getAttribute('href')).toBe('/app/patrimoine?bien=bien-1');
    expect(screen.getByText('Aussi trouvé ailleurs')).toBeTruthy();
});
