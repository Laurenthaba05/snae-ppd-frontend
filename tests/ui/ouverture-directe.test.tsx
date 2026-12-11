import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

// Les actions rapides, dans l'application entière : la coque reconstruit l'écran à chaque changement d'adresse, ce qu'un test de la page seule ne voit pas.
const fixture = vi.hoisted(() => {
    (globalThis as Record<string, unknown>).__DEMO_BUILD__ = false;
    const empty = { items: [], page: 0, size: 20, hasMore: false };
    const never = new Proxy({}, { get: () => () => new Promise(() => {}) });
    return {
        value: {
            me: { user: { id: 'u', nom: 'Essai', prenom: 'Agent', status: 'ACTIF', accountType: 'USER', scope: 'NATIONAL', institutionId: null, departmentId: null }, grants: [] },
            busy: false, demo: false, epoch: 1, error: null,
            records: { documents: async () => empty, dossiers: async () => empty, documentTypes: async () => [] },
            classification: { nodes: async () => [] }, codification: null, api: never,
            signIn: async () => {}, logout: async () => {}, refresh: async () => {}, switchPersona: async () => {}, resetDemo: async () => {}
        }
    };
});
vi.mock('../../src/auth/session', () => ({ SessionProvider: ({ children }: { children: React.ReactNode }) => children, useSession: () => fixture.value, useStaffIdentity: () => fixture.value.me }));
vi.mock('../../src/core/policy', () => ({ can: () => true, canAnywhere: () => true, platform: () => true, subjectTarget: () => ({}), activeGrant: () => true }));
vi.mock('../../src/ui/StaffAssistant', () => ({ StaffAssistant: () => null }));
vi.mock('../../src/ui/Notifications', () => ({ NotificationBell: () => null }));
vi.mock('../../src/pages/Notifications', () => ({ NotificationsPage: () => null }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null, useScopeText: () => 'National' }));
import { App } from '../../src/app';
import { navigate } from '../../src/ui/navigation';
// L'écran des documents et des dossiers se charge à la première visite et, en test, se compile à ce moment-là :
// avec toute la suite en parallèle, cela peut dépasser l'attente alors que la page affiche encore « Chargement ».
// On le charge d'avance : le test porte sur l'ouverture du formulaire.
import '../../src/pages/Records';

const settle = () => new Promise(resolve => setTimeout(resolve, 300));

it.each([['documents', 'Ajouter un document'], ['dossiers', 'Créer un dossier']])('« ?nouveau=1 » sur les %s laisse le formulaire ouvert et nettoie l’adresse', async (kind, title) => {
    history.replaceState(null, '', '/app/' + kind + '?nouveau=1');
    const view = render(<App />);
    expect(await screen.findByRole('dialog', {}, { timeout: 8000 })).toBeTruthy();
    await waitFor(() => expect(location.search).toBe(''));
    await settle();                                   // le formulaire ne doit pas disparaître après le nettoyage de l'adresse
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    view.unmount();
}, 20000);

it('depuis la liste déjà affichée, la même adresse ouvre aussi le formulaire', async () => {
    history.replaceState(null, '', '/app/documents');
    render(<App />);
    await screen.findByRole('button', { name: 'Ajouter un document' }, { timeout: 8000 });
    expect(screen.queryByRole('dialog')).toBeNull();
    navigate('/app/documents?nouveau=1');
    expect(await screen.findByRole('dialog', {}, { timeout: 8000 })).toBeTruthy();
    await settle();
    expect(screen.getByRole('heading', { name: 'Ajouter un document' })).toBeTruthy();
}, 20000);
