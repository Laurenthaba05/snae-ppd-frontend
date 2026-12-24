import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { RecordDocument } from '../../src/core/types';

const INST = '10000000-0000-4000-8000-000000000001';
const DOC = '20000000-0000-4000-8000-000000000001';
const STAFF = '30000000-0000-4000-8000-000000000001';
const HIRING = '30000000-0000-4000-8000-000000000002';

const f = vi.hoisted(() => ({
    epoch: 1, demo: false, scope: { institutionId: null as string | null, departmentId: null },
    me: { user: { status: 'ACTIF', accountType: 'USER' }, grants: [] as Array<Record<string, unknown>> },
    records: { transport: { request: vi.fn() } },
    search: { search: vi.fn(), status: vi.fn(), reindexStatus: vi.fn() }, vocabulary: null
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => f }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: f.scope }) }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('../../src/ui/navigation', () => ({ navigate }));
import { SearchPage } from '../../src/pages/Search';
import { DocumentFunctionRow } from '../../src/ui/DocumentFunctions';
import { FunctionSearch } from '../../src/ui/FunctionSearch';

const doc = { id: DOC, institutionId: INST, versionLock: 1 } as unknown as RecordDocument;
const view = (id: string, name: string, parentId: string | null) => ({ id, version: 0, input: { name, parentId, code: name } });
const covered = { id: HIRING, code: 'F-REC', name: 'Recrutement', path: ['Gestion du personnel'], viaTitle: 'Personnel', viaLevel: 'SERIE' };
const found = { id: DOC, reference: 'DOC-1', title: 'Contrat d’embauche', businessStatus: 'CLOS', viaTitle: 'Contrats', viaLevel: 'PIECE' };
const server = async (path: string) => {
    if (path.includes('/archives/documents/')) return [covered];
    if (path.includes('/documents?page=')) return { items: [found], page: 0, size: 20, hasMore: false };
    return [view(HIRING, 'Recrutement', STAFF), view(STAFF, 'Gestion du personnel', null)];
};
const grant = (...permissions: string[]) => {
    f.me.grants = permissions.map(permission => ({ permission, scope: 'INSTITUTION', institutionId: INST, expiresAt: null }));
};

beforeEach(() => {
    vi.clearAllMocks(); f.epoch++; f.scope.institutionId = null;
    grant('ARCHIVAL_DESCRIPTION_READ');
    f.records.transport.request.mockImplementation(server);
    f.search.status.mockResolvedValue({ status: 'OK', code: null, indexes: [], checkedAt: '2026-12-24T10:00:00Z' });
    f.search.reindexStatus.mockResolvedValue({ run: null });
    window.history.replaceState({}, '', '/app/recherche');
});

it('la fiche dit la mission du document, d’où elle vient, et mène aux autres documents', async () => {
    render(<dl><DocumentFunctionRow document={doc} /></dl>);
    expect(await screen.findByText('Gestion du personnel › Recrutement')).toBeTruthy();
    expect(screen.getByText('d’après la série « Personnel »')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les documents' }));
    expect(navigate).toHaveBeenCalledWith(`/app/recherche?fonction=${HIRING}&institution=${INST}`);
});

it('la fiche ne demande rien sans le droit de lire les descriptions', () => {
    grant('DOCUMENT_READ');
    render(<dl><DocumentFunctionRow document={doc} /></dl>);
    expect(screen.queryByText('Fonction')).toBeNull();
    expect(f.records.transport.request).not.toHaveBeenCalled();
});

it('la recherche par fonction nomme les missions avec leurs mères et liste les documents', async () => {
    render(<FunctionSearch institution={INST} initial={null} />);
    expect(await screen.findByRole('option', { name: 'Gestion du personnel › Recrutement' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: HIRING } });
    fireEvent.click(await screen.findByRole('button', { name: 'Contrat d’embauche' }));
    expect(screen.getByText('d’après la pièce « Contrats »')).toBeTruthy();
    expect(navigate).toHaveBeenCalledWith('/app/documents/' + DOC);
});

it('la recherche demande une institution, puis le droit de lire ses fonds', () => {
    const { rerender } = render(<FunctionSearch institution={null} initial={null} />);
    expect(screen.getByText(/Sélectionnez une institution/)).toBeTruthy();
    grant('DOCUMENT_READ');
    rerender(<FunctionSearch institution={INST} initial={null} />);
    expect(screen.getByText(/habilitation de lecture des fonds/)).toBeTruthy();
    expect(f.records.transport.request).not.toHaveBeenCalled();
});

it('le lien d’une fiche ouvre la recherche directement sur la fonction de son institution', async () => {
    window.history.replaceState({}, '', `/app/recherche?fonction=${HIRING}&institution=${INST}`);
    render(<SearchPage />);
    expect(await screen.findByRole('button', { name: 'Contrat d’embauche' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Rechercher' })).toBeNull();
    await waitFor(() => expect(f.search.status).toHaveBeenCalled());
    expect(f.search.search).not.toHaveBeenCalled();
});
