import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les pièges relevés par l'analyse d'usage : le premier fichier est le maître, un fichier déposé par erreur s'écarte, la relecture se lit en clair.
const DOC = '11111111-1111-4111-8111-111111111111', VERSION = '22222222-2222-4222-8222-222222222222';
const TYPE = '33333333-3333-4333-8333-333333333333', NODE = '44444444-4444-4444-8444-444444444444';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { institutionId: '97571d20-3f49-497e-a185-dac22208eb3f' } } as unknown, demo: false, codification: null, digitization: null,
    classification: { nodes: vi.fn() },
    records: { versions: vi.fn(), files: vi.fn(), lifecycle: vi.fn(), command: vi.fn(), documentTypes: vi.fn(), uploadContent: vi.fn(), ingestion: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => true, canAnywhere: () => false, platform: () => false }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: '97571d20-3f49-497e-a185-dac22208eb3f', departmentId: null } }) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn(), usePath: () => '/app/documents' }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => <span>Archives nationales</span>, DocumentName: () => null, DossierName: () => <span>DOS-1 · Marchés</span> }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
import { VersionsPanel } from '../../src/ui/RecordFiles';

const version = { id: VERSION, documentId: DOC, number: 1, state: 'BROUILLON', sealed: false, comment: null, sealedHash: null };
const lifecycle = { businessStatus: 'BROUILLON', archivalStatus: 'BROUILLON', destroyed: false, version: { id: VERSION, number: 1, sealed: false },
    files: 1, validatedFiles: 0, validatedMasters: 0, sealBlockers: ['VALIDATED_CONTENT_REQUIRED'], closeBlockers: ['DOCUMENT_UNSEALED'] };
const file = (id: string, more: Record<string, unknown> = {}) => ({ id, versionId: VERSION, originalFilename: id + '.pdf', mediaType: 'application/pdf', role: 'PIECE_JOINTE', size: 10,
    state: 'QUARANTINED', scanStatus: 'CLEAN', master: false, validatedAt: null, ...more });

beforeEach(() => {
    fixture.epoch += 1;
    fixture.records.versions.mockReset().mockResolvedValue([version]);
    fixture.records.lifecycle.mockReset().mockResolvedValue(lifecycle);
    fixture.records.files.mockReset().mockResolvedValue([file('erreur')]);
    fixture.records.command.mockReset().mockResolvedValue({});
    fixture.records.documentTypes.mockReset().mockResolvedValue([{ id: TYPE, code: 'ACTE', label: 'Acte administratif' }]);
    fixture.classification.nodes.mockReset().mockResolvedValue([{ id: NODE, code: 'A1', libelle: 'Gouvernance', statut: 'ACTIF', institutionId: null }]);
});

it('les fichiers de la version courante sont déjà dépliés ; un fichier sain et neuf se lit « À valider », pas « En quarantaine »', async () => {
    render(<VersionsPanel documentId={DOC} />);
    expect(await screen.findByText('erreur.pdf')).toBeTruthy();                // sans avoir cliqué sur « Voir les fichiers »
    expect(screen.getByText('À valider')).toBeTruthy();
    expect(screen.queryByText('En quarantaine')).toBeNull();
    expect(screen.queryByText('Validation requise')).toBeNull();
    // les colonnes d'archiviste sont repliées ; le dépliant se referme et se rouvre
    expect(screen.queryByRole('columnheader', { name: 'Intégrité' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vérifier l’intégrité' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les fichiers' }));
    expect(screen.queryByText('erreur.pdf')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les fichiers' }));
    expect(await screen.findByText('erreur.pdf')).toBeTruthy();
});

it('un fichier encore en analyse ne se dit pas « À valider » : l’état de l’analyse se lit à côté', async () => {
    fixture.records.files.mockResolvedValue([file('neuf', { state: 'PENDING_SCAN', scanStatus: 'PENDING_SCAN' })]);
    render(<VersionsPanel documentId={DOC} />);
    expect(await screen.findByText('neuf.pdf')).toBeTruthy();
    expect(screen.queryByText('À valider')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Valider le fichier' })).toBeNull();
});

it('un fichier non validé s’écarte avec un motif, et les étapes sont relues', async () => {
    render(<VersionsPanel documentId={DOC} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Écarter' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: /Écarter/ }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);                                   // pas sans motif
    fireEvent.change(within(dialog).getByLabelText('Motif'), { target: { value: '  Mauvais fichier ' } });
    const before = fixture.records.lifecycle.mock.calls.length;
    fireEvent.click(confirm);
    await waitFor(() => expect(fixture.records.command).toHaveBeenCalledWith('/files/erreur/reject', { reason: 'Mauvais fichier' }, expect.any(String)));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(fixture.records.lifecycle.mock.calls.length).toBeGreaterThan(before));
});

it('valider un fichier relit aussi les étapes : le bouton « Sceller » suit sans recharger la page', async () => {
    render(<VersionsPanel documentId={DOC} />);
    const before = fixture.records.lifecycle.mock.calls.length;
    fireEvent.click(await screen.findByRole('button', { name: 'Valider le fichier' }));
    await waitFor(() => expect(fixture.records.lifecycle.mock.calls.length).toBeGreaterThan(before));
});

it('un fichier validé ou écarté ne se propose plus à écarter', async () => {
    fixture.records.files.mockResolvedValue([file('valide', { state: 'VALIDE', validatedAt: '2026-12-04T10:00:00Z' }), file('ecarte', { state: 'REJETE' })]);
    render(<VersionsPanel documentId={DOC} />);
    expect(await screen.findByText('Écarté')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Écarter' })).toBeNull();
});
