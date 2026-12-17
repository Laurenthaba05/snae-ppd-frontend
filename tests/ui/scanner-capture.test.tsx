import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {  fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Capabilities, ScannerJob } from '../../src/api/acquisition';
import { ApiError } from '../../src/core/http';
const f = vi.hoisted(() => ({
    scope: { institutionId: '00000000-0000-4000-8000-000000000001', departmentId: null },
    permissions: ['FILE_INGEST', 'ACQUISITION_EXTRACT'],
    request: vi.fn(), upload: vi.fn(), ingestion: vi.fn(), versions: vi.fn(), files: vi.fn(), extract: vi.fn(), built: vi.fn(), pairingMail: vi.fn(),
    email: 'agent@snae.example' as string | null,
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => ({
    records: { uploadContent: f.upload, ingestion: f.ingestion, versions: f.versions, files: f.files },
    me: { user: { status: 'ACTIF', accountType: 'USER', email: f.email }, grants: f.permissions.map(permission => ({ permission, scope: 'NATIONAL', expiresAt: null })) }
}) }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: f.scope }) }));
vi.mock('../../src/ui/PdfPreview', () => ({ default: () => <p>Lecteur PDF de recette</p> }));
// le rangement en nouveaux documents a son propre fichier de tests : ici, seul le geste qui y mène compte
vi.mock('../../src/ui/ScanSeriesFiling', () => ({
    ScanSeriesFiling: ({ scans }: { scans: unknown[] }) => <p>{'Rangement en nouveaux documents : ' + scans.length}</p>,
}));
const pages = vi.hoisted(() => ({ count: vi.fn(), render: vi.fn() }));
vi.mock('../../src/ui/scanPages', () => ({ countPages: pages.count, renderPages: pages.render }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: ({ onChange, disabled }: { onChange: (id: string) => void; disabled: boolean }) => <button disabled={disabled} onClick={() => onChange('document-recette')}>Choisir le document de recette</button> }));
vi.mock('../../src/api/acquisition', async original => {
    const actual = await original<typeof import('../../src/api/acquisition')>();
    return { ...actual, ScannerClient: class { request = f.request; constructor(base: string, token: string) { f.built(base, token); } } };
});
import { ScannerCapture } from '../../src/ui/ScannerCapture';
import { SCANNER_LINK_KEY } from '../../src/core/scannerLink';
const id = '00000000-0000-4000-8000-000000000012';
const ready: ScannerJob = { id, state: 'READY', createdAt: '2026-10-15T10:00:00Z', expiresAt: '2026-10-15T10:30:00Z' };
const profile = { id: 'bureau', name: 'Scanner de recette', sources: ['glass'], resolutions: [300, 600], pageSizes: ['a4', 'a3'], colorModes: ['color', 'gray'] };
const capabilities: Capabilities = { importsEnabled: true, extractionEnabled: true, workerEnabled: true, maxImportBytes: 1, maxImportRows: 1 };
const props = () => ({ api: { extract: f.extract, pairingMail: f.pairingMail } as never, capabilities });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }));
async function connect() {
    fireEvent.change(screen.getByLabelText('Code de jumelage temporaire'), { target: { value: 'test-pairing-only' } }); click('Connecter');
    await screen.findByText(/Connecteur local connecté/);
}
async function preview() {
    await connect(); click('Lancer le scanner');
    await screen.findByLabelText(/J’ai vérifié la lisibilité/);
}
// le scan vérifié rejoint la série, puis on choisit où la ranger
async function keep(where: 'existing' | 'lot' = 'existing') {
    fireEvent.click(screen.getByLabelText(/J’ai vérifié la lisibilité/)); click('Ajouter à la série');
    await screen.findByText('Votre série de scans');
    fireEvent.change(screen.getByLabelText('Destination du scan'), { target: { value: where } });
}
async function destination() {
    await keep();
    click('Choisir le document de recette');
    await screen.findByRole('option', { name: 'Version 1 · BROUILLON' });
    fireEvent.change(screen.getByLabelText('Version documentaire'), { target: { value: 'version-recette' } });
}
beforeEach(() => {
    for (const mock of [f.request, f.upload, f.ingestion, f.versions, f.files, f.extract, f.built, f.pairingMail, pages.count, pages.render]) mock.mockReset();
    sessionStorage.clear(); f.email = 'agent@snae.example';
    pages.count.mockResolvedValue(2);
    pages.render.mockImplementation(async (_blob: Blob, _dpi: number, onPage: (done: number) => void) => {
        onPage(1);
        return [{ jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 1, height: 1, pointsWide: 10, pointsHigh: 10 }];
    });
    f.permissions = ['FILE_INGEST', 'ACQUISITION_EXTRACT']; f.scope.institutionId = '00000000-0000-4000-8000-000000000001';
    f.versions.mockResolvedValue([{ id: 'version-recette', number: 1, state: 'BROUILLON', sealed: false }, { id: 'sealed', number: 2, state: 'VALIDEE', sealed: true }]);
    f.upload.mockResolvedValue({ id: 'receipt-recette', status: 'PROCESSING' });
    f.ingestion.mockResolvedValue({ id: 'receipt-recette', status: 'COMPLETED', fileId: 'file-recette' });
    f.extract.mockResolvedValue({ id: 'extraction-recette' });
    f.files.mockResolvedValue([{ id: 'file-recette', state: 'VALIDE', scanStatus: 'CLEAN', validatedAt: '2026-10-15T10:05:00Z' }]);
    f.request.mockImplementation(async (path: string, _body: unknown, method: string = 'GET') => {
        if (path === '/health') return { protocolVersion: 2 };
        if (path === '/profiles') return { items: [profile] };
        if (path === '/scans' && method === 'GET') return { items: [] };
        if (path.endsWith('/content')) return new Blob(['%PDF-1.7\nrecette'], { type: 'application/pdf' });
        return ready;
    });
});
afterEach(() => vi.useRealTimers());
it('propose les seules capacités du profil et envoie le format et le mode couleur', async () => {
    render(<ScannerCapture {...props()} />); await connect();
    expect(screen.queryByRole('option', { name: 'Chargeur recto verso' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Résolution'), { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText('Format de page'), { target: { value: 'a3' } });
    fireEvent.change(screen.getByLabelText('Mode couleur'), { target: { value: 'gray' } });
    click('Lancer le scanner'); await screen.findByTitle('Aperçu du document numérisé');
    expect(f.request).toHaveBeenCalledWith('/scans', expect.objectContaining({ dpi: 600, source: 'glass', pageSize: 'a3', colorMode: 'gray', requestId: expect.any(String) }), 'POST', false, expect.any(AbortSignal));
    expect(screen.queryByLabelText('Code de jumelage temporaire')).toBeNull();
});
it('refuse un ancien connecteur et garde une erreur visible', async () => {
    f.request.mockResolvedValue({ version: '13.1' }); render(<ScannerCapture {...props()} />);
    fireEvent.change(screen.getByLabelText('Code de jumelage temporaire'), { target: { value: 'test' } }); click('Connecter');
    expect((await screen.findByRole('alert')).textContent).toContain('protocole 2');
    expect(screen.queryByRole('button', { name: 'Lancer le scanner' })).toBeNull();
});
it('reprend la même intention après une réponse de lancement perdue', async () => {
    const original = f.request.getMockImplementation()!; let lost = true;
    f.request.mockImplementation(async (...args: unknown[]) => {
        if (args[0] === '/scans' && args[2] === 'POST' && lost) { lost = false; throw new Error('Réponse perdue'); }
        return original(...args);
    });
    render(<ScannerCapture {...props()} />); await connect(); click('Lancer le scanner');
    await screen.findByRole('alert'); click('Relire la demande de scan'); await screen.findByTitle('Aperçu du document numérisé');
    const launches = f.request.mock.calls.filter(c => c[0] === '/scans' && c[2] === 'POST');
    expect(launches).toHaveLength(2); expect(launches[0]![1]).toEqual(launches[1]![1]);
});
it('retrouve un scan existant après reconnexion sans lancer le matériel', async () => {
    const original = f.request.getMockImplementation()!;
    f.request.mockImplementation(async (...args: unknown[]) => args[0] === '/scans' && args[2] === 'GET' ? { items: [ready] } : original(...args));
    render(<ScannerCapture {...props()} />); await connect(); click('Reprendre ce scan'); await screen.findByTitle('Aperçu du document numérisé');
    expect(f.request.mock.calls.some(c => c[2] === 'POST')).toBe(false);
});
it('actualise automatiquement un scan en cours et charge son PDF sans annuler la réponse', async () => {
    const original = f.request.getMockImplementation()!;
    f.request.mockImplementation(async (...args: unknown[]) => args[0] === '/scans' && args[2] === 'POST' ? { ...ready, state: 'SCANNING' } : original(...args));
    render(<ScannerCapture {...props()} />); await connect(); click('Lancer le scanner');
    await screen.findByText(/Numérisation en cours ·/);
    await screen.findByTitle('Aperçu du document numérisé');
    const contentRead = f.request.mock.calls.find(c => String(c[0]).endsWith('/content'));
    expect(contentRead).toBeTruthy();
});
it('n’ajoute pas à la série sans vérification et exclut une version scellée', async () => {
    render(<ScannerCapture {...props()} />); await preview();
    expect((screen.getByRole('button', { name: 'Ajouter à la série' }) as HTMLButtonElement).disabled).toBe(true);
    await keep(); click('Choisir le document de recette');
    const sealed = await screen.findByRole('option', { name: /Version 2/ }); expect((sealed as HTMLOptionElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Importer ce scan' }) as HTMLButtonElement).disabled).toBe(true);
    expect(f.upload).not.toHaveBeenCalled();
});
it('bloque le changement de cible pendant le dépôt et démarre l’OCR après une complétion différée', async () => {
    render(<ScannerCapture {...props()} />); await preview(); await destination();
    fireEvent.click(screen.getByLabelText(/Demander l’extraction après le dépôt terminé/)); click('Importer ce scan');
    await screen.findByText(/Contrôles en cours · reçu/);
    expect((screen.getByRole('button', { name: 'Choisir le document de recette' }) as HTMLButtonElement).disabled).toBe(true);
    expect(f.extract).not.toHaveBeenCalled(); click('Relire le dépôt');
    await screen.findByText(/Extraction demandée/);
    expect(f.extract).toHaveBeenCalledWith('file-recette', { ocr: 'AUTO', language: 'fra+eng' }, 'scan-extract:receipt-recette');
    click('Relire le dépôt'); await waitFor(() => expect(f.ingestion).toHaveBeenCalledTimes(2)); expect(f.extract).toHaveBeenCalledTimes(1);
});
it('garde la même clé de dépôt après une erreur réseau et évite un deuxième envoi concurrent', async () => {
    f.upload.mockRejectedValueOnce(new Error('Dépôt sans réponse')).mockResolvedValueOnce({ id: 'receipt-recette', status: 'COMPLETED' });
    render(<ScannerCapture {...props()} />); await preview(); await destination(); click('Importer ce scan');
    await screen.findByRole('alert'); click('Reprendre le même dépôt');
    await screen.findByText(/Dépôt terminé · reçu/);
    expect(f.upload.mock.calls[0]![3]).toBe(f.upload.mock.calls[1]![3]);
    expect(f.upload.mock.calls[0]![3]).toBe('scanner:' + id + ':version-recette');
    expect(f.upload.mock.calls[0]![2]).toBe('PIECE_JOINTE');
});
it('un échec OCR conserve le reçu puis se reprend avec la même clé', async () => {
    f.upload.mockResolvedValue({ id: 'receipt-recette', status: 'COMPLETED', fileId: 'file-recette' });
    f.extract.mockRejectedValueOnce(new ApiError(403, 'DENIED', 'Extraction non autorisée')).mockResolvedValueOnce({ id: 'extraction-recette' });
    render(<ScannerCapture {...props()} />); await preview(); await destination();
    fireEvent.click(screen.getByLabelText(/Demander l’extraction après le dépôt terminé/)); click('Importer ce scan'); await screen.findByRole('alert');
    expect(screen.getByText(/Dépôt terminé · reçu/)).toBeTruthy(); click('Demander / reprendre l’extraction'); await screen.findByText(/Extraction demandée/);
    expect(f.upload).toHaveBeenCalledTimes(1); expect(f.extract.mock.calls[0]).toEqual(f.extract.mock.calls[1]);
    expect((screen.getByRole('button', { name: 'Choisir le document de recette' }) as HTMLButtonElement).disabled).toBe(true);
});
it('permet de corriger la destination après un refus définitif avant dépôt', async () => {
    f.upload.mockRejectedValueOnce(new ApiError(404, 'VERSION_NOT_FOUND', 'Version non autorisée'));
    render(<ScannerCapture {...props()} />); await preview(); await destination(); click('Importer ce scan'); await screen.findByRole('alert');
    expect((screen.getByRole('button', { name: 'Choisir le document de recette' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/Conservez cette sélection/)).toBeNull();
});
it('attend la validation humaine du fichier avant de demander l’extraction', async () => {
    f.upload.mockResolvedValue({ id: 'receipt-recette', versionId: 'version-recette', status: 'COMPLETED', fileId: 'file-recette' });
    f.files.mockResolvedValueOnce([{ id: 'file-recette', state: 'QUARANTINED', scanStatus: 'CLEAN', validatedAt: null }]);
    render(<ScannerCapture {...props()} />); await preview(); await destination();
    fireEvent.click(screen.getByLabelText(/Demander l’extraction après le dépôt terminé/)); click('Importer ce scan');
    await screen.findByText(/Un agent habilité doit valider le fichier/); expect(f.extract).not.toHaveBeenCalled();
    expect(f.files).toHaveBeenCalledWith('version-recette', expect.any(AbortSignal));
    click('Demander / reprendre l’extraction'); await screen.findByText(/Extraction demandée/);
    expect(f.extract).toHaveBeenCalledTimes(1); expect(screen.queryByText(/Un agent habilité doit valider le fichier/)).toBeNull();
});
it('ne présente pas un rejet de fichier comme une réussite et ne lance pas l’OCR', async () => {
    f.upload.mockResolvedValue({ id: 'receipt-recette', status: 'REJECTED', resultCode: 'MALWARE_DETECTED' });
    render(<ScannerCapture {...props()} />); await preview(); await destination();
    fireEvent.click(screen.getByLabelText(/Demander l’extraction après le dépôt terminé/)); click('Importer ce scan');
    await screen.findByText(/Fichier rejeté · reçu/); expect(f.extract).not.toHaveBeenCalled();
});
it('conserve le PDF lorsque l’institution est choisie après la numérisation', async () => {
    f.scope.institutionId = ''; const view = render(<ScannerCapture {...props()} />); await preview();
    f.scope.institutionId = '00000000-0000-4000-8000-000000000001'; view.rerender(<ScannerCapture {...props()} />);
    expect(screen.getByTitle('Aperçu du document numérisé')).toBeTruthy(); await destination();
});
it('n’offre pas de dépôt sans la permission FILE_INGEST', async () => {
    f.permissions = []; render(<ScannerCapture {...props()} />); await preview(); await keep();
    expect(screen.getByText(/L’habilitation de dépôt/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Importer ce scan' }) as HTMLButtonElement).disabled).toBe(true);
});
it('demande une confirmation locale avant effacement et nettoie le résultat affiché', async () => {
    render(<ScannerCapture {...props()} />); await preview();
    expect((screen.getByRole('button', { name: 'Effacer la copie temporaire du poste' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Je n’ai plus besoin de la copie/)); click('Effacer la copie temporaire du poste');
    await waitFor(() => expect(screen.queryByTitle('Aperçu du document numérisé')).toBeNull());
    expect(f.request).toHaveBeenCalledWith('/scans/' + id, undefined, 'DELETE');
});

// ---- la série : plusieurs scans réunis avant d'être rangés ----
const second = '00000000-0000-4000-8000-000000000013';
function severalScans() {
    let launched = 0;
    f.request.mockImplementation(async (path: string, _body: unknown, method: string = 'GET') => {
        if (path === '/health') return { protocolVersion: 2 };
        if (path === '/profiles') return { items: [profile] };
        if (path === '/scans' && method === 'GET') return { items: [] };
        if (path === '/scans' && method === 'POST') return { ...ready, id: launched++ === 0 ? id : second };
        if (path.endsWith('/content')) return new Blob(['%PDF-1.7\nrecette'], { type: 'application/pdf' });
        return { ...ready, id: path.split('/')[2] };
    });
}
async function twoScans() {
    severalScans(); render(<ScannerCapture {...props()} />); await connect();
    click('Lancer le scanner'); await screen.findByLabelText(/J’ai vérifié la lisibilité/); await keep('existing');
    click('Scanner d’autres pages'); await screen.findByLabelText(/J’ai vérifié la lisibilité/);
    fireEvent.click(screen.getByLabelText(/J’ai vérifié la lisibilité/)); click('Ajouter à la série');
    await screen.findByText('2 scans · 4 pages');
}
it('réunit les scans dans une série dont chaque scan vient d’être vérifié, et propose d’abord un nouveau document', async () => {
    severalScans(); render(<ScannerCapture {...props()} />); await connect(); click('Lancer le scanner');
    await screen.findByLabelText(/J’ai vérifié la lisibilité/);
    click('Ajouter à la série'.replace('Ajouter', 'Ajouter')); // sans la vérification, rien ne part
    expect(screen.queryByText('Votre série de scans')).toBeNull();
    fireEvent.click(screen.getByLabelText(/J’ai vérifié la lisibilité/)); click('Ajouter à la série');
    await screen.findByText('1 scan · 2 pages');
    expect(screen.getByText('Scan 1')).toBeTruthy();
    expect((screen.getByLabelText('Destination du scan') as HTMLSelectElement).value).toBe('new');
    expect(screen.getByText('Rangement en nouveaux documents : 1')).toBeTruthy();
    expect(screen.queryByTitle('Aperçu du document numérisé')).toBeNull();
    expect(screen.getByRole('button', { name: 'Scanner d’autres pages' })).toBeTruthy();
});
it('garde l’ordre de la liste sans redessiner les pages, et dépose le fichier assemblé sous la clé de la série', async () => {
    await twoScans();
    expect((screen.getByRole('button', { name: 'Monter le scan 1' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Descendre le scan 2' }) as HTMLButtonElement).disabled).toBe(true);
    click('Descendre le scan 1');
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le document de recette' }));
    await screen.findByRole('option', { name: 'Version 1 · BROUILLON' });
    fireEvent.change(screen.getByLabelText('Version documentaire'), { target: { value: 'version-recette' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Importer la série' }) as HTMLButtonElement).disabled).toBe(false));
    expect(pages.render).toHaveBeenCalledTimes(2);
    click('Importer la série'); await screen.findByText(/Contrôles en cours · reçu/);
    const [version, sent, role, key] = f.upload.mock.calls[0]!;
    expect(version).toBe('version-recette'); expect(role).toBe('PIECE_JOINTE');
    expect((sent as File).name).toMatch(/^serie-[0-9a-f-]{36}\.pdf$/);
    expect((await (sent as File).text()).startsWith('%PDF-1.4')).toBe(true);
    expect(key).toMatch(/^scanner:[0-9a-f-]{36}:version-recette$/); expect(key).not.toContain(id);
    expect((screen.getByRole('button', { name: 'Retirer le scan 1' }) as HTMLButtonElement).disabled).toBe(true);
});
it('une fois la série déposée, on en commence une autre : la liste est vidée et le scanner reprend à zéro', async () => {
    await twoScans();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le document de recette' })); await screen.findByRole('option', { name: 'Version 1 · BROUILLON' });
    fireEvent.change(screen.getByLabelText('Version documentaire'), { target: { value: 'version-recette' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Importer la série' }) as HTMLButtonElement).disabled).toBe(false));
    click('Importer la série'); await screen.findByText(/Contrôles en cours · reçu/); click('Relire le dépôt');
    await screen.findByText(/Dépôt terminé · reçu/);
    // le bouton est dans un groupe désactivé : c'est le sélecteur qui le dit, pas la propriété du bouton
    expect(screen.getByRole('button', { name: 'Scanner d’autres pages' }).matches(':disabled')).toBe(true);
    click('Scanner une autre série');
    expect(screen.queryByText('Votre série de scans')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lancer le scanner' }).matches(':disabled')).toBe(false);
});
it('retirer un scan ou tout effacer ne touche que la série, et un seul scan reste tel quel au dépôt', async () => {
    await twoScans();
    click('Retirer le scan 1'); await screen.findByText('1 scan · 2 pages');
    expect(screen.queryByRole('button', { name: 'Tout effacer' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Choisir le document de recette' })); await screen.findByRole('option', { name: 'Version 1 · BROUILLON' });
    fireEvent.change(screen.getByLabelText('Version documentaire'), { target: { value: 'version-recette' } });
    click('Importer ce scan'); await screen.findByText(/Contrôles en cours · reçu/);
    expect(f.upload.mock.calls[0]![3]).toBe('scanner:' + second + ':version-recette');
    expect((f.upload.mock.calls[0]![1] as File).name).toBe('scan-' + second + '.pdf');
});
it('dit en clair qu’un scan illisible n’entre pas dans la série, et qu’un assemblage qui échoue ne dépose rien', async () => {
    pages.count.mockRejectedValueOnce(new Error('Ce scan ne peut pas être lu : le PDF est peut-être endommagé. Refaites-le.'));
    severalScans(); render(<ScannerCapture {...props()} />); await connect(); click('Lancer le scanner');
    await screen.findByLabelText(/J’ai vérifié la lisibilité/);
    fireEvent.click(screen.getByLabelText(/J’ai vérifié la lisibilité/)); click('Ajouter à la série');
    expect((await screen.findByRole('alert')).textContent).toContain('ne peut pas être lu');
    expect(screen.queryByText('Votre série de scans')).toBeNull();
    pages.render.mockRejectedValue(new Error('Mémoire insuffisante'));
    click('Ajouter à la série'); await screen.findByText('1 scan · 2 pages');
    click('Scanner d’autres pages'); await screen.findByLabelText(/J’ai vérifié la lisibilité/);
    fireEvent.click(screen.getByLabelText(/J’ai vérifié la lisibilité/)); click('Ajouter à la série'); await screen.findByText('2 scans · 4 pages');
    fireEvent.change(screen.getByLabelText('Destination du scan'), { target: { value: 'existing' } });
    await screen.findByText(/n’ont pas pu être assemblés/); expect(f.upload).not.toHaveBeenCalled();
});

// ---- le lien que le connecteur ouvre quand un scanner est branché, et la détection du scanner
const LINK_CODE = 'L'.repeat(43);
const saveLink = (code = LINK_CODE, at = Date.now(), address: string | null = null) =>
    sessionStorage.setItem(SCANNER_LINK_KEY, JSON.stringify({ code, address, at }));
const withDetection = (answer: () => unknown) => f.request.mockImplementation(async (path: string, _body: unknown, method: string = 'GET') => {
    if (path === '/health') return { protocolVersion: 2, detection: true };
    if (path === '/profiles') return { items: [profile] };
    if (path === '/devices') return answer();
    if (path === '/scans' && method === 'GET') return { items: [] };
    return ready;
});

it('le lien ouvert par le connecteur connecte l’écran tout seul, sans rien saisir, et le code ne sert qu’une fois', async () => {
    saveLink();
    render(<ScannerCapture {...props()} />);
    await screen.findByText(/Connecteur local connecté/);
    expect(f.built).toHaveBeenCalledTimes(1);
    expect(f.built).toHaveBeenCalledWith('http://127.0.0.1:8765', LINK_CODE);
    expect(screen.queryByLabelText('Code de jumelage temporaire')).toBeNull();
    expect(sessionStorage.getItem(SCANNER_LINK_KEY)).toBeNull();
});

it('le lien donne aussi l’adresse du connecteur : le champ la montre et la connexion s’y fait, sans rien saisir', async () => {
    saveLink(LINK_CODE, Date.now(), 'http://127.0.0.1:8766');
    render(<ScannerCapture {...props()} />);
    await screen.findByText(/Connecteur local connecté/);
    expect(f.built).toHaveBeenCalledTimes(1);
    expect(f.built).toHaveBeenCalledWith('http://127.0.0.1:8766', LINK_CODE);
    expect((screen.getByLabelText('Adresse du connecteur') as HTMLInputElement).value).toBe('http://127.0.0.1:8766');
    expect(sessionStorage.getItem(SCANNER_LINK_KEY)).toBeNull();
});

it('si la connexion par le lien échoue, le champ garde l’adresse du connecteur pour redemander le code', async () => {
    saveLink(LINK_CODE, Date.now(), 'http://127.0.0.1:8766');
    f.request.mockImplementation(async () => { throw new Error('Code de jumelage expiré ou incorrect.'); });
    const fetcher = mailAnswer({ ok: true });
    render(<ScannerCapture {...props()} />);
    await screen.findByRole('alert');
    expect((screen.getByLabelText('Adresse du connecteur') as HTMLInputElement).value).toBe('http://127.0.0.1:8766');
    click('Obtenir le code');
    await screen.findByText(/Code envoyé à/);
    expect(fetcher.mock.calls.map(call => (call as unknown as [string])[0])).toEqual([
        'http://127.0.0.1:8766/pairing/request', 'http://127.0.0.1:8766/pairing/mail',
    ]);
});

it('un code de lien refusé par le connecteur se voit, et laisse la saisie à la main', async () => {
    saveLink();
    f.request.mockImplementation(async (path: string) => {
        if (path === '/health') throw new Error('Accès refusé : code de jumelage expiré.');
        return {};
    });
    render(<ScannerCapture {...props()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('code de jumelage expiré');
    expect(sessionStorage.getItem(SCANNER_LINK_KEY)).toBeNull();
    expect(screen.queryByText(/Connecteur local connecté/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Code de jumelage temporaire'), { target: { value: 'N'.repeat(43) } });
    expect((screen.getByRole('button', { name: 'Connecter', exact: true }) as HTMLButtonElement).disabled).toBe(false);
});

it('un lien trop ancien n’est pas utilisé : l’écran attend la saisie du code', async () => {
    saveLink(LINK_CODE, Date.now() - 6 * 60 * 1000);
    render(<ScannerCapture {...props()} />);
    await screen.findByLabelText('Code de jumelage temporaire');
    expect(f.built).not.toHaveBeenCalled();
    expect(screen.queryByText(/Connecteur local connecté/)).toBeNull();
    expect(sessionStorage.getItem(SCANNER_LINK_KEY)).toBeNull();
});

it('sans lien, rien ne se connecte tout seul', async () => {
    render(<ScannerCapture {...props()} />);
    await screen.findByLabelText('Code de jumelage temporaire');
    expect(f.built).not.toHaveBeenCalled();
});

it('un connecteur qui détecte le scanner : l’écran dit quel scanner est branché', async () => {
    withDetection(() => ({ status: 'PRESENT', items: [{ name: 'HP ColorLaserJet MFP M282', driver: 'wia' }, { name: 'HP ColorLaserJet MFP M282', driver: 'twain' }], checkedAt: 'x' }));
    render(<ScannerCapture {...props()} />);
    await connect();
    expect((await screen.findByText('HP ColorLaserJet MFP M282')).textContent).toBe('HP ColorLaserJet MFP M282');
    expect(screen.getByText('Scanner détecté :')).toBeTruthy();
});

it('aucun scanner branché : l’écran le dit et invite à le brancher, sans bloquer la numérisation', async () => {
    withDetection(() => ({ status: 'ABSENT', items: [], checkedAt: 'x' }));
    render(<ScannerCapture {...props()} />);
    await connect();
    await screen.findByText(/Aucun scanner détecté\. Branchez-le et allumez-le/);
    expect((screen.getByRole('button', { name: 'Lancer le scanner', exact: true }) as HTMLButtonElement).disabled).toBe(false);
});

it('une détection qui échoue le dit sans couper la connexion', async () => {
    withDetection(() => { throw new Error('Connecteur : SCANNER_DETECTION_FAILED'); });
    render(<ScannerCapture {...props()} />);
    await connect();
    await screen.findByText(/La détection du scanner n’a pas répondu/);
    expect(screen.getByText(/Connecteur local connecté/)).toBeTruthy();
});

it('la détection est relue toutes les dix secondes tant que le poste est connecté, et cesse à la déconnexion', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
        let answer: unknown = { status: 'ABSENT', items: [], checkedAt: 'x' };
        withDetection(() => answer);
        render(<ScannerCapture {...props()} />);
        await connect();
        await screen.findByText(/Aucun scanner détecté/);
        const reads = () => f.request.mock.calls.filter(call => call[0] === '/devices').length;
        expect(reads()).toBe(1);
        answer = { status: 'PRESENT', items: [{ name: 'Canon LiDE 300', driver: 'wia' }], checkedAt: 'y' };
        await vi.advanceTimersByTimeAsync(10_500);
        await screen.findByText('Canon LiDE 300');
        expect(reads()).toBe(2);
        click('Déconnecter');
        await vi.advanceTimersByTimeAsync(30_000);
        expect(reads()).toBe(2);
        expect(screen.queryByText('Canon LiDE 300')).toBeNull();
    } finally { vi.useRealTimers(); }
});

it('un connecteur qui n’annonce pas la détection n’est jamais interrogé sur les appareils', async () => {
    render(<ScannerCapture {...props()} />);
    await connect();
    expect(f.request.mock.calls.some(call => call[0] === '/devices')).toBe(false);
    expect(screen.queryByText(/Scanner détecté|Aucun scanner détecté|Recherche du scanner/)).toBeNull();
});

// ---- le bouton « Obtenir le code » : le code part par e-mail vers l'adresse du compte connecté
type RelayAnswer = 'absent' | { ref: string } | { error: string } | Error;
const REF = 'reference-du-connecteur-0001';
const mailAnswer = (answer: { ok: boolean; error?: string; delivery?: string } | Error, relay?: RelayAnswer) => {
    const asked = relay ?? (answer instanceof Error ? answer : 'absent');
    const fetcher = vi.fn(async (url: string) => {
        if (String(url).endsWith('/pairing/request')) {
            if (asked instanceof Error) throw asked;
            if (asked === 'absent') return { ok: false, json: async () => ({ error: 'PAIRING_RELAY_DISABLED' }) };
            return 'ref' in asked ? { ok: true, json: async () => ({ ref: asked.ref }) } : { ok: false, json: async () => ({ error: asked.error }) };
        }
        if (answer instanceof Error) throw answer;
        return { ok: answer.ok, json: async () => (answer.ok ? { sent: true, delivery: answer.delivery ?? 'remote' } : { error: answer.error }) };
    });
    vi.stubGlobal('fetch', fetcher);
    return fetcher;
};
const callsTo = (fetcher: ReturnType<typeof mailAnswer>, suffix: string) =>
    fetcher.mock.calls.filter(call => String((call as unknown as [string])[0]).endsWith(suffix)) as unknown as Array<[string, RequestInit]>;

it('le bouton envoie le code à l’adresse du compte connecté, sans code de jumelage ni cookies, et dit où il est parti', async () => {
    const fetcher = mailAnswer({ ok: true });
    render(<ScannerCapture {...props()} />);
    expect(screen.getByText(/envoie le code à votre adresse e-mail/).textContent).toContain('agent@snae.example');
    click('Obtenir le code');
    expect((await screen.findByText(/Code envoyé à/)).textContent).toMatch(/Code envoyé à agent@snae\.example\. Ouvrez votre boîte e-mail/);
    expect(callsTo(fetcher, '/pairing/mail')).toHaveLength(1);
    const [url, init] = callsTo(fetcher, '/pairing/mail')[0];
    expect(url).toBe('http://127.0.0.1:8765/pairing/mail');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' } });
    expect(JSON.parse(String(init.body))).toEqual({ email: 'agent@snae.example' });
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    expect(f.built).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Code de jumelage temporaire'), { target: { value: 'test-pairing-only' } }); click('Connecter');
    await screen.findByText(/Connecteur local connecté/);
    expect(screen.queryByText(/Code envoyé à/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Obtenir le code', exact: true })).toBeNull();
});

it('le connecteur dit pourquoi il n’envoie pas le code, et la saisie à la main reste possible', async () => {
    for (const [code, message] of [
        ['PAIRING_MAIL_DISABLED', /pas activé sur ce connecteur/], ['PAIRING_MAIL_RECIPIENT_REFUSED', /n’envoie pas de code à cette adresse/],
        ['PAIRING_MAIL_RATE_LIMITED', /Patientez une minute/], ['PAIRING_MAIL_FAILED', /pas pu envoyer l’e-mail/], ['TOKEN_EXPIRED', /a expiré/],
    ] as const) {
        mailAnswer({ ok: false, error: code });
        const { unmount } = render(<ScannerCapture {...props()} />);
        click('Obtenir le code');
        expect((await screen.findByRole('alert')).textContent).toMatch(message);
        expect(screen.queryByText(/Code envoyé à/)).toBeNull();
        expect((screen.getByRole('button', { name: 'Obtenir le code', exact: true }) as HTMLButtonElement).disabled).toBe(false);
        expect(screen.getByLabelText('Code de jumelage temporaire')).toBeTruthy();
        unmount();
    }
});

it('un connecteur qui n’est pas démarré se voit, sans rien afficher comme envoyé', async () => {
    mailAnswer(new TypeError('Failed to fetch'));
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Connecteur inaccessible/);
    expect(screen.queryByText(/Code envoyé à/)).toBeNull();
});

it('un compte sans adresse e-mail ne peut pas demander le code : le bouton est éteint et l’écran renvoie à la fenêtre du connecteur', () => {
    f.email = null;
    const fetcher = mailAnswer({ ok: true });
    render(<ScannerCapture {...props()} />);
    expect((screen.getByRole('button', { name: 'Obtenir le code', exact: true }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Votre compte n’a pas d’adresse e-mail/)).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
});

it('une adresse de connecteur interdite n’envoie rien : le code ne part que vers ce poste', async () => {
    const fetcher = mailAnswer({ ok: true });
    render(<ScannerCapture {...props()} />);
    fireEvent.change(screen.getByLabelText('Adresse du connecteur'), { target: { value: 'https://evil.example:8765' } });
    click('Obtenir le code');
    expect((await screen.findByRole('alert')).textContent).toMatch(/127\.0\.0\.1 avec port requis/);
    expect(fetcher).not.toHaveBeenCalled();
});

it('« Code envoyé » disparaît dès qu’une nouvelle demande échoue : l’écran ne montre jamais un succès et une erreur ensemble', async () => {
    mailAnswer({ ok: true });
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    await screen.findByText(/Code envoyé à/);
    mailAnswer(new TypeError('Failed to fetch'));
    fireEvent.change(screen.getByLabelText('Adresse du connecteur'), { target: { value: 'http://127.0.0.1:8766' } });
    click('Obtenir le code');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Connecteur inaccessible/);
    expect(screen.queryByText(/Code envoyé à/)).toBeNull();
    expect(screen.getByText(/envoie le code à votre adresse e-mail/)).toBeTruthy();
});

it('un courriel resté sur ce poste est annoncé comme tel : il n’arrivera dans aucune vraie boîte', async () => {
    mailAnswer({ ok: true, delivery: 'local' });
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    const note = await screen.findByText(/Code déposé dans le récepteur de courriel de développement/);
    expect(note.textContent).toMatch(/pour agent@snae\.example\. Il n’arrivera pas dans votre vraie boîte e-mail/);
    expect(screen.queryByText(/Ouvrez votre boîte e-mail/)).toBeNull();
    expect(screen.queryByText(/Code envoyé à/)).toBeNull();
});

it('un connecteur plus ancien, qui ne dit pas où va le courriel, est traité comme un envoi réel', async () => {
    // un connecteur d'avant la remise au serveur refuse la route inconnue : 403, comme tout appel sans code
    const fetcher = vi.fn(async (url: string) => String(url).endsWith('/pairing/request')
        ? { ok: false, json: async () => ({ error: 'CONNECTOR_ACCESS_DENIED' }) } : { ok: true, json: async () => ({ sent: true }) });
    vi.stubGlobal('fetch', fetcher);
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    expect((await screen.findByText(/Code envoyé à/)).textContent).toMatch(/Ouvrez votre boîte e-mail/);
});

// ---- la voie normale : le connecteur remet son code au serveur SNAE, qui l'envoie par le courrier de l'application
it('le serveur envoie le code : le connecteur ne rend qu’une référence, la page la présente au serveur avec sa session', async () => {
    const fetcher = mailAnswer({ ok: true }, { ref: REF });
    f.pairingMail.mockResolvedValue({ sent: true, delivery: 'remote' });
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    expect((await screen.findByText(/Code envoyé à/)).textContent).toMatch(/Code envoyé à agent@snae\.example\. Ouvrez votre boîte e-mail/);
    expect(f.pairingMail).toHaveBeenCalledTimes(1);
    expect(f.pairingMail).toHaveBeenCalledWith(REF, expect.any(AbortSignal));
    const [[url, init]] = callsTo(fetcher, '/pairing/request');
    expect(url).toBe('http://127.0.0.1:8765/pairing/request');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(JSON.parse(String(init.body))).toEqual({});
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    expect(callsTo(fetcher, '/pairing/mail')).toHaveLength(0);
});

it('un courrier d’application resté sur la machine locale est annoncé comme tel', async () => {
    mailAnswer({ ok: true }, { ref: REF });
    f.pairingMail.mockResolvedValue({ sent: true, delivery: 'local' });
    render(<ScannerCapture {...props()} />);
    click('Obtenir le code');
    expect((await screen.findByText(/Code déposé dans le récepteur de courriel de développement/)).textContent).toMatch(/pour agent@snae\.example/);
    expect(screen.queryByText(/Code envoyé à/)).toBeNull();
});

it('le serveur qui refuse l’envoi dit pourquoi, sans rien afficher comme envoyé', async () => {
    mailAnswer({ ok: true }, { ref: REF });
    for (const [error, message] of [
        [new ApiError(503, 'SCANNER_PAIRING_MAIL_NOT_CONFIGURED', 'Le courrier de l’application n’est pas réglé : le code ne peut pas être envoyé.'), /pas réglé/],
        [new ApiError(404, 'SCANNER_PAIRING_UNKNOWN', 'Cette demande de code n’existe plus (cinq minutes au plus).'), /n’existe plus/],
        [new ApiError(429, 'SCANNER_PAIRING_RATE_LIMITED', 'Un code vient déjà de vous être envoyé. Patientez avant d’en demander un autre.'), /Patientez/],
        [new ApiError(422, 'SCANNER_PAIRING_NO_ADDRESS', 'Votre compte n’a pas d’adresse e-mail : le code ne peut pas vous être envoyé.'), /pas d’adresse e-mail/],
    ] as const) {
        f.pairingMail.mockReset(); f.pairingMail.mockRejectedValue(error);
        const { unmount } = render(<ScannerCapture {...props()} />);
        click('Obtenir le code');
        expect((await screen.findByRole('alert')).textContent).toMatch(message);
        expect(screen.queryByText(/Code envoyé à|Code déposé/)).toBeNull();
        expect((screen.getByRole('button', { name: 'Obtenir le code', exact: true }) as HTMLButtonElement).disabled).toBe(false);
        unmount();
    }
});

it('une remise refusée par le connecteur se voit et ne retombe pas sur son courrier', async () => {
    for (const [code, message] of [
        ['PAIRING_RELAY_FAILED', /pas pu joindre le serveur SNAE/], ['PAIRING_RELAY_BUSY', /trop de demandes de jumelage/],
        ['PAIRING_RELAY_RATE_LIMITED', /Patientez quelques secondes/], ['TOKEN_EXPIRED', /a expiré/],
    ] as const) {
        const fetcher = mailAnswer({ ok: true }, { error: code });
        const { unmount } = render(<ScannerCapture {...props()} />);
        click('Obtenir le code');
        expect((await screen.findByRole('alert')).textContent).toMatch(message);
        expect(callsTo(fetcher, '/pairing/mail')).toHaveLength(0);
        expect(f.pairingMail).not.toHaveBeenCalled();
        unmount();
    }
});

it('une référence que le connecteur rend sous une mauvaise forme n’est jamais envoyée au serveur', async () => {
    for (const ref of ['', 'court', 'avec des espaces dedans ......', 12, null] as const) {
        const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ ref }) })); vi.stubGlobal('fetch', fetcher);
        const { unmount } = render(<ScannerCapture {...props()} />);
        click('Obtenir le code');
        expect((await screen.findByRole('alert')).textContent).toMatch(/Réponse du connecteur invalide/);
        expect(f.pairingMail).not.toHaveBeenCalled();
        unmount();
    }
});

// ---- « Connecter ce poste » : le connecteur ouvre lui-même la page jumelée, la page ne reçoit jamais le code
it('« Connecter ce poste » demande l’ouverture sans rien signer et ne montre ni ne reçoit aucun code', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ opened: true }) }));
    vi.stubGlobal('fetch', fetcher);
    render(<ScannerCapture {...props()} />);
    click('Connecter ce poste');
    expect((await screen.findByText(/s’ouvre dans une nouvelle fenêtre de ce poste/)).textContent).toMatch(/déjà connectée au scanner/);
    const [[url, init]] = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(url).toBe('http://127.0.0.1:8765/pairing/open');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(JSON.parse(String(init.body))).toEqual({});
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
    expect((screen.getByLabelText('Code de jumelage temporaire') as HTMLInputElement).value).toBe('');
});

it('« Connecter ce poste » avec un connecteur plus ancien renvoie vers « Obtenir le code »', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ error: 'CONNECTOR_ACCESS_DENIED' }) })));
    render(<ScannerCapture {...props()} />);
    click('Connecter ce poste');
    expect(await screen.findByText(/ne sait pas ouvrir la page tout seul/)).toBeTruthy();
});

it('« Connecter ce poste » dit pourquoi le connecteur n’a pas ouvert la page', async () => {
    for (const [error, message] of [
        ['AUTO_OPEN_DISABLED', /ouverture automatique n’est pas activée/],
        ['OPEN_RATE_LIMITED', /Patientez quelques secondes/],
        ['OPEN_FAILED', /pas pu ouvrir le navigateur de ce poste/],
    ] as const) {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ error }) })));
        const { unmount } = render(<ScannerCapture {...props()} />);
        click('Connecter ce poste');
        expect((await screen.findByRole('alert')).textContent).toMatch(message);
        expect(screen.queryByText(/s’ouvre dans une nouvelle fenêtre/)).toBeNull();
        unmount();
    }
});

// Connexion automatique : l'écran redemande le code au connecteur ; il ne le remet que si un scanner est détecté.
const claimAnswer = (answer: { code: string; address?: string } | { error: string }, status = 'error' in answer ? 409 : 200) => {
    const fetcher = vi.fn(async () => ({ ok: status === 200, status, json: async () => answer }));
    vi.stubGlobal('fetch', fetcher);
    return fetcher;
};

it('dès que le connecteur détecte un scanner, l’écran déjà ouvert se connecte tout seul, sans code ni nouvel onglet', async () => {
    f.request.mockImplementation(async (path: string) => path === '/health' ? { protocolVersion: 2, detection: true }
        : path === '/profiles' ? { items: [{ id: 'bureau', name: 'Bureau', sources: ['FLATBED'], resolutions: [300], pageSizes: ['A4'], colorModes: ['COLOR'] }] }
            : { items: [] });
    const fetcher = claimAnswer({ code: LINK_CODE, address: 'http://127.0.0.1:8766' });
    render(<ScannerCapture {...props()} />);
    expect(await screen.findByText(/Connecteur local connecté/)).toBeTruthy();
    expect(screen.getByText('Scanner détecté : connexion automatique faite.')).toBeTruthy();
    expect(f.built).toHaveBeenCalledWith('http://127.0.0.1:8766', LINK_CODE);
    expect(fetcher.mock.calls.map(call => (call as unknown as [string])[0])).toEqual(['http://127.0.0.1:8765/pairing/claim']);
    expect(sessionStorage.length).toBe(0);
});

it('sans scanner détecté, l’écran attend et le dit ; il ne se connecte pas', async () => {
    claimAnswer({ error: 'NO_SCANNER_DETECTED' });
    render(<ScannerCapture {...props()} />);
    expect(await screen.findByText(/En attente d’un scanner/)).toBeTruthy();
    expect(f.built).not.toHaveBeenCalled();
    expect(screen.queryByText(/Connecteur local connecté/)).toBeNull();
});

it('un connecteur qui ne propose pas la connexion automatique (désactivée, ancien) n’affiche rien et n’est plus redemandé', async () => {
    const fetcher = claimAnswer({ error: 'CONNECTOR_ACCESS_DENIED' }, 403);
    render(<ScannerCapture {...props()} />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/En attente d’un scanner/)).toBeNull();
    expect(f.built).not.toHaveBeenCalled();
});

it('un code remis mais refusé à la connexion se voit, et les demandes s’arrêtent', async () => {
    f.request.mockImplementation(async () => { throw new Error('Code de jumelage expiré ou incorrect.'); });
    const fetcher = claimAnswer({ code: LINK_CODE });
    render(<ScannerCapture {...props()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Code de jumelage expiré');
    expect(screen.queryByText(/Connecteur local connecté/)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
});
