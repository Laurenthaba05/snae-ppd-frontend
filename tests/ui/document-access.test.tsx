import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/core/http';
import type { RecordDocument } from '../../src/core/types';

// L'onglet « Accès & diffusion » : le verdict vient du serveur, les conditions l'expliquent, et la page à occulter
// n'est lue (donc journalisée) qu'à l'ouverture de sa rubrique.
const DOC = '33333333-3333-4333-8333-333333333333';
const FILE = '44444444-4444-4444-8444-444444444444';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { id: 'u1' } } as unknown, allowed: new Set<string>(),
    rights: {
        sources: vi.fn(), documentStatuses: vi.fn(), documentRestrictions: vi.fn(), documentCommunicability: vi.fn(),
        redactionPages: vi.fn(), redactionZones: vi.fn(), command: vi.fn()
    },
    publication: { documentPublications: vi.fn(), licences: vi.fn(), command: vi.fn() },
    records: { fileDerivative: vi.fn() },
    seen: vi.fn()
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: null, departmentId: null } }) }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {} }) }));
vi.mock('../../src/ui/RecordFiles', () => ({ useDocumentFiles: () => ({ files: [], loading: false }) }));
vi.mock('../../src/api/publicDocuments', () => ({ PublicDocumentsApi: class { document(id: string) { return fixture.seen(id); } } }));
import { DocumentAccess } from '../../src/ui/DocumentAccess';

const record = (over: Partial<RecordDocument> = {}) => ({
    id: DOC, versionLock: 1, institutionId: 'i-1', departmentId: null, confidentiality: 'INTERNE', personalData: 'A_EVALUER',
    sensitiveData: false, destroyed: false, ...over
}) as RecordDocument;
const show = (over: Partial<RecordDocument> = {}, props: { institutionId?: string; readsRights?: boolean } = {}) => render(
    <DocumentAccess document={record(over)} institutionId={'institutionId' in props ? props.institutionId : 'i-1'}
        readsRights={props.readsRights ?? true} readsPublications onPublished={() => {}}/>);
const hidden = () => Promise.reject(new ApiError(404, 'PUBLIC_DOCUMENT_UNAVAILABLE', 'Indisponible.'));
const fold = (title: string) => screen.getByText(title, { selector: 'summary span' }).closest('details')!;

beforeEach(() => {
    fixture.epoch += 1;
    fixture.allowed = new Set(['PUBLICATION_MANAGE', 'RIGHTS_RESTRICTION_MANAGE']);
    fixture.seen.mockReset().mockImplementation(hidden);
    fixture.rights.sources.mockReset().mockResolvedValue([]);
    fixture.rights.documentStatuses.mockReset().mockResolvedValue([]);
    fixture.rights.documentRestrictions.mockReset().mockResolvedValue([]);
    fixture.rights.documentCommunicability.mockReset().mockResolvedValue({
        current: null, suggestions: [], personalData: 'A_EVALUER', sensitiveData: false });
    fixture.rights.redactionPages.mockReset().mockResolvedValue([{ number: 1, images: 1, fileId: FILE, fileName: 'p1.tif', zones: 0 }]);
    fixture.rights.redactionZones.mockReset().mockResolvedValue([]);
    fixture.publication.documentPublications.mockReset().mockResolvedValue([]);
    fixture.publication.licences.mockReset().mockResolvedValue([]);
    fixture.records.fileDerivative.mockReset().mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
});

it('quand le serveur ne montre pas le document, l’écran le dit et nomme ce qui manque', async () => {
    show();
    expect(await screen.findByText('Le public ne voit pas ce document')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Conditions de visibilité publique' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(5));
    expect(list.textContent).toContain('Aucun fichier publié pour le public');
    expect(list.textContent).toContain('Confidentialité : interne');
    expect(list.textContent).toContain('Données personnelles : à évaluer');
    expect(list.textContent).toContain('Aucune restriction d’accès en cours');
    expect(screen.getByRole('button', { name: 'Publier un fichier' })).toBeTruthy();
    expect(fixture.seen).toHaveBeenCalledWith(DOC);
});

it('quand le serveur le montre, l’écran le dit', async () => {
    fixture.seen.mockReset().mockResolvedValue({ document: {}, files: [] });
    show({ confidentiality: 'PUBLIC', personalData: 'AUCUNE' });
    expect(await screen.findByText('Le public voit ce document')).toBeTruthy();
});

it('une panne n’est pas présentée comme une réponse négative', async () => {
    fixture.seen.mockReset().mockRejectedValue(new ApiError(429, 'PUBLIC_DOCUMENT_UNAVAILABLE', 'Trop de consultations.'));
    show();
    expect(await screen.findByText('La visibilité publique n’a pas pu être vérifiée')).toBeTruthy();
    expect(screen.queryByText('Le public ne voit pas ce document')).toBeNull();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
});

it('chaque rubrique dit son état sans être ouverte', async () => {
    fixture.rights.documentRestrictions.mockResolvedValue([
        { id: 'r1', niveau: 'SECRET', statut: 'ACTIF', motif: 'Défense', dateDebut: '2026-01-01T00:00:00Z' }]);
    show();
    await waitFor(() => expect(fold('Restrictions d’accès').textContent).toContain('1 en cours'));
    expect(fold('Publications').textContent).toContain('aucune en cours');
    expect(fold('Délai de communicabilité').textContent).toContain('aucun délai appliqué');
    expect(fold('Occultation de zones').textContent).toContain('aucune zone');
    expect(fold('Statuts juridiques et droits d’auteur').textContent).toContain('aucun statut');
});

it('la page à occulter n’est lue qu’à l’ouverture de sa rubrique', async () => {
    show();
    await waitFor(() => expect(fold('Occultation de zones').textContent).toContain('aucune zone'));
    expect(fixture.records.fileDerivative).not.toHaveBeenCalled();
    const details = fold('Occultation de zones');
    details.open = true;
    fireEvent(details, new Event('toggle'));
    await waitFor(() => expect(fixture.records.fileDerivative).toHaveBeenCalledWith(FILE, 'consultation', expect.anything(), 1));
});

it('sans institution ni droit de lecture, les rubriques concernées ne sont pas proposées', async () => {
    const first = show({}, { institutionId: undefined });
    await screen.findByText('Le public ne voit pas ce document');
    expect(screen.queryByText('Occultation de zones')).toBeNull();
    expect(screen.getByText('Restrictions d’accès')).toBeTruthy();
    first.unmount();
    fixture.epoch += 1;
    show({}, { readsRights: false });
    await screen.findByText('Le public ne voit pas ce document');
    expect(screen.queryByText('Restrictions d’accès')).toBeNull();
    expect(fixture.rights.documentRestrictions).toHaveBeenCalledTimes(1);
});

it('un document détruit ne propose plus de publier', async () => {
    show({ destroyed: true });
    expect(await screen.findByText('Ce document est détruit.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publier un fichier' })).toBeNull();
});
