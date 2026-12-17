import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => {
    const item = (id: string, strength: string, more: Record<string, unknown> = {}) => ({
        documentId: id, reference: `REF-${id}`, title: `Pièce ${id}`, createdAt: '2026-12-01T10:00:00Z',
        currentType: { id: 't-note', code: 'NOTE', label: 'Note' }, suggested: { id: 't-arrete', code: 'ARRETE', label: 'Arrêté' },
        strength, score: 80, revision: id.repeat(64).slice(0, 64), expectedVersion: 3, ...more,
    });
    const state = {
        items: [] as ReturnType<typeof item>[],
        total: 0,
        calls: [] as { body: { items: { documentId: string; expectedVersion: number; revision: string }[] }; key: string }[],
        answer: null as null | ((body: { items: { documentId: string }[] }) => unknown),
        failOnce: false,
    };
    return {
        item,
        state,
        value: {
            epoch: 1,
            records: {
                pendingTypeProposals: async () => ({ total: state.total || state.items.length, items: state.items }),
                confirmTypes: async (body: { items: { documentId: string; expectedVersion: number; revision: string }[] }, key: string) => {
                    state.calls.push({ body, key });
                    if (state.failOnce) { state.failOnce = false; throw new Error('réseau coupé'); }
                    return state.answer!(body);
                },
            },
        },
    };
});
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture.value }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: 'i' } }) }));
import { ConfirmTypesDialog } from '../../src/ui/ConfirmTypesDialog';

const allConfirmed = (body: { items: { documentId: string }[] }) => ({
    confirmed: body.items.length, refused: 0,
    outcomes: body.items.map(i => ({ documentId: i.documentId, status: 'CONFIRMED', code: null, message: null })),
});

beforeEach(() => {
    Object.assign(fixture.state, { total: 0, calls: [], answer: allConfirmed, failOnce: false });
    fixture.state.items = [fixture.item('a', 'FORTE'), fixture.item('b', 'MOYENNE'), fixture.item('c', 'FORTE')];
});
afterEach(cleanup);

const open = async (onConfirmed = vi.fn()) => {
    render(<ConfirmTypesDialog onClose={() => undefined} onConfirmed={onConfirmed} />);
    await screen.findByText('Pièce a');
    return onConfirmed;
};
const submit = () => screen.getByRole('button', { name: /^Confirmer (\d+ types?|les types cochés)$/ }) as HTMLButtonElement;

it('la liste montre le type actuel, le type proposé et la fiabilité, sans rien cocher d’avance', async () => {
    await open();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Note')).toBeTruthy();
    expect(within(rows[0]).getByText('Arrêté')).toBeTruthy();
    expect(within(rows[0]).getByText('Très nette')).toBeTruthy();
    expect(within(rows[1]).getByText('À vérifier')).toBeTruthy();
    expect(screen.getAllByRole('checkbox').every(box => !(box as HTMLInputElement).checked)).toBe(true);
    expect(submit().disabled).toBe(true);
});

it('un geste coche les propositions très nettes ; la confirmation n’envoie que les cochées, avec version et empreinte', async () => {
    const onConfirmed = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cocher les propositions très nettes' }));
    expect(submit().textContent).toBe('Confirmer 2 types');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Choisir Pièce b' }));
    expect(submit().textContent).toBe('Confirmer 3 types');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Choisir Pièce c' }));
    fireEvent.click(submit());
    await screen.findByText('2 types confirmés.');
    expect(fixture.state.calls).toHaveLength(1);
    expect(fixture.state.calls[0].body.items.map(i => i.documentId)).toEqual(['a', 'b']);
    expect(fixture.state.calls[0].body.items[0]).toEqual({ documentId: 'a', expectedVersion: 3, revision: 'a'.repeat(64) });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('checkbox').every(box => !(box as HTMLInputElement).checked)).toBe(true);
});

it('un refus est dit en clair avec le titre du document, sans cacher ce qui a été confirmé', async () => {
    fixture.state.answer = body => ({
        confirmed: 1, refused: 1,
        outcomes: [
            { documentId: body.items[0].documentId, status: 'CONFIRMED', code: null, message: null },
            { documentId: body.items[1].documentId, status: 'REFUSED', code: 'TYPE_PROPOSAL_STALE', message: 'Le texte lu a changé.' },
        ],
    });
    const onConfirmed = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cocher les propositions très nettes' }));
    fireEvent.click(submit());
    await screen.findByText('Un type confirmé, un non confirmé.');
    expect(screen.getAllByText('Pièce c')).toHaveLength(2);
    expect(screen.getByText(/Le texte lu a changé : ouvrez la fiche/)).toBeTruthy();
    expect(onConfirmed).toHaveBeenCalledTimes(1);
});

it('si l’envoi échoue, on le dit ; le nouvel essai garde la même clé pour ne pas rejouer ce qui a abouti', async () => {
    fixture.state.failOnce = true;
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cocher les propositions très nettes' }));
    fireEvent.click(submit());
    await screen.findByRole('alert');
    fireEvent.click(submit());
    await screen.findByText('2 types confirmés.');
    expect(fixture.state.calls).toHaveLength(2);
    expect(fixture.state.calls[1].key).toBe(fixture.state.calls[0].key);
});

it('une autre sélection reçoit une autre clé', async () => {
    fixture.state.failOnce = true;
    await open();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Choisir Pièce a' }));
    fireEvent.click(submit());
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Choisir Pièce b' }));
    fireEvent.click(submit());
    await waitFor(() => expect(fixture.state.calls).toHaveLength(2));
    expect(fixture.state.calls[1].key).not.toBe(fixture.state.calls[0].key);
});

it('quand rien n’attend, on le dit ; quand il y en a plus que la liste, on le dit aussi', async () => {
    fixture.state.items = [];
    render(<ConfirmTypesDialog onClose={() => undefined} onConfirmed={() => undefined} />);
    await screen.findByText('Aucun type à confirmer');
    cleanup();
    fixture.state.items = [fixture.item('a', 'FORTE')];
    fixture.state.total = 120;
    render(<ConfirmTypesDialog onClose={() => undefined} onConfirmed={() => undefined} />);
    await screen.findByText(/Seuls les plus récents sont listés/);
});
