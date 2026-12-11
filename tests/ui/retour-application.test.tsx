import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Me } from '../../src/core/types';

// Session expirée dans l'application entière (vraie session, vraie coque, vraie page de connexion) : après reconnexion, la même personne retrouve sa page.
const transport = vi.hoisted(() => {
    (globalThis as Record<string, unknown>).__DEMO_BUILD__ = false;
    return { expire: null as null | (() => void) };
});
const driver = vi.hoisted(() => ({ initialize: vi.fn(async () => false), accessToken: vi.fn(async () => null), signIn: vi.fn(async () => {}), signOut: vi.fn(async () => {}), subscribe: vi.fn(() => () => {}) }));
vi.mock('../../src/auth/config', async original => {
    const real = await original<typeof import('../../src/auth/config')>();
    return { ...real, configIssue: () => null, config: { ...real.config, demo: false, authMode: 'oidc', formLogin: true } };
});
vi.mock('../../src/auth/driver', () => ({ createAuthDriver: async () => driver }));
vi.mock('../../src/core/http', async original => {
    const real = await original<typeof import('../../src/core/http')>();
    const never = () => new Promise(() => {});
    return { ...real, HttpTransport: class { constructor(_base: string, _token: unknown, expire: () => void) { transport.expire = expire; } abortAll() {} request = never; upload = never; } };
});
vi.mock('../../src/core/policy', () => ({ can: () => true, canAnywhere: () => true, platform: () => true, subjectTarget: () => ({}), activeGrant: () => true }));
vi.mock('../../src/ui/StaffAssistant', () => ({ StaffAssistant: () => null }));
vi.mock('../../src/ui/Notifications', () => ({ NotificationBell: () => null }));
vi.mock('../../src/pages/Notifications', () => ({ NotificationsPage: () => null }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null, DossierName: () => null, useScopeText: () => 'National' }));
import { App } from '../../src/app';
import { IamApi } from '../../src/api/iam';
import { navigate } from '../../src/ui/navigation';

const me = (id: string) => ({ user: { id, nom: 'Essai', prenom: 'Agent', status: 'ACTIF', accountType: 'USER', scope: 'NATIONAL', institutionId: null, departmentId: null }, grants: [], truncated: false }) as unknown as Me;
const pause = () => new Promise(resolve => setTimeout(resolve, 200));

async function connect() {
    fireEvent.change(await screen.findByLabelText(/Adresse e-mail professionnelle/, {}, { timeout: 8000 }), { target: { value: 'agent@example.test' } });
    fireEvent.change(screen.getByLabelText(/^Mot de passe/, { selector: 'input' }), { target: { value: 'fixture-only' } });
    await act(async () => { fireEvent.submit(document.querySelector('form')!); });
}

it('après une session expirée, la même personne retrouve sa page ; une autre arrive à l’accueil', async () => {
    const identity = vi.spyOn(IamApi.prototype, 'me').mockResolvedValue(me('agent-1'));
    history.replaceState(null, '', '/connexion');
    render(<App />);
    await waitFor(() => expect(transport.expire).toBeTruthy());
    await connect();
    await waitFor(() => expect(location.pathname).toBe('/app'), { timeout: 8000 });

    act(() => navigate('/app/dossiers'));
    await act(async () => { transport.expire!(); await pause(); });
    expect(location.pathname).toBe('/connexion');
    await connect();
    await waitFor(() => expect(location.pathname).toBe('/app/dossiers'), { timeout: 8000 });
    await act(pause);
    expect(location.pathname).toBe('/app/dossiers');

    await act(async () => { transport.expire!(); await pause(); });
    identity.mockResolvedValue(me('agent-2'));
    await connect();
    await waitFor(() => expect(location.pathname).toBe('/app'), { timeout: 8000 });
}, 40000);
