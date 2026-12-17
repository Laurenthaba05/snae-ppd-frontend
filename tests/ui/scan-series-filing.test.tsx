import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Ranger une série de scans dans de nouveaux documents : un seul document, ou un par scan dans un même dossier, jusqu'à « Terminer ».
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const TYPE = '33333333-3333-4333-8333-333333333333';
const DOSSIER = '66666666-6666-4666-8666-666666666666';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { institutionId: '97571d20-3f49-497e-a185-dac22208eb3f' } } as unknown, denied: new Set<string>(),
    codification: null as unknown,
    classification: { nodes: vi.fn() },
    records: {
        documentTypes: vi.fn(), command: vi.fn(), versions: vi.fn(), uploadContent: vi.fn(), ingestion: vi.fn(), files: vi.fn(), dossier: vi.fn(),
    },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({
    can: (_me: unknown, permission: string) => !fixture.denied.has(permission), canAnywhere: () => false, platform: () => false,
}));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn(), usePath: () => '/app/acquisition' }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    ArchiveRecordPicker: ({ onChange }: { onChange: (id: string) => void }) =>
        <button type="button" aria-label="Choisir le dossier" onClick={() => onChange(DOSSIER)}>Dossier</button>,
}));
vi.mock('../../src/ui/FinishDialog', () => ({
    FinishDialog: ({ item, onDone, onClose }: { item: { documentId: string; title: string }; onDone: () => void; onClose: () => void }) =>
        <div role="dialog" aria-label="Terminer le document"><p>{'Terminer ' + item.documentId + ' / ' + item.title}</p>
            <button type="button" onClick={onDone}>Confirmer la fin</button><button type="button" onClick={onClose}>Retour</button></div>,
}));
import { navigate } from '../../src/ui/navigation';
import { ScanSeriesFiling } from '../../src/ui/ScanSeriesFiling';
import type { SeriesFile, SeriesScan } from '../../src/ui/useScanSeries';

const capabilities = { importsEnabled: true, extractionEnabled: false, workerEnabled: false, maxImportBytes: 1, maxImportRows: 1 };
const scan = (id: string, pages = 2): SeriesScan => ({ id, file: new File(['pdf ' + id], 'scan-' + id + '.pdf', { type: 'application/pdf' }), pages, bytes: 10, dpi: 300 });
const assembled = new File(['assemblé'], 'serie-1.pdf', { type: 'application/pdf' });
const ready: SeriesFile = { status: 'READY', file: assembled };
const three = [scan('a'), scan('b'), scan('c')];

// les identifiants sont de vrais UUID (le client les contrôle) : le document en 1…, sa version en 2…, son fichier en 3…
const uid = (kind: number, rank: number) => kind + '0000000-0000-4000-8000-' + String(rank).padStart(12, '0');
const versionOf = (documentId: string) => '2' + documentId.slice(1);
const fileOf = (documentId: string) => '3' + documentId.slice(1);
let created = 0;
const render3 = (scans = three, file: SeriesFile = ready, onStarted = vi.fn(), onAnother = vi.fn(), onReopened = vi.fn()) => ({
    onStarted, onAnother, onReopened,
    ...render(<ScanSeriesFiling scans={scans} file={file} capabilities={capabilities} onStarted={onStarted} onReopened={onReopened}
        onAnother={onAnother} pollMs={1} />),
});
const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const fillOut = async (title = 'Contrat', reference = 'REF-1') => {
    await screen.findByRole('option', { name: 'Acte administratif' });
    fireEvent.change(field(/Cote ou référence/), { target: { value: reference } });
    fireEvent.change(field(/^Titre( \*| commun)$/), { target: { value: title } });
    fireEvent.change(field(/^Type de document/), { target: { value: TYPE } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Ajouter et continuer' }));
const sentTo = (path: string) => fixture.records.command.mock.calls.filter(call => call[0] === path);

beforeEach(() => {
    created = 0;
    fixture.epoch += 1;
    fixture.denied.clear();
    fixture.codification = null;
    localStorage.clear();
    vi.mocked(navigate).mockReset();
    fixture.records.documentTypes.mockReset().mockResolvedValue([{ id: TYPE, code: 'ACTE', label: 'Acte administratif' }]);
    fixture.classification.nodes.mockReset().mockResolvedValue([]);
    fixture.records.command.mockReset().mockImplementation(async (path: string) => path === '/documents' ? { id: uid(1, ++created) } : {});
    fixture.records.versions.mockReset().mockImplementation(async (documentId: string) => [{ id: versionOf(documentId), documentId, number: 1, sealed: false }]);
    fixture.records.uploadContent.mockReset().mockImplementation(async (versionId: string) =>
        ({ id: 'ing-' + versionId, status: 'COMPLETED', fileId: fileOf(versionId), resultCode: null }));
    fixture.records.ingestion.mockReset();
    fixture.records.dossier.mockReset().mockResolvedValue({ id: DOSSIER, institutionId: INST, departmentId: null });
    fixture.records.files.mockReset().mockImplementation(async (versionId: string) =>
        [{ id: fileOf(versionId), versionId, scanStatus: 'CLEAN', state: 'QUARANTINED', master: false }]);
});

it('avec plusieurs scans, deux façons de ranger : un seul document de toutes les pages, ou un par scan', async () => {
    render3();
    const modes = screen.getByRole('group', { name: 'Comment ranger ces scans ?' });
    expect((within(modes).getByLabelText(/Un seul document de 6 pages/) as HTMLInputElement).checked).toBe(true);
    expect(within(modes).getByText('3 documents, tous rangés dans le même dossier.')).toBeTruthy();
    expect(screen.getByText(/3 scans · 6 pages/)).toBeTruthy();
    expect(screen.queryByText(/Titre \(1\/3\)/)).toBeNull();
    expect(screen.queryByRole('group', { name: 'Titre de chaque document' })).toBeNull();
    fireEvent.click(within(modes).getByLabelText(/Un document par scan/));
    expect(screen.getByRole('group', { name: 'Titre de chaque document' })).toBeTruthy();
    expect(screen.getByText(/Laissez un champ vide pour reprendre le titre commun/)).toBeTruthy();
    expect(screen.getAllByLabelText(/^Titre du scan/)).toHaveLength(3);
});

it('des scans issus d’un découpage se rangent d’office un document par scan, sans empêcher de changer d’avis', async () => {
    const parts = [{ ...scan('a', 1), split: true }, { ...scan('b', 2), split: true }, { ...scan('c', 3), split: true }];
    render3(parts);
    const modes = screen.getByRole('group', { name: 'Comment ranger ces scans ?' });
    await waitFor(() => expect((within(modes).getByLabelText(/Un document par scan/) as HTMLInputElement).checked).toBe(true));
    expect((within(modes).getByLabelText(/Un seul document de 6 pages/) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(modes).getByLabelText(/Un seul document de 6 pages/));
    expect((within(modes).getByLabelText(/Un seul document de 6 pages/) as HTMLInputElement).checked).toBe(true);
});

it('un seul scan : pas de choix de rangement, et le fichier du scan est envoyé tel quel', async () => {
    render3([scan('a', 1)], { status: 'READY', file: scan('a', 1).file });
    expect(screen.queryByRole('group', { name: 'Comment ranger ces scans ?' })).toBeNull();
    await fillOut('Note de service');
    submit();
    await screen.findByText('Le document est ajouté.');
    expect(sentTo('/documents')).toHaveLength(1);
    expect(sentTo('/documents')[0]![1]).toMatchObject({ title: 'Note de service', reference: 'REF-1', typeDocumentId: TYPE, origin: 'NUMERISE' });
    expect(fixture.records.uploadContent.mock.calls[0]![1].name).toBe('Note de service.pdf');
    expect(fixture.records.uploadContent.mock.calls[0]![2]).toBe('MAITRE_CONSERVATION');
});

it('un seul document de plusieurs scans : le fichier assemblé est créé, envoyé, validé, puis on peut terminer', async () => {
    const view = render3();
    await fillOut();
    submit();
    await screen.findByText('Le document est ajouté.');
    expect(view.onStarted).toHaveBeenCalledTimes(1);
    expect(sentTo('/documents')).toHaveLength(1);
    const sent = fixture.records.uploadContent.mock.calls[0]![1] as File;
    expect(sent.name).toBe('Contrat.pdf');
    expect(await sent.text()).toBe('assemblé');
    expect(sentTo('/files/' + fileOf(uid(1, 1)) + '/validate-master')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(screen.getByText('Terminer ' + uid(1, 1) + ' / Contrat')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer la fin' }));
    await screen.findByText(/scellés et clos/);
    expect(screen.queryByRole('button', { name: 'Terminer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Scanner une autre série' }));
    expect(view.onAnother).toHaveBeenCalledTimes(1);
});

it('un document par scan demande le dossier, puis crée les documents l’un après l’autre, titres numérotés, références numérotées', async () => {
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut();
    submit();
    expect((await screen.findByRole('alert')).textContent).toContain('Choisissez le dossier');
    expect(sentTo('/documents')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    const bodies = sentTo('/documents').map(call => call[1] as { title: string; reference: string; dossierId: string });
    expect(bodies.map(body => body.title)).toEqual(['Contrat (1/3)', 'Contrat (2/3)', 'Contrat (3/3)']);
    expect(bodies.map(body => body.reference)).toEqual(['REF-1', 'REF-1-2', 'REF-1-3']);
    expect(bodies.every(body => body.dossierId === DOSSIER)).toBe(true);
    expect(fixture.records.uploadContent.mock.calls.map(call => call[1].name)).toEqual(['Contrat (1-3).pdf', 'Contrat (2-3).pdf', 'Contrat (3-3).pdf']);
    expect(await (fixture.records.uploadContent.mock.calls[1]![1] as File).text()).toBe('pdf b');
    // chaque document est entièrement fini avant que le suivant soit créé
    const order = fixture.records.command.mock.calls.map(call => String(call[0]));
    expect(order.filter(path => path === '/documents' || path.endsWith('/validate-master')).map(path => path.split('/').pop())).toEqual(
        ['documents', 'validate-master', 'documents', 'validate-master', 'documents', 'validate-master']);
    fireEvent.click(screen.getByRole('button', { name: 'Terminer les 3 documents' }));
    for (const rank of [1, 2, 3]) {
        expect(screen.getByText('Terminer ' + uid(1, rank) + ' / Contrat (' + rank + '/3)')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Confirmer la fin' }));
    }
    await screen.findByText(/scellés et clos/);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le dossier' }));
    expect(navigate).toHaveBeenCalledWith('/app/dossiers/' + DOSSIER);
});

it('la référence des documents suivants vient du modèle de codification quand il en propose une', async () => {
    const proposal = vi.fn().mockResolvedValueOnce({ code: 'DOC-0002' }).mockResolvedValueOnce({ code: 'DOC-0003' });
    fixture.codification = { proposal, model: vi.fn().mockResolvedValue(null) };
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut('Courrier', 'DOC-0001');
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    expect(sentTo('/documents').map(call => (call[1] as { reference: string }).reference)).toEqual(['DOC-0001', 'DOC-0002', 'DOC-0003']);
    expect(proposal).toHaveBeenCalledWith('DOCUMENT', INST, DOSSIER, null, undefined, null);
});

it('un document qui s’arrête se réessaie ou se laisse de côté, sans bloquer les suivants', async () => {
    const send = fixture.records.uploadContent;
    send.mockImplementationOnce(async (versionId: string) => ({ id: 'ing-' + versionId, status: 'COMPLETED', fileId: fileOf(versionId) }))
        .mockRejectedValueOnce(new Error('Réseau coupé'));
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut();
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    submit();
    await screen.findByText('Réseau coupé');
    expect(sentTo('/documents')).toHaveLength(2);
    expect(screen.getByText(/En attente : ce document sera ajouté après le précédent/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Passer ce document' }));
    await screen.findByText('2 documents sur 3 ont été ajoutés.');
    expect(screen.getByText(/créé sans fichier/)).toBeTruthy();
    expect(sentTo('/documents')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Terminer les 2 documents' })).toBeTruthy();
});

it('sans le droit de valider, le fichier reste à valider et rien ne se termine', async () => {
    fixture.denied.add('FILE_VALIDATE_MASTER');
    render3([scan('a', 1)], { status: 'READY', file: scan('a', 1).file });
    expect(screen.queryByLabelText(/Valider le fichier tout de suite/)).toBeNull();
    await fillOut();
    submit();
    await screen.findByText('Le document est ajouté.');
    expect(sentTo('/files/' + fileOf(uid(1, 1)) + '/validate-master')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Terminer/ })).toBeNull();
});

it('tant que les scans s’assemblent, on ne peut pas ranger en un seul document ; un document par scan n’attend rien', async () => {
    render3(three, { status: 'WORKING', done: 2, total: 6 });
    expect(screen.getByText('Assemblage du document en cours…')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Ajouter et continuer' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    expect((screen.getByRole('button', { name: 'Ajouter et continuer' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('Assemblage du document en cours…')).toBeNull();
});

it('un assemblage qui a échoué le dit, et propose de ranger un document par scan', async () => {
    render3(three, { status: 'FAILED', error: new Error('Mémoire insuffisante') });
    expect(screen.getByText(/n’ont pas pu être assemblés en un seul document/)).toBeTruthy();
    expect(screen.getByText('Mémoire insuffisante')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Ajouter et continuer' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Ajouter et continuer' }) as HTMLButtonElement).disabled).toBe(false));
});

it('un document par scan dans un dossier d’un département : chaque document part avec le département du dossier', async () => {
    const DEPARTMENT = '77777777-7777-4777-8777-777777777777';
    fixture.records.dossier.mockResolvedValue({ id: DOSSIER, institutionId: INST, departmentId: DEPARTMENT });
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut();
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    await screen.findByText(/même département/);
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    expect(sentTo('/documents').map(call => (call[1] as { departmentId: string }).departmentId)).toEqual([DEPARTMENT, DEPARTMENT, DEPARTMENT]);
});

it('si la création est refusée avant que rien n’existe, on revient corriger le formulaire, qui garde ce qui était saisi', async () => {
    fixture.records.command.mockRejectedValueOnce(new Error('Le document n’est pas dans le même département que le dossier.'));
    const view = render3();
    await fillOut('Marché 2026', 'MP-7');
    submit();
    await screen.findByText(/pas dans le même département que le dossier/);
    expect(view.onStarted).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger le formulaire' }));
    expect(view.onReopened).toHaveBeenCalledTimes(1);
    expect(field(/^Titre \*$/).value).toBe('Marché 2026');
    expect(field(/Cote ou référence/).value).toBe('MP-7');
    submit();
    await screen.findByText('Le document est ajouté.');
    expect(sentTo('/documents')).toHaveLength(2);
});

it('une fois un document créé, on ne revient plus au formulaire : le déroulé continue', async () => {
    fixture.records.uploadContent.mockRejectedValue(new Error('Réseau coupé'));
    render3();
    await fillOut();
    submit();
    await screen.findByText('Réseau coupé');
    expect(sentTo('/documents')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Corriger le formulaire' })).toBeNull();
});

it('un document par scan : chaque scan peut avoir son titre ; un champ vide reprend le titre commun numéroté', async () => {
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut('Contrat', 'REF-1');
    expect(field(/Titre du scan 2/).placeholder).toBe('Contrat (2/3)');
    fireEvent.change(field(/Titre du scan 1/), { target: { value: 'Annexe financière' } });
    fireEvent.change(field(/Titre du scan 3/), { target: { value: 'Avenant 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    expect(sentTo('/documents').map(call => (call[1] as { title: string }).title)).toEqual(['Annexe financière', 'Contrat (2/3)', 'Avenant 2']);
});

it('si chaque scan a son titre, le titre commun n’est plus exigé ; s’il en manque un, il l’est', async () => {
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await fillOut('', 'REF-1');
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    fireEvent.change(field(/Titre du scan 1/), { target: { value: 'Facture 1' } });
    fireEvent.change(field(/Titre du scan 2/), { target: { value: 'Facture 2' } });
    expect(field(/Titre du scan 3/).placeholder).toBe('Titre du document 3');
    submit();
    expect((await screen.findByRole('alert')).textContent).toContain('Saisissez le titre du document.');
    expect(sentTo('/documents')).toHaveLength(0);
    fireEvent.change(field(/Titre du scan 3/), { target: { value: 'Facture 3' } });
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    expect(sentTo('/documents').map(call => (call[1] as { title: string }).title)).toEqual(['Facture 1', 'Facture 2', 'Facture 3']);
});

it('le titre écrit pour un scan le suit quand la série change d’ordre, et n’existe plus en un seul document', async () => {
    const [a, b, c] = three;
    const props = { file: ready, capabilities, onStarted: vi.fn(), onReopened: vi.fn(), onAnother: vi.fn(), pollMs: 1 };
    const view = render(<ScanSeriesFiling scans={[a!, b!, c!]} {...props} />);
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    await screen.findByRole('option', { name: 'Acte administratif' });
    fireEvent.change(field(/Titre du scan 1/), { target: { value: 'Écrit pour A' } });
    view.rerender(<ScanSeriesFiling scans={[c!, a!, b!]} {...props} />);
    expect(field(/Titre du scan 1/).value).toBe('');
    expect(field(/Titre du scan 2/).value).toBe('Écrit pour A');
    fireEvent.click(screen.getByLabelText(/Un seul document de 6 pages/));
    expect(screen.queryByLabelText(/Titre du scan/)).toBeNull();
});

it('un seul document : le fichier prend le titre ; la personne peut écrire un autre nom, montré tel qu’il sera enregistré', async () => {
    render3();
    await fillOut('Marché 4471/2026 : achat', 'REF-1');
    expect(screen.getByText('Marché 4471-2026 achat.pdf')).toBeTruthy();
    expect(screen.getByText('Le nom ne change plus après l’envoi.')).toBeTruthy();
    const name = screen.getByLabelText(/^Nom du fichier/) as HTMLInputElement;
    expect(name.placeholder).toBe('Marché 4471-2026 achat');
    fireEvent.change(name, { target: { value: 'Facture 4471.PDF' } });
    expect(screen.getByText('Facture 4471.pdf')).toBeTruthy();
    submit();
    await screen.findByText('Le document est ajouté.');
    expect((fixture.records.uploadContent.mock.calls[0]![1] as File).name).toBe('Facture 4471.pdf');
    expect(sentTo('/documents')[0]![1]).toMatchObject({ title: 'Marché 4471/2026 : achat' });
});

it('un document par scan : chaque ligne montre le fichier tiré de son titre, et il part sous ce nom', async () => {
    render3();
    fireEvent.click(screen.getByLabelText(/Un document par scan/));
    expect(screen.queryByLabelText(/^Nom du fichier/)).toBeNull();
    await fillOut('Dossier', 'REF-1');
    fireEvent.change(field(/Titre du scan 2/), { target: { value: 'Annexe n° 2 / plan' } });
    expect(screen.getByText('Dossier (1-3).pdf')).toBeTruthy();
    expect(screen.getByText('Annexe n° 2 - plan.pdf')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choisir le dossier' }));
    submit();
    await screen.findByText('Les 3 documents sont ajoutés.');
    expect(fixture.records.uploadContent.mock.calls.map(call => call[1].name)).toEqual(['Dossier (1-3).pdf', 'Annexe n° 2 - plan.pdf', 'Dossier (3-3).pdf']);
});
