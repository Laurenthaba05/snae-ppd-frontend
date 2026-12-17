import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => {
    const document = (n: number, more: Record<string, unknown> = {}) => ({
        documentId: `00000000-0000-4000-8000-00000000000${n}`, reference: `REF-${n}`, title: `Arrêté ${n}`,
        createdAt: '2026-12-01T10:00:00Z', versionId: `10000000-0000-4000-8000-00000000000${n}`, sealed: false, ...more,
    });
    const commands: string[] = [];
    const failures = new Set<string>();
    /** des listes de plus que le serveur renvoie, selon l'essai */
    const extra: unknown[] = [];
    const node = (id: string, statut = 'ACTIF') => ({
        id, institutionId: null, code: id.toUpperCase(), libelle: `Rubrique ${id}`, statut,
        dateDebutValidite: null, dateFinValidite: null,
    });
    /** ce que le serveur dit du classement ; chaque essai le règle à son besoin */
    const filing = { classificationNodeId: null as string | null, mayClassify: true, nodes: [] as ReturnType<typeof node>[] };
    const run = (path: string) => {
        commands.push(path);
        const failing = [...failures].find(suffix => path.endsWith(suffix));
        if (failing) { failures.delete(failing); throw new Error('refus'); }
    };
    return {
        commands,
        failures,
        extra,
        document,
        filing,
        node,
        value: {
            me: { user: { id: 'u', status: 'ACTIF', accountType: 'USER' }, grants: [] }, demo: false, epoch: 1,
            records: {
                myWork: async () => ({ baskets: [
                    { code: 'FICHIER_A_AJOUTER', total: 1, items: [document(1, { versionId: null })] },
                    { code: 'A_TERMINER', total: 1, items: [document(2)] },
                    { code: 'FICHIER_A_VALIDER', total: 0, items: [] },
                    ...extra,
                ] }),
                command: async (path: string) => run(path),
                document: async () => ({
                    institutionId: 'i', departmentId: null, classificationNodeId: filing.classificationNodeId,
                }),
                classify: async (id: string, nodeId: string) => run(`/documents/${id}/classification/${nodeId}`),
                pendingTypeProposals: async () => ({ total: 0, items: [] }),
            },
            classification: { nodes: async () => filing.nodes },
            workflow: { inbox: async () => ({ items: [], page: 0, size: 20, hasMore: false }) },
        },
    };
});
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture.value }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: {} }) }));
vi.mock('../../src/core/policy', () => ({ canAnywhere: () => true, can: () => fixture.filing.mayClassify }));
vi.mock('../../src/design/navigation', () => ({ moduleVisible: () => true }));
import { MyWorkPanel } from '../../src/ui/MyWork';

beforeEach(() => {
    fixture.commands.length = 0;
    fixture.failures.clear();
    fixture.extra.length = 0;
    Object.assign(fixture.filing, { classificationNodeId: 'deja', mayClassify: true, nodes: [] });
    history.replaceState(null, '', '/app');
});
afterEach(cleanup);

const SEAL = '/versions/10000000-0000-4000-8000-000000000002/seal';
const CLOSE = '/documents/00000000-0000-4000-8000-000000000002/close';
const confirm = () => Array.from(screen.getByRole('dialog').querySelectorAll('button'))
    .find(button => button.textContent === 'Terminer')!;
/** ouvre la fenêtre « Terminer » ; le bouton ne s'active qu'une fois le document lu */
const openFinish = async () => {
    render(<MyWorkPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
};
const whenReady = () => waitFor(() => expect(confirm().disabled).toBe(false));

it('range les documents par geste, ceux presque finis d’abord, sans montrer les listes vides', async () => {
    render(<MyWorkPanel />);
    await screen.findByText('Arrêté 2');
    const titles = screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    expect(titles).toEqual(['Prêts à terminer 1', 'Fichiers à ajouter 1']);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le fichier' }));
    expect(location.pathname + location.search).toBe('/app/documents/00000000-0000-4000-8000-000000000001?onglet=fichiers');
});

it('un type à confirmer s’ouvre sur la description de la fiche, pas sur ses fichiers', async () => {
    fixture.extra.push({ code: 'TYPE_A_CONFIRMER', total: 1, items: [fixture.document(3)] });
    render(<MyWorkPanel />);
    await screen.findByText('Arrêté 3');
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent))
        .toEqual(['Prêts à terminer 1', 'Types à confirmer 1', 'Fichiers à ajouter 1']);
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier le type' }));
    expect(location.pathname + location.search).toBe('/app/documents/00000000-0000-4000-8000-000000000003');
});

it('plusieurs types à confirmer : un bouton ouvre la liste ; un seul type : pas de bouton', async () => {
    fixture.extra.push({ code: 'TYPE_A_CONFIRMER', total: 1, items: [fixture.document(3)] });
    const { unmount } = render(<MyWorkPanel />);
    await screen.findByText('Arrêté 3');
    expect(screen.queryByRole('button', { name: 'Confirmer plusieurs types d’un coup' })).toBeNull();
    unmount();
    fixture.extra.length = 0;
    fixture.extra.push({ code: 'TYPE_A_CONFIRMER', total: 2, items: [fixture.document(3), fixture.document(4)] });
    render(<MyWorkPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer plusieurs types d’un coup' }));
    expect(screen.getByRole('dialog').textContent).toContain('Confirmer plusieurs types');
});

it('« Terminer » demande une confirmation, puis scelle et clôt', async () => {
    await openFinish();
    await whenReady();
    expect(screen.getByRole('dialog').textContent).toContain('ils ne se modifieront plus');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(fixture.commands).toEqual([]);
    fireEvent.click(confirm());
    await screen.findByText('Document terminé.');
    expect(fixture.commands).toEqual([SEAL, CLOSE]);
});

it('si la clôture échoue, un nouvel essai clôt sans resceller', async () => {
    fixture.failures.add('/close');
    await openFinish();
    await whenReady();
    fireEvent.click(confirm());
    await screen.findByText(/la clôture n’a pas abouti/);
    fireEvent.click(confirm());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fixture.commands).toEqual([SEAL, CLOSE, CLOSE]);
});

it('document non classé : le classement est exigé, puis enregistré avant de sceller', async () => {
    Object.assign(fixture.filing, { classificationNodeId: null, nodes: [fixture.node('a'), fixture.node('vieux', 'INACTIF')] });
    await openFinish();
    const select = await screen.findByRole('combobox') as HTMLSelectElement;
    expect(Array.from(select.options).map(option => option.value)).toEqual(['', 'a']);
    expect(confirm().disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'a' } });
    fireEvent.click(confirm());
    await screen.findByText('Document terminé.');
    expect(fixture.commands).toEqual(['/documents/00000000-0000-4000-8000-000000000002/classification/a', SEAL, CLOSE]);
});

it('classement refusé : rien n’est figé', async () => {
    Object.assign(fixture.filing, { classificationNodeId: null, nodes: [fixture.node('a')] });
    fixture.failures.add('/classification/a');
    await openFinish();
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'a' } });
    fireEvent.click(confirm());
    await screen.findByRole('alert');
    expect(fixture.commands.filter(path => path === SEAL || path === CLOSE)).toEqual([]);
});

it.each([
    ['sans le droit de classer', { mayClassify: false }, /votre habilitation ne permet pas/],
    ['sans rubrique disponible', { nodes: [] }, /aucune rubrique disponible/],
])('document non classé %s : on prévient, sans bloquer', async (_case, settings, warning) => {
    Object.assign(fixture.filing, { classificationNodeId: null }, settings);
    await openFinish();
    await screen.findByText(warning);
    await whenReady();
    fireEvent.click(confirm());
    await screen.findByText('Document terminé.');
    expect(fixture.commands).toEqual([SEAL, CLOSE]);
});
