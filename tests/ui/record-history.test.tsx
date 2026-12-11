import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/core/http';

const DOC = '80f0f431-a8f1-4da0-b0b2-bbca91b9a739';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: null as unknown, audit: { recordHistory: vi.fn(), event: vi.fn() }, api: { list: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { RecordHistory } from '../../src/ui/RecordHistory';

const entry = (id: string, action: string, subject: string | null = null, patch: Record<string, unknown> = {}) => ({
    theme: 'RECORD', actorName: 'Awa Camara', subject,
    event: { id, action, objectType: 'DOCUMENT', actorType: 'USER', userId: 'u1', result: 'SUCCES', after: null, before: null,
        occurredAt: '2026-04-03T09:50:00Z', objectReference: 'DOC-1', eventHash: 'abc', previousHash: null, ...patch },
});
const page = (items: unknown[], hasMore = false) => ({ items, page: 0, size: 30, hasMore });

beforeEach(() => {
    fixture.epoch += 1;
    fixture.audit.recordHistory.mockReset();
    fixture.api.list.mockResolvedValue({ items: [], page: 0, size: 100, hasMore: false });
});

it('écrit chaque action en phrase, avec son auteur, et ouvre le détail technique', async () => {
    fixture.audit.recordHistory.mockResolvedValue(page([entry('e2', 'FILE_VALIDATE', 'arrete.pdf'), entry('e1', 'DOCUMENT_CREATE')]));
    render(<RecordHistory recordType="DOCUMENT" recordId={DOC}/>);

    expect(await screen.findByText('a validé le fichier « arrete.pdf »')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '3 avril 2026' })).toBeTruthy();
    expect(screen.getAllByText('Awa Camara')).toHaveLength(2);
    expect(screen.queryByText('DOCUMENT_CREATE')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Détail' })[1]!);
    expect(within(screen.getByRole('dialog')).getByText('DOCUMENT_CREATE')).toBeTruthy();
});

it('demande la rubrique choisie et les consultations au serveur, depuis la première page', async () => {
    fixture.audit.recordHistory.mockResolvedValue(page([entry('e1', 'DOCUMENT_CREATE')]));
    render(<RecordHistory recordType="DOCUMENT" recordId={DOC}/>);
    await screen.findByText('a créé le document');

    fireEvent.click(screen.getByRole('button', { name: 'Fichiers' }));
    fireEvent.click(screen.getByRole('checkbox'));

    await waitFor(() => expect(fixture.audit.recordHistory).toHaveBeenLastCalledWith(
        'DOCUMENT', DOC, { theme: 'FILES', routine: true, page: 0, size: 30 }, expect.anything()));
    expect(screen.getByRole('button', { name: 'Fichiers' }).getAttribute('aria-pressed')).toBe('true');
});

it('ajoute les actions plus anciennes à la suite', async () => {
    fixture.audit.recordHistory
        .mockResolvedValueOnce(page([entry('e2', 'DOCUMENT_CLOSE')], true))
        .mockResolvedValueOnce(page([entry('e2', 'DOCUMENT_CLOSE'), entry('e1', 'DOCUMENT_CREATE')]));
    render(<RecordHistory recordType="DOCUMENT" recordId={DOC}/>);

    fireEvent.click(await screen.findByRole('button', { name: 'Voir les actions plus anciennes' }));

    expect(await screen.findByText('a créé le document')).toBeTruthy();
    // La page suivante peut répéter une ligne déjà montrée : elle n'apparaît qu'une fois
    expect(screen.getAllByText('a clos le document')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Voir les actions plus anciennes' })).toBeNull();
});

it('dit qu’il n’y a rien, et propose de réessayer quand la lecture échoue', async () => {
    fixture.audit.recordHistory
        .mockRejectedValueOnce(new ApiError(503, 'UNAVAILABLE', 'Service indisponible.'))
        .mockResolvedValue(page([]));
    render(<RecordHistory recordType="DOSSIER" recordId={DOC}/>);

    fireEvent.click(await screen.findByRole('button', { name: /Réessayer/ }));

    expect(await screen.findByText('Aucun événement journalisé')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Fichiers' })).toBeNull();
});
