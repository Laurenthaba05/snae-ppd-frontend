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
    return {
        commands,
        failures,
        value: {
            me: { user: { id: 'u', status: 'ACTIF', accountType: 'USER' }, grants: [] }, demo: false, epoch: 1,
            records: {
                myWork: async () => ({ baskets: [
                    { code: 'FICHIER_A_AJOUTER', total: 1, items: [document(1, { versionId: null })] },
                    { code: 'A_TERMINER', total: 1, items: [document(2)] },
                    { code: 'FICHIER_A_VALIDER', total: 0, items: [] },
                ] }),
                command: async (path: string) => {
                    commands.push(path);
                    const failing = [...failures].find(suffix => path.endsWith(suffix));
                    if (failing) { failures.delete(failing); throw new Error('refus'); }
                },
            },
            workflow: { inbox: async () => ({ items: [], page: 0, size: 20, hasMore: false }) },
        },
    };
});
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture.value }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: {} }) }));
vi.mock('../../src/core/policy', () => ({ canAnywhere: () => true }));
vi.mock('../../src/design/navigation', () => ({ moduleVisible: () => true }));
import { MyWorkPanel } from '../../src/ui/MyWork';

beforeEach(() => { fixture.commands.length = 0; fixture.failures.clear(); history.replaceState(null, '', '/app'); });
afterEach(cleanup);

it('range les documents par geste, ceux presque finis d’abord, sans montrer les listes vides', async () => {
    render(<MyWorkPanel />);
    await screen.findByText('Arrêté 2');
    const titles = screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    expect(titles).toEqual(['Prêts à terminer 1', 'Fichiers à ajouter 1']);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le fichier' }));
    expect(location.pathname + location.search).toBe('/app/documents/00000000-0000-4000-8000-000000000001?onglet=fichiers');
});

it('« Terminer » demande une confirmation, puis scelle et clôt', async () => {
    render(<MyWorkPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('ils ne se modifieront plus');
    expect(fixture.commands).toEqual([]);
    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find(button => button.textContent === 'Terminer')!);
    await screen.findByText('Document terminé.');
    expect(fixture.commands).toEqual([
        '/versions/10000000-0000-4000-8000-000000000002/seal', '/documents/00000000-0000-4000-8000-000000000002/close',
    ]);
});

it('si la clôture échoue, un nouvel essai clôt sans resceller', async () => {
    fixture.failures.add('/close');
    render(<MyWorkPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
    const confirm = () => Array.from(screen.getByRole('dialog').querySelectorAll('button')).find(button => button.textContent === 'Terminer')!;
    fireEvent.click(confirm());
    await screen.findByText(/la clôture n’a pas abouti/);
    fireEvent.click(confirm());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fixture.commands.filter(path => path.endsWith('/seal'))).toHaveLength(1);
    expect(fixture.commands.filter(path => path.endsWith('/close'))).toHaveLength(2);
});
