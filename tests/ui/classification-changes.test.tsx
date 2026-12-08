import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ClassificationNode } from '../../src/core/types';

const A = '12345678-1234-4234-8234-123456789012';
const B = '22345678-1234-4234-8234-123456789012';
const C = '32345678-1234-4234-8234-123456789012';
const INSTITUTION = '42345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    classification: { updateNode: vi.fn(), moveNode: vi.fn(), createNode: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { ClassificationImport } from '../../src/ui/ClassificationImport';
import { EditNodeButton } from '../../src/ui/ClassificationNodeEdit';
import { MoveNodeButton } from '../../src/ui/ClassificationNodeMove';

const node = (id: string, parentId: string | null, code: string, libelle: string): ClassificationNode => ({
    id, parentId, institutionId: INSTITUTION, code, libelle, description: null, typeNoeud: 'SERIE', statut: 'ACTIF', ordre: null,
    dateDebutValidite: null, dateFinValidite: null, versionLock: 3
});
const nodes = [node(A, null, '1', 'Administration'), node(B, A, '1.1', 'Courrier'), node(C, null, '2', 'Finances')];

beforeEach(() => {
    fixture.classification.updateNode.mockResolvedValue(nodes[0]);
    fixture.classification.moveNode.mockResolvedValue(nodes[1]);
    fixture.classification.createNode.mockImplementation(async (body: { code: string }) => ({ id: 'new-' + body.code }));
});

it('modifier une rubrique envoie la version lue et les nouvelles valeurs', async () => {
    const changed = vi.fn();
    render(<EditNodeButton node={nodes[0]!} onChanged={changed}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    fireEvent.change(screen.getByLabelText('Intitulé'), { target: { value: 'Administration générale' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(fixture.classification.updateNode).toHaveBeenCalledWith(A, expect.objectContaining({
        expectedVersion: 3, libelle: 'Administration générale', code: '1', ordre: null
    }));
});

it('déplacer n’offre ni la rubrique ni sa branche, et demande un motif', async () => {
    const changed = vi.fn();
    render(<MoveNodeButton node={nodes[0]!} nodes={nodes} onChanged={changed}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer' }));
    expect(screen.getByText(/rubrique rangée sous elle la suit/)).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Courrier/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /Administration/ })).toBeNull();
    const confirm = screen.getByRole('button', { name: 'Déplacer la rubrique' }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Ranger sous'), { target: { value: C } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motif du déplacement'), { target: { value: 'nouveau plan' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(fixture.classification.moveNode).toHaveBeenCalledWith(A, { expectedVersion: 3, parentId: C, reason: 'nouveau plan' });
});

it('l’import montre ce qui sera fait avant de créer, puis crée les parents d’abord', async () => {
    const done = vi.fn();
    render(<ClassificationImport nodes={nodes} institutionId={INSTITUTION} onClose={vi.fn()} onDone={done}/>);
    const csv = 'Code;Intitulé;Code du parent\n3.1;Contrats;3\n3;Juridique;\n2;Finances;\n4;;\n';
    const bytes = new TextEncoder().encode(csv);
    const file = { name: 'plan.csv', size: bytes.length, arrayBuffer: async () => bytes.buffer } as unknown as File;
    fireEvent.drop(screen.getByText('Choisir un fichier').closest('label')!, { dataTransfer: { files: [file] } });

    expect(await screen.findByText('Intitulé manquant.')).toBeTruthy();
    expect(screen.getByText('Déjà dans le plan : rien à faire.')).toBeTruthy();
    expect(fixture.classification.createNode).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Créer les rubriques' }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(fixture.classification.createNode.mock.calls.map(call => call[0].code)).toEqual(['3', '3.1']);
    expect(fixture.classification.createNode.mock.calls[1]![0]).toMatchObject({ parentId: 'new-3', institutionId: INSTITUTION });
});
