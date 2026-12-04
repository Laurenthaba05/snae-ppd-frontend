import { IamApi } from '../../src/api/iam';
import { navigate } from '../../src/ui/navigation';
import type { Me } from '../../src/core/types';
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Après une session expirée ou une connexion par redirection, on revient à la page quittée ; une autre personne arrive à l'accueil.
const settings = vi.hoisted(() => ({ demo: false, authMode: 'oidc', apiBase: '/api/v1', formLogin: true }));
const driver = vi.hoisted(() => ({ initialize: vi.fn(), accessToken: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), subscribe: vi.fn() }));
const transport = vi.hoisted(() => ({ expire: null as null | (() => void) }));
vi.mock('../../src/auth/config', () => ({ configIssue: () => null, config: settings }));
vi.mock('../../src/auth/driver', () => ({ createAuthDriver: async () => driver }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn((path: string) => history.pushState(null, '', path)) }));
vi.mock('../../src/core/http', async original => {
    const real = await original<typeof import('../../src/core/http')>();
    return { ...real, HttpTransport: class { constructor(_base: string, _token: unknown, expire: () => void) { transport.expire = expire; } abortAll() {} request() { return new Promise(() => {}); } } };
});
import { SessionProvider, useSession } from '../../src/auth/session';
import { forgetPlace, isWorkPath, placeAfterSignIn, rememberPlace } from '../../src/core/returnPlace';

let captured: ReturnType<typeof useSession> | null = null;
function Probe() { captured = useSession(); return null; }
const identity = (id: string) => ({ user: { id, status: 'ACTIF', accountType: 'USER' }, grants: [], truncated: false }) as unknown as Me;

beforeEach(() => {
    sessionStorage.clear(); captured = null; history.replaceState(null, '', '/connexion'); vi.mocked(navigate).mockClear();
    driver.initialize.mockReset().mockResolvedValue(false); driver.accessToken.mockReset().mockResolvedValue(null);
    driver.signIn.mockReset().mockResolvedValue(undefined); driver.signOut.mockReset().mockResolvedValue(undefined); driver.subscribe.mockReset().mockReturnValue(() => {});
});

async function signedIn(id: string) {
    vi.spyOn(IamApi.prototype, 'me').mockResolvedValue(identity(id));
    await waitFor(() => expect(captured!.busy).toBe(false));
    await act(async () => { await captured!.signIn('agent@example.test', 'fixture-only'); });
}

it('session expirée : la même personne retrouve la page quittée', async () => {
    render(<SessionProvider><Probe /></SessionProvider>);
    await signedIn('agent-1');
    history.pushState(null, '', '/app/documents/abc?onglet=fichiers');
    act(() => transport.expire!());
    expect(location.pathname).toBe('/connexion');
    await signedIn('agent-1');
    expect(navigate).toHaveBeenLastCalledWith('/app/documents/abc?onglet=fichiers');
});

it('session expirée puis connexion d’une autre personne : l’accueil', async () => {
    render(<SessionProvider><Probe /></SessionProvider>);
    await signedIn('agent-1');
    history.pushState(null, '', '/app/documents/abc');
    act(() => transport.expire!());
    await signedIn('agent-2');
    expect(navigate).toHaveBeenLastCalledWith('/app');
});

it('un lien ouvert sans être connecté mène à sa page après la connexion', async () => {
    history.replaceState(null, '', '/app/dossiers/xyz');
    render(<SessionProvider><Probe /></SessionProvider>);
    await signedIn('agent-1');
    expect(navigate).toHaveBeenLastCalledWith('/app/dossiers/xyz');
});

it('se déconnecter oublie la page', async () => {
    render(<SessionProvider><Probe /></SessionProvider>);
    await signedIn('agent-1');
    history.pushState(null, '', '/app/documents/abc');
    rememberPlace('/app/documents/abc', 'agent-1');
    await act(async () => { await captured!.logout(); });
    expect(placeAfterSignIn('agent-1')).toBe('/app');
});

it('seules les pages de travail sont gardées, jamais une adresse extérieure', () => {
    for (const path of ['/app', '/app/documents', '/app?x=1', '/portail/gestion/consultations']) expect(isWorkPath(path)).toBe(true);
    for (const path of ['/connexion', '/auth/callback?code=1', '//exemple.test/app', 'https://exemple.test/app', '/application', '/app/\\..', '/portail', '/portail/gestion/inconnu']) expect(isWorkPath(path)).toBe(false);
    forgetPlace();
    sessionStorage.setItem('snae.retour', JSON.stringify({ place: 'https://exemple.test', userId: null }));
    expect(placeAfterSignIn('agent-1')).toBe('/app');
    sessionStorage.setItem('snae.retour', 'illisible');
    expect(placeAfterSignIn('agent-1')).toBe('/app');
});
