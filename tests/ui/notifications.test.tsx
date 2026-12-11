import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { NotificationPage, StaffNotification } from '../../src/core/notifications';

const DOC = '80f0f431-a8f1-4da0-b0b2-bbca91b9a739';
const N1 = '0a1b2c3d-0000-4000-8000-000000000001';
const N2 = '0a1b2c3d-0000-4000-8000-000000000002';
const fixture = vi.hoisted(() => ({
    epoch: 1, demo: false, me: null as unknown, allowed: new Set<string>(),
    notifications: { list: vi.fn(), unread: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(), archive: vi.fn(), preferences: vi.fn(), setPreference: vi.fn() } as Record<string, ReturnType<typeof vi.fn>>,
    navigate: vi.fn(), path: '/app/notifications', readingRoom: { reservation: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/navigation', () => ({ navigate: (path: string) => fixture.navigate(path), usePath: () => fixture.path }));
import { NotificationBell } from '../../src/ui/Notifications';
import { NotificationsPage } from '../../src/pages/Notifications';

const note = (over: Partial<StaffNotification> = {}): StaffNotification => ({
    id: N1, category: 'WORKFLOW_TASK', title: 'Une tâche attend votre action', message: 'Étape « Revue » du document DOC-0001.', objectType: 'DOCUMENT', objectId: DOC, read: false,
    readAt: null, archivedAt: null, createdAt: new Date(Date.now() - 5 * 60_000).toISOString(), ...over
});
const page = (items: StaffNotification[], unread = items.filter(i => !i.read).length, hasMore = false): NotificationPage => ({ items, page: 0, size: 30, hasMore, unread });

beforeEach(() => {
    fixture.epoch += 1; fixture.path = '/app/notifications'; fixture.readingRoom.reservation.mockReset();
    fixture.demo = false;
    for (const fn of Object.values(fixture.notifications)) fn.mockReset();
    fixture.navigate.mockReset();
    fixture.notifications.unread.mockResolvedValue({ unread: 2 });
    fixture.notifications.list.mockResolvedValue(page([note(), note({ id: N2, title: 'Un versement attend votre contrôle', message: 'Le versement ENT-2026-001 a été soumis.', objectType: 'ENTREE_ARCHIVISTIQUE', objectId: DOC, category: 'INTAKE_SUBMITTED' })]));
    fixture.notifications.preferences.mockResolvedValue([{ category: 'WORKFLOW_TASK', enabled: true }, { category: 'INTAKE_SUBMITTED', enabled: false }]);
});

it('la cloche annonce le nombre de non lues, sans identifiant', async () => {
    render(<NotificationBell open={false} onToggle={() => undefined} onClose={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Notifications, 2 non lues' })).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
});

it('sans client des notifications (démonstration), la cloche reste inerte', () => {
    const saved = fixture.notifications;
    (fixture as unknown as { notifications: unknown }).notifications = null;
    try {
        render(<NotificationBell open={false} onToggle={() => undefined} onClose={() => undefined} />);
        expect(screen.getByRole('button', { name: 'Notifications' }).getAttribute('title')).toMatch(/Aucune notification/);
    } finally { (fixture as unknown as { notifications: unknown }).notifications = saved; }
});

it('ouverte, elle liste les dernières, marque lue et mène à l’objet', async () => {
    fixture.notifications.markRead.mockResolvedValue(note({ read: true }));
    const onClose = vi.fn();
    render(<NotificationBell open onToggle={() => undefined} onClose={onClose} />);
    const first = await screen.findByRole('button', { name: /Une tâche attend votre action/ });
    expect(screen.getByText('Étape « Revue » du document DOC-0001.')).toBeTruthy();
    expect(screen.getByText(/Tâches de validation · il y a 5 min/)).toBeTruthy();
    fireEvent.click(first);
    await waitFor(() => expect(fixture.notifications.markRead).toHaveBeenCalledWith(N1, expect.any(String)));
    await waitFor(() => expect(fixture.navigate).toHaveBeenCalledWith(`/app/documents/${DOC}`));
    expect(onClose).toHaveBeenCalled();
});

it('tout marquer comme lu, puis aller à la page des notifications', async () => {
    fixture.notifications.markAllRead.mockResolvedValue({ marked: 2 });
    const onClose = vi.fn();
    render(<NotificationBell open onToggle={() => undefined} onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tout marquer comme lu' }));
    await waitFor(() => expect(fixture.notifications.markAllRead).toHaveBeenCalledWith(expect.any(String)));
    fireEvent.click(screen.getByRole('button', { name: 'Voir toutes les notifications' }));
    expect(fixture.navigate).toHaveBeenCalledWith('/app/notifications');
});

it('la page filtre, ouvre, marque lue et archive', async () => {
    fixture.notifications.markRead.mockResolvedValue(note({ read: true }));
    fixture.notifications.archive.mockResolvedValue(note({ read: true, archivedAt: '2026-10-10T10:00:00Z' }));
    render(<NotificationsPage />);
    expect(await screen.findByText('Un versement attend votre contrôle')).toBeTruthy();
    expect(fixture.notifications.list).toHaveBeenCalledWith('UNREAD', 0, expect.anything());
    const row = screen.getByText('Une tâche attend votre action').closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Marquer comme lue' }));
    await waitFor(() => expect(fixture.notifications.markRead).toHaveBeenCalledWith(N1, expect.any(String)));
    fireEvent.click(within(row).getByRole('button', { name: 'Archiver' }));
    await waitFor(() => expect(fixture.notifications.archive).toHaveBeenCalledWith(N1, expect.any(String)));
    fireEvent.click(screen.getByRole('tab', { name: 'Archivées' }));
    await waitFor(() => expect(fixture.notifications.list).toHaveBeenCalledWith('ARCHIVED', 0, expect.anything()));
});

it('les préférences se lisent et se changent par catégorie', async () => {
    fixture.notifications.setPreference.mockResolvedValue([{ category: 'WORKFLOW_TASK', enabled: true }, { category: 'INTAKE_SUBMITTED', enabled: true }]);
    render(<NotificationsPage />);
    const box = await screen.findByRole('checkbox', { name: /^Versements à contrôler/ });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: /^Tâches de validation/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(box);
    await waitFor(() => expect(fixture.notifications.setPreference).toHaveBeenCalledWith('INTAKE_SUBMITTED', true, expect.any(String), undefined));
});

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

it('la boîte est rangée par jour et le titre dit combien de notifications attendent', async () => {
    fixture.notifications.list.mockResolvedValue(page([
        note({ id: N1, title: 'Reçue à l’instant' }),
        note({ id: N2, title: 'Reçue il y a trois jours', createdAt: ago(3) }),
        note({ id: '0a1b2c3d-0000-4000-8000-000000000003', title: 'Reçue le mois dernier', createdAt: ago(40), read: true })
    ], 2));
    render(<NotificationsPage />);
    await screen.findByText('Reçue à l’instant');
    expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent).slice(0, 3))
        .toEqual(['Aujourd’hui', 'Cette semaine', 'Plus ancien']);
    expect(screen.getByText(/Ce qui attend votre action/)).toBeTruthy();
    expect(screen.getByText('2', { selector: 'b' })).toBeTruthy();
    const old = screen.getByText('Reçue le mois dernier').closest('li')!;
    expect(within(old).queryByRole('button', { name: 'Marquer comme lue' })).toBeNull();
    expect(within(old).getByRole('button', { name: 'Archiver' })).toBeTruthy();
    expect(within(old).queryByText('Non lue')).toBeNull();
    expect(within(screen.getByText('Reçue à l’instant').closest('li')!).getByText('Non lue')).toBeTruthy();
});

it('un clic sur le titre marque lue puis mène à l’objet ; sans destination, il marque seulement lue', async () => {
    fixture.notifications.markRead.mockResolvedValue(note({ read: true }));
    fixture.notifications.list.mockResolvedValue(page([
        note({ id: N1 }), note({ id: N2, title: 'Un avis sans destination', objectType: null, objectId: null })]));
    render(<NotificationsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Une tâche attend votre action' }));
    await waitFor(() => expect(fixture.navigate).toHaveBeenCalledWith(`/app/documents/${DOC}`));
    expect(fixture.notifications.markRead).toHaveBeenCalledWith(N1, expect.any(String));
    fixture.navigate.mockReset(); fixture.notifications.markRead.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Un avis sans destination' }));
    await waitFor(() => expect(fixture.notifications.markRead).toHaveBeenCalledWith(N2, expect.any(String)));
    expect(fixture.navigate).not.toHaveBeenCalled();
});

it('dans les archivées, une notification ne propose plus Archiver', async () => {
    fixture.notifications.list.mockResolvedValue(page([note({ read: true, archivedAt: '2026-10-10T10:00:00Z' })]));
    render(<NotificationsPage />);
    const row = (await screen.findByText('Une tâche attend votre action')).closest('li')!;
    expect(within(row).queryByRole('button', { name: 'Archiver' })).toBeNull();
    expect(within(row).queryByRole('button', { name: 'Marquer comme lue' })).toBeNull();
});

it('les préférences sont rangées par domaine, sous un repli, avec les deux colonnes', async () => {
    fixture.notifications.preferences.mockResolvedValue([
        { category: 'WORKFLOW_TASK', enabled: true }, { category: 'INTAKE_SUBMITTED', enabled: false },
        { category: 'MAIL_DELIVERY_FAILED', enabled: true }]);
    render(<NotificationsPage />);
    await screen.findByRole('checkbox', { name: /^Versements à contrôler/ });
    expect(screen.getByText('Préférences de notification', { selector: 'summary span' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent).filter(t => /Versements|Validation|Système/.test(t ?? '')))
        .toEqual(['Versements et transferts', 'Validation', 'Système']);
    expect(screen.getByText('Dans l’application')).toBeTruthy();
    expect(screen.getByText('Par courriel')).toBeTruthy();
    // le courrier sortant ne s'envoie pas lui-même par courriel
    expect(screen.queryByRole('checkbox', { name: 'Courriel : Échecs du courrier sortant' })).toBeNull();
    // le courriel dépend de la case « dans l'application »
    expect((screen.getByRole('checkbox', { name: 'Courriel : Versements à contrôler' }) as HTMLInputElement).disabled).toBe(true);
});

it('une boîte vide le dit', async () => {
    fixture.notifications.list.mockResolvedValue(page([]));
    render(<NotificationsPage />);
    expect(await screen.findByText('Rien ne vous attend')).toBeTruthy();
});

it('le courrier est une option distincte, désactivée par défaut et enregistrée explicitement', async () => {
    render(<NotificationsPage/>);
    const opt = await screen.findByRole('checkbox',{name:'Courriel : Tâches de validation'});
    expect((opt as HTMLInputElement).checked).toBe(false);
    fireEvent.click(opt);
    await waitFor(() => expect(fixture.notifications.setPreference).toHaveBeenCalledWith('WORKFLOW_TASK',true,expect.any(String),true));
});
it('une notification ouvre la réservation exacte même absente de la liste de la salle', async () => {
    fixture.path='/app/notifications?reservation='+DOC;
    fixture.readingRoom.reservation.mockResolvedValue({id:DOC,readerName:'Lecteur de recette',readerNumber:'REC-001',roomName:'Salle de recette',day:'2026-10-23',slot:'MATIN',status:'RESERVEE'});
    render(<NotificationsPage/>);
    expect(await screen.findByText('Lecteur de recette · REC-001')).toBeTruthy();
    expect(fixture.readingRoom.reservation).toHaveBeenCalledWith(DOC,expect.anything());
});
