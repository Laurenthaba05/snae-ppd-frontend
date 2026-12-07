// Les accès partent par courriel à la personne : la fiche dit ce qui s'est passé et permet de les renvoyer.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const fixture = vi.hoisted(() => ({ epoch: 0, api: { accessMail: vi.fn(), sendAccess: vi.fn() } }));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { AccessMailPanel } from '../../src/ui/AccessMailPanel';
import { IssuedLogin } from '../../src/ui/IssuedLogin';
import { ApiError } from '../../src/core/http';

const USER = '30000000-0000-4000-8000-0000000000a1';
const status = (over: Record<string, unknown> = {}) => ({ available: true, state: 'ENVOYE', requestedAt: '2026-12-07T10:00:00Z', sentAt: '2026-12-07T10:00:05Z', errorCode: null, ...over });
const open = (canSend = true) => render(<AccessMailPanel userId={USER} email="fanta@example.test" canSend={canSend}/>);

beforeEach(() => { fixture.epoch += 1; fixture.api.accessMail.mockReset().mockResolvedValue(status()); fixture.api.sendAccess.mockReset().mockResolvedValue(status({ state: 'EN_ATTENTE' })); });
afterEach(cleanup);

it('après un envoi, la fiche propose de les renvoyer et l’annonce', async () => {
    open();
    await screen.findByText(/Accès envoyés à fanta@example\.test/);
    fixture.api.accessMail.mockResolvedValue(status({ state: 'EN_ATTENTE', sentAt: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Renvoyer les accès' }));
    await screen.findByText(/Les accès partent dans la minute/);
    expect(fixture.api.sendAccess).toHaveBeenCalledWith(USER, expect.any(String));
    // un envoi en attente ne se redemande pas
    await screen.findByText(/Envoi en cours/);
    expect(screen.queryByRole('button', { name: 'Renvoyer les accès' })).toBeNull();
});

it('un envoi qui n’est pas parti dit pourquoi, et un refus du serveur s’affiche en clair', async () => {
    fixture.api.accessMail.mockResolvedValue(status({ state: 'ECHEC', sentAt: null, errorCode: 'MAIL_RECIPIENT_REJECTED' }));
    fixture.api.sendAccess.mockRejectedValue(new ApiError(409, 'IAM_ACCESS_ALREADY_CHOSEN', 'Cette personne a déjà choisi son mot de passe.'));
    open();
    await screen.findByText(/refusé l’adresse du destinataire/);
    fireEvent.click(screen.getByRole('button', { name: 'Renvoyer les accès' }));
    await screen.findByText('Cette personne a déjà choisi son mot de passe.');
});

it('sans droit de gestion on lit seulement ; sans courrier réglé ni envoi passé, rien ne s’affiche', async () => {
    open(false);
    await screen.findByText(/Accès envoyés/);
    expect(screen.queryByRole('button', { name: 'Renvoyer les accès' })).toBeNull();
    cleanup();
    fixture.epoch += 1;
    fixture.api.accessMail.mockResolvedValue(status({ available: false, state: 'AUCUN', sentAt: null }));
    const view = open();
    await waitFor(() => expect(fixture.api.accessMail).toHaveBeenCalled());
    await waitFor(() => expect(view.container.textContent).toBe(''));
});

it('à la création, quand les accès partent par courriel, aucun mot de passe n’est montré', () => {
    const onClose = vi.fn();
    render(<IssuedLogin account={{ user: { id: 'u9' } as never, username: 'fanta@example.test', temporaryPassword: null, accessByMail: true }} onClose={onClose}/>);
    expect(screen.getByText(/Vous n’avez rien à transmettre/)).toBeTruthy();
    expect(screen.queryByTestId('provisional-password')).toBeNull();
    expect(screen.queryByText(/ne peut plus être affiché/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
});
