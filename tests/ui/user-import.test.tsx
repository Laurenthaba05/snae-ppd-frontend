import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ajouter des comptes en masse : le modèle à remplir, le contrôle ligne par ligne avant toute création, et les mots de passe provisoires remis une seule fois.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const IMPORT = '11111111-1111-4111-8111-111111111111';
const fixture = vi.hoisted(() => ({
    epoch: 1, api: { list: vi.fn() }, records: { transport: { request: vi.fn(), upload: vi.fn() } }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
import { UserImport } from '../../src/ui/UserImport';
import { prepareUserFile, userTemplate } from '../../src/core/userImport';
import { readSpreadsheet } from '../../src/core/spreadsheet';

const roles = [{ code: 'LECTEUR', name: 'Lecteur', scope: 'INSTITUTION' as const }, { code: 'AGENT', name: 'Agent', scope: 'DEPARTEMENT' as const }];
const row = (number: number, courriel: string, issues: { row: number; field: string; code: string; message: string }[] = []) =>
    ({ number, values: { prenom: 'Mariama', nom: 'Diallo', courriel, departement: '', role: 'Lecteur' }, issues });
const preview = (rows: ReturnType<typeof row>[]) => ({ id: IMPORT, context: { kind: 'UTILISATEURS', institutionId: INST, departmentId: null }, sourceSha256: 'abc', state: 'PREVIEW', expiresAt: '2026-12-08T10:00:00Z', valid: rows.every(r => !r.issues.length), rows, created: [] });

beforeEach(() => {
    fixture.epoch += 1;
    fixture.api.list.mockResolvedValue({ items: [{ id: 'd1', institutionId: INST, parentId: null, code: 'DAF', nom: 'Affaires', typeUnite: null, status: 'ACTIF', version: 0 }], page: 0, size: 100, hasMore: false });
    fixture.records.transport.upload.mockReset();
    fixture.records.transport.request.mockReset().mockImplementation(async (path: string) => {
        if (path === '/acquisition/capabilities') return { importsEnabled: true, userLoginsCreated: true };
        if (path.startsWith('/acquisition/imports/user-roles')) return roles;
        if (path.endsWith('/commit')) return { ...preview([row(2, 'mariama@essai.test')]), state: 'COMMITTED', created: [{ row: 2, reference: 'mariama@essai.test', id: 'u1' }], logins: [{ row: 2, name: 'Mariama Diallo', email: 'mariama@essai.test', temporaryPassword: 'Ab3d-Ef6h-Jk9m-Np2q' }] };
        throw new Error('inattendu ' + path);
    });
});

const csv = (text: string) => new File([text], 'comptes.csv', { type: 'text/csv' });
async function drop(file: File) {
    const input = await screen.findByLabelText('Fichier des utilisateurs') as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { files: [file] } });
}

describe('le fichier', () => {
    it('le modèle a la feuille « Donnees » en tête, avec les colonnes attendues', async () => {
        const bytes = userTemplate(roles, [{ code: 'DAF', nom: 'Affaires' }], false);
        const table = await readSpreadsheet({ name: 'modele.xlsx', size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
        expect(table).toEqual([['Prénom', 'Nom', 'Courriel', 'Direction', 'Rôle']]);
        expect(new TextDecoder().decode(bytes)).toContain('<sheet name="Donnees"');
    });

    it('le tableau est réécrit en texte simple, les numéros de ligne conservés', () => {
        expect(prepareUserFile([['Prénom', 'Nom', 'E-mail', 'Rôle'], ['Aïssatou', 'Barry "Aïcha"', 'a@essai.test', 'Lecteur']]))
            .toEqual({ csv: '"Prénom";"Nom";"Courriel";"Rôle"\r\n"Aïssatou";"Barry ""Aïcha""";"a@essai.test";"Lecteur"', count: 1 });
    });

    it('dit clairement ce qui cloche avant tout envoi', () => {
        const header = ['Prénom', 'Nom', 'Courriel', 'Rôle'];
        expect(() => prepareUserFile([header])).toThrow(/aucune personne/);
        expect(() => prepareUserFile([[...header, 'Téléphone'], ['A', 'B', 'c@d.test', 'R', '1']])).toThrow('Colonne non reconnue : « Téléphone »');
        expect(() => prepareUserFile([['Prénom', 'Nom'], ['A', 'B']])).toThrow('Colonnes manquantes : Courriel, Rôle.');
        expect(() => prepareUserFile([header, ['A', 'B', 'c@d.test', 'R'], ['', '', '', ''], ['A', 'B', 'e@d.test', 'R']])).toThrow('La ligne 3 est vide');
        expect(() => prepareUserFile([header, ...Array.from({ length: 201 }, (_, i) => ['A', 'B', i + '@d.test', 'R'])])).toThrow(/au plus 200/);
    });
});

describe('l’écran', () => {
    it('une seule erreur empêche toute création, et la ligne fautive est expliquée', async () => {
        fixture.records.transport.upload.mockResolvedValue(preview([row(2, 'mariama@essai.test'), row(3, 'x@essai.test', [{ row: 3, field: 'role', code: 'ROLE_SENSITIVE', message: 'Créez ce compte un par un.' }])]));
        render(<UserImport initialInstitutionId={INST} onClose={() => {}} onDone={() => {}} />);
        await drop(csv('Prénom;Nom;Courriel;Rôle\nMariama;Diallo;mariama@essai.test;Lecteur\nX;Y;x@essai.test;Admin'));
        expect(await screen.findByText('Créez ce compte un par un.')).toBeTruthy();
        expect(screen.getByText(/Aucun compte ne sera créé/)).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Créer 2 comptes' }) as HTMLButtonElement).disabled).toBe(true);
        const [path, file, fields] = fixture.records.transport.upload.mock.calls[0]!;
        expect(path).toBe('/acquisition/imports/preview');
        expect((file as File).name).toBe('comptes.csv');
        expect(fields).toEqual({ kind: 'UTILISATEURS', institutionId: INST, delimiter: ';' });
    });

    it('après confirmation, les mots de passe provisoires s’impriment, et on ne ferme qu’après les avoir remis', async () => {
        fixture.records.transport.upload.mockResolvedValue(preview([row(2, 'mariama@essai.test')]));
        const onDone = vi.fn(); const onClose = vi.fn();
        render(<UserImport initialInstitutionId={INST} onClose={onClose} onDone={onDone} />);
        await drop(csv('Prénom;Nom;Courriel;Rôle\nMariama;Diallo;mariama@essai.test;Lecteur'));
        expect(fixture.records.transport.request.mock.calls.some(call => String(call[0]).endsWith('/commit'))).toBe(false);
        fireEvent.click(await screen.findByRole('button', { name: 'Créer 1 compte' }));
        await screen.findByRole('button', { name: 'Imprimer les fiches' });
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('Ab3d-Ef6h-Jk9m-Np2q')).toBeTruthy();
        expect(document.querySelector('body > .print-sheet')?.textContent).toContain('Ab3d-Ef6h-Jk9m-Np2q');
        expect(onDone).toHaveBeenCalledTimes(1);
        const finish = within(dialog).getByRole('button', { name: 'Terminer' }) as HTMLButtonElement;
        expect(finish.disabled).toBe(true);
        fireEvent.click(within(dialog).getByRole('checkbox', { name: 'J’ai imprimé ou remis ces identifiants' }));
        expect(finish.disabled).toBe(false);
        fireEvent.click(finish);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('quand les accès partent par courriel, rien n’est à imprimer et la fenêtre se ferme', async () => {
        const base = fixture.records.transport.request.getMockImplementation()!;
        fixture.records.transport.request.mockImplementation(async (path: string) => {
            const answer = await base(path) as Record<string, unknown>;
            return path.endsWith('/commit') ? { ...answer, logins: [{ row: 2, name: 'Mariama Diallo', email: 'mariama@essai.test', temporaryPassword: null }] } : answer;
        });
        fixture.records.transport.upload.mockResolvedValue(preview([row(2, 'mariama@essai.test')]));
        const onClose = vi.fn();
        render(<UserImport initialInstitutionId={INST} onClose={onClose} onDone={vi.fn()} />);
        await drop(csv('Prénom;Nom;Courriel;Rôle\nMariama;Diallo;mariama@essai.test;Lecteur'));
        fireEvent.click(await screen.findByRole('button', { name: 'Créer 1 compte' }));
        await screen.findByText(/reçoivent par courriel/);
        expect(screen.queryByRole('button', { name: 'Imprimer les fiches' })).toBeNull();
        expect(screen.queryByText(/identifiant habituel/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
