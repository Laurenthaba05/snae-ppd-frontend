import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// L'en-tête de la fiche d'un document : une phrase, un seul bouton pour avancer, le fichier à lire. Les fenêtres sont simulées.
const DOC = '11111111-1111-4111-8111-111111111111', VERSION = '22222222-2222-4222-8222-222222222222', FILE = '33333333-3333-4333-8333-333333333333';
const fixture = vi.hoisted(() => ({
    epoch: 1, records: { lifecycle: vi.fn(), files: vi.fn(), command: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/RecordFiles', () => ({
    UploadDialog: ({ defaultRole, onClose }: { defaultRole: string; onClose: () => void }) =>
        <div role="dialog" aria-label="Déposer un fichier" data-role={defaultRole}><button onClick={onClose}>Fermer le dépôt</button></div>
}));
vi.mock('../../src/ui/FinishDialog', () => ({
    FinishDialog: ({ item, onDone }: { item: { documentId: string; versionId: string | null }; onDone: () => void }) =>
        <div role="dialog" aria-label="Terminer le document" data-document={item.documentId} data-version={item.versionId}>
            <button onClick={onDone}>Confirmer</button></div>
}));
vi.mock('../../src/ui/FileContentDialog', () => ({
    FileContentDialog: ({ file, preview }: { file: { originalFilename: string }; preview: boolean }) =>
        <div role="dialog" aria-label={(preview ? 'Consulter ' : 'Télécharger ') + file.originalFilename} />
}));
import { DocumentNextStep } from '../../src/ui/DocumentNextStep';

const doc = { id: DOC, reference: 'DOC-1', title: 'Arrêté 12', createdAt: '2026-12-01T10:00:00Z' } as never;
const lifecycle = (more: Record<string, unknown> = {}) => ({
    businessStatus: 'BROUILLON', archivalStatus: 'BROUILLON', destroyed: false, version: { id: VERSION, number: 1, sealed: false },
    files: 1, validatedFiles: 0, validatedMasters: 0, sealBlockers: ['VALIDATED_CONTENT_REQUIRED'], closeBlockers: ['DOCUMENT_UNSEALED'], ...more });
const file = (more: Record<string, unknown> = {}) => ({ id: FILE, versionId: VERSION, originalFilename: 'arrete.pdf', mediaType: 'application/pdf',
    role: 'MAITRE_CONSERVATION', size: 10, state: 'QUARANTINED', scanStatus: 'CLEAN', master: false, validatedAt: null, ...more });
const rights = { ingest: true, validate: true, finish: true, retention: true };
const props = () => ({ document: doc, rights, canRead: true, goTo: vi.fn(), onFilesChanged: vi.fn(), onFinished: vi.fn() });

beforeEach(() => {
    fixture.epoch += 1;
    fixture.records.lifecycle.mockReset().mockResolvedValue(lifecycle());
    fixture.records.files.mockReset().mockResolvedValue([file()]);
    fixture.records.command.mockReset().mockResolvedValue({});
});

it('sans fichier, le seul bouton propose d’ajouter le fichier, avec le rôle « Maître de conservation »', async () => {
    fixture.records.files.mockResolvedValue([]);
    const p = props();
    render(<DocumentNextStep {...p} />);
    expect(await screen.findByText('Ajoutez le fichier')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un fichier' }));
    expect(screen.getByRole('dialog', { name: 'Déposer un fichier' }).getAttribute('data-role')).toBe('MAITRE_CONSERVATION');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le dépôt' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(p.onFilesChanged).toHaveBeenCalled();                              // les onglets relisent leurs fichiers
});

it('un fichier sain à valider : le bouton le valide d’un geste, puis la page et les onglets se relisent', async () => {
    const p = props();
    render(<DocumentNextStep {...p} />);
    expect(await screen.findByText('Validez le fichier')).toBeTruthy();
    const before = fixture.records.lifecycle.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Valider le fichier' }));
    await waitFor(() => expect(fixture.records.command).toHaveBeenCalledWith('/files/' + FILE + '/validate-master', {}, expect.any(String)));
    await waitFor(() => expect(p.onFilesChanged).toHaveBeenCalled());
    await waitFor(() => expect(fixture.records.lifecycle.mock.calls.length).toBeGreaterThan(before));
});

it('une validation refusée par le serveur est dite en clair et le bouton reste disponible', async () => {
    fixture.records.command.mockRejectedValue(new Error('Le service est momentanément indisponible.'));
    const p = props();
    render(<DocumentNextStep {...p} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Valider le fichier' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Valider le fichier' }) as HTMLButtonElement).disabled).toBe(false);
    expect(p.onFilesChanged).not.toHaveBeenCalled();
});

it('quand le fichier est validé, « Terminer » ouvre la fenêtre de fin et, une fois fini, la fiche est relue', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedFiles: 1, validatedMasters: 1, sealBlockers: [] }));
    fixture.records.files.mockResolvedValue([file({ state: 'VALIDE', validatedAt: '2026-12-02T10:00:00Z' })]);
    const p = props();
    render(<DocumentNextStep {...p} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    const dialog = screen.getByRole('dialog', { name: 'Terminer le document' });
    expect(dialog.getAttribute('data-document')).toBe(DOC);
    expect(dialog.getAttribute('data-version')).toBe(VERSION);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
    expect(p.onFinished).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('le fichier lisible se consulte et se télécharge depuis l’en-tête, si la personne a le droit de lire le contenu', async () => {
    fixture.records.files.mockResolvedValue([file({ state: 'VALIDE', validatedAt: '2026-12-02T10:00:00Z' })]);
    const view = render(<DocumentNextStep {...props()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Consulter' }));
    expect(screen.getByRole('dialog', { name: 'Consulter arrete.pdf' })).toBeTruthy();
    view.unmount();
    render(<DocumentNextStep {...props()} canRead={false} />);
    await screen.findByRole('status');
    expect(screen.queryByRole('button', { name: 'Consulter' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Télécharger' })).toBeNull();
});

it('sans le droit de valider, la phrase dit à qui revient l’étape et aucun bouton ne la propose', async () => {
    render(<DocumentNextStep {...props()} rights={{ ...rights, validate: false }} />);
    expect((await screen.findByRole('status')).textContent).toMatch(/personne habilitée/);
    expect(screen.queryByRole('button', { name: 'Valider le fichier' })).toBeNull();
});

it('pendant le contrôle antivirus la page se relit seule', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
        fixture.records.files.mockResolvedValueOnce([file({ state: 'PENDING_SCAN', scanStatus: 'PENDING_SCAN' })]).mockResolvedValue([file()]);
        render(<DocumentNextStep {...props()} />);
        expect(await screen.findByText('Le fichier est en cours de contrôle')).toBeTruthy();
        await vi.advanceTimersByTimeAsync(2600);
        expect(await screen.findByText('Validez le fichier')).toBeTruthy();
    } finally { vi.useRealTimers(); }
});

it('un document terminé annonce qu’il ne se modifie plus et mène à la conservation quand il reste une échéance à vérifier', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ businessStatus: 'CLOS', archivalStatus: 'ARCHIVE', version: { id: VERSION, number: 1, sealed: true },
        validatedFiles: 1, validatedMasters: 1, sealBlockers: [], closeBlockers: [] }));
    fixture.records.files.mockResolvedValue([file({ state: 'ARCHIVE', validatedAt: '2026-12-02T10:00:00Z' })]);
    const p = props();
    render(<DocumentNextStep {...p} />);
    expect(await screen.findByText('Document terminé')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/ne se modifie plus/);
    fireEvent.click(screen.getByRole('button', { name: 'Voir la conservation' }));
    expect(p.goTo).toHaveBeenCalledWith('preservation');
});

it('sans le chemin du document (serveur plus ancien) rien n’est affiché', async () => {
    fixture.records.lifecycle.mockRejectedValue(new Error('404'));
    const { container } = render(<DocumentNextStep {...props()} />);
    await waitFor(() => expect(fixture.records.lifecycle).toHaveBeenCalled());
    expect(container.textContent).toBe('');
});
