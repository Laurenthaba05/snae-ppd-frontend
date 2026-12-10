import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/core/http';
const DOC = '80f0f431-a8f1-4da0-b0b2-bbca91b9a739';
const VERSION = '2ac1113f-4d8b-4558-9bee-b445c8365b51';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: null as unknown, allowed: new Set<string>(),
    records: { versions: vi.fn(), files: vi.fn(), command: vi.fn(), ingestions: vi.fn(), lifecycle: vi.fn(), timestamp: vi.fn(), createTimestamp: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: 'inst1', departmentId: null } }), RecordWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
import { VersionsPanel } from '../../src/pages/Records';

const version = { id: VERSION, documentId: DOC, number: 1, state: 'BROUILLON', sealed: false, sealedHash: null, createdAt: '2026-09-29T10:00:00Z', sealedAt: null };
const lifecycle = (extra: Record<string, unknown> = {}) => ({ businessStatus: 'BROUILLON', archivalStatus: 'BROUILLON', destroyed: false, version: { id: VERSION, number: 1, sealed: false }, files: 1, validatedFiles: 1, validatedMasters: 0,
    sealBlockers: ['WORKFLOW_PENDING', 'VALIDATED_CONTENT_REQUIRED'], closeBlockers: ['DOCUMENT_UNSEALED'], ...extra });
beforeEach(() => {
    fixture.epoch += 1;
    fixture.allowed = new Set(['FILE_INGEST', 'VERSION_SEAL', 'DOCUMENT_VERSION_CREATE']);
    for (const fn of Object.values(fixture.records)) fn.mockReset();
    fixture.records.versions.mockResolvedValue([version]);
    fixture.records.files.mockResolvedValue([]);        // les fichiers de la version courante se lisent d'emblée
    fixture.records.ingestions.mockResolvedValue({ items: [], nextCursor: null });
    fixture.records.lifecycle.mockResolvedValue(lifecycle());
});

it('le chemin du document dit ce qui manque, étape par étape, et mène au bon endroit', async () => {
    const goTo = vi.fn();
    render(<VersionsPanel documentId={DOC} goTo={goTo} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect(within(box).getByText(/Prochaine étape :/)).toBeTruthy();
    expect(within(box).getByText(/1 fichier mais aucun maître validé/)).toBeTruthy();
    expect(within(box).getByText(/circuit de validation est en cours/)).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'Voir le circuit' }));
    expect(goTo).toHaveBeenCalledWith('workflow');
    fireEvent.click(within(box).getByRole('button', { name: 'Téléverser le maître' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
});

it('quand tout est prêt, le chemin propose de sceller et le scellement se fait depuis l’encart', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: [] }));
    fixture.records.command.mockResolvedValue({});
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    fireEvent.click(within(box).getByRole('button', { name: 'Sceller la version' }));
    await waitFor(() => expect(fixture.records.command).toHaveBeenCalledWith('/versions/' + VERSION + '/seal', {}, expect.any(String)));
    await waitFor(() => expect(fixture.records.lifecycle.mock.calls.length).toBeGreaterThan(1)); // le chemin est relu après le scellement
});

it('les dépôts interrompus mènent au suivi des dépôts', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: ['INGESTION_PENDING'] }));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    fireEvent.click(within(box).getByRole('button', { name: 'Ouvrir le suivi des dépôts' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Suivi de mes dépôts')).toBeTruthy();
    expect(fixture.records.ingestions).toHaveBeenCalledWith(VERSION, expect.anything(), null);
});

it('sans le droit de sceller, l’encart n’offre pas le bouton', async () => {
    fixture.allowed = new Set(['FILE_INGEST']);
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: [] }));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect(within(box).queryByRole('button', { name: 'Sceller la version' })).toBeNull();
});

it('tant que le serveur dit qu’il manque un maître, aucun « Sceller » ne s’affiche et le dépôt propose le rôle de maître', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 0, sealBlockers: ['VALIDATED_CONTENT_REQUIRED'] }));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    const add = await screen.findByRole('button', { name: 'Ajouter un fichier' });
    expect(screen.queryByRole('button', { name: /Sceller/ })).toBeNull();
    fireEvent.click(add);
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText('Rôle') as HTMLSelectElement).value).toBe('MAITRE_CONSERVATION');
});

it('quand la version a déjà son maître validé, « Sceller la version » est offert et le dépôt propose « Pièce jointe »', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: [] }));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect((await screen.findByRole('button', { name: 'Sceller la version' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter un fichier' }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText('Rôle') as HTMLSelectElement).value).toBe('PIECE_JOINTE');
});

it('un maître validé mais une annexe en attente : l’étape dit qu’un fichier reste à valider, pas qu’il manque un maître', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ files: 2, validatedFiles: 1, validatedMasters: 1,
        sealBlockers: ['VALIDATED_CONTENT_REQUIRED'] }));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect(within(box).getByText('1 fichier reste à valider : validez-le ou écartez-le.')).toBeTruthy();
    expect(within(box).getByText(/Prochaine étape : valider les fichiers en attente/)).toBeTruthy();
    expect(within(box).queryByRole('button', { name: 'Téléverser le maître' })).toBeNull();
});

it('un circuit en cours se lit sur la frise et son bouton est à portée de main', async () => {
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: ['WORKFLOW_PENDING'] }));
    const goTo = vi.fn();
    render(<VersionsPanel documentId={DOC} goTo={goTo} />);
    const box = await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect(within(box).getByText('Circuit en cours')).toBeTruthy();
    expect(within(box).getByText(/Prochaine étape : terminer le circuit de validation/)).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'Voir le circuit' }));
    expect(goTo).toHaveBeenCalledWith('workflow');
});

it('le commentaire d’une version n’est demandé qu’au moment de la créer', async () => {
    fixture.records.command.mockResolvedValue({});
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    await screen.findByRole('region', { name: 'Du brouillon à la conservation' });
    expect(screen.queryByLabelText('Commentaire de la nouvelle version')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nouvelle version' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Commentaire de la nouvelle version'), { target: { value: ' Version signée ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer la version' }));
    await waitFor(() => expect(fixture.records.command)
        .toHaveBeenCalledWith('/documents/' + DOC + '/versions', { comment: 'Version signée' }, expect.any(String)));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('un fichier glissé sur la zone de dépôt ouvre le dépôt avec ce fichier', async () => {
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    const zone = await screen.findByRole('button', { name: /Glissez un fichier ici/ });
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['x'], 'annexe.pdf', { type: 'application/pdf' })] } });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Sélectionné : annexe\.pdf/)).toBeTruthy();
});

it('les versions précédentes sont repliées et leurs fichiers ne sont lus qu’à la demande', async () => {
    const old = { ...version, id: '3bc1113f-4d8b-4558-9bee-b445c8365b52', number: 0, state: 'SCELLEE', sealed: true };
    fixture.records.versions.mockResolvedValue([version, old]);
    const view = render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    await screen.findByText('Versions précédentes');
    expect(view.container.querySelector('details.fold')!.hasAttribute('open')).toBe(false);
    expect(fixture.records.files).not.toHaveBeenCalledWith(old.id, expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Voir les fichiers' }));
    await waitFor(() => expect(fixture.records.files).toHaveBeenCalledWith(old.id, expect.anything()));
    expect(screen.getByRole('button', { name: 'Masquer les fichiers' })).toBeTruthy();
});

it('l’horodatage qualifié désactivé sur le serveur est expliqué, sans bloquer la suite', async () => {
    fixture.allowed = new Set(['FILE_INGEST', 'VERSION_SEAL', 'VERSION_TIMESTAMP', 'DOCUMENT_VERSION_CREATE']);
    fixture.records.versions.mockResolvedValue([{ ...version, state: 'SCELLEE', sealed: true, sealedHash: 'a'.repeat(64), sealedAt: '2026-10-07T20:00:00Z' }]);
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: [], version: { id: VERSION, number: 1, sealed: true } }));
    fixture.records.timestamp.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Ressource indisponible ou non autorisée.'));
    fixture.records.createTimestamp.mockRejectedValue(new ApiError(503, 'TIMESTAMPING_NOT_CONFIGURED', 'Le service est momentanément indisponible.'));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Afficher les détails techniques' }));   // l'horodatage est un détail technique
    fireEvent.click(await screen.findByRole('button', { name: 'Horodater' }));
    expect(await screen.findByText(/L’horodatage qualifié n’est pas activé sur ce serveur/)).toBeTruthy();
    expect(screen.getByText(/Ce n’est pas nécessaire pour clore le document/)).toBeTruthy();
    expect(screen.queryByText('Le service est momentanément indisponible.')).toBeNull();
    expect((screen.getByRole('button', { name: 'Horodater' }) as HTMLButtonElement).disabled).toBe(false);   // on peut réessayer
});

it('face à un serveur plus ancien, aucun encart n’apparaît et le panneau reste utilisable', async () => {
    fixture.records.lifecycle.mockRejectedValue(new ApiError(404, 'ROUTE_NOT_FOUND', 'Cette opération n’existe pas sur ce serveur.'));
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    expect(await screen.findByRole('button', { name: 'Sceller' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Du brouillon à la conservation' })).toBeNull();
});

it('l’empreinte et l’horodatage restent repliés tant que la personne ne demande pas les détails techniques, et son choix est retenu', async () => {
    localStorage.clear();
    fixture.allowed = new Set(['FILE_INGEST', 'VERSION_SEAL', 'VERSION_TIMESTAMP', 'DOCUMENT_VERSION_CREATE']);
    fixture.records.versions.mockResolvedValue([{ ...version, state: 'SCELLEE', sealed: true, sealedHash: 'a'.repeat(64), sealedAt: '2026-10-07T20:00:00Z' }]);
    fixture.records.lifecycle.mockResolvedValue(lifecycle({ validatedMasters: 1, sealBlockers: [], version: { id: VERSION, number: 1, sealed: true } }));
    fixture.records.timestamp.mockResolvedValue(null);
    const view = render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);
    await screen.findByRole('button', { name: 'Afficher les détails techniques' });
    expect(screen.queryByText('Empreinte')).toBeNull();
    expect(screen.queryByText('Horodatage RFC 3161')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Suivi de mes dépôts' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher les détails techniques' }));
    expect(screen.getByText('Empreinte')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suivi de mes dépôts' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Masquer les détails techniques' }).getAttribute('aria-pressed')).toBe('true');
    view.unmount();
    render(<VersionsPanel documentId={DOC} goTo={vi.fn()} />);                       // le choix est retenu pour la prochaine fiche
    expect(await screen.findByText('Empreinte')).toBeTruthy();
    localStorage.clear();
});
