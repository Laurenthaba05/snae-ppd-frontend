import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, ErrorNotice, useResource } from './components';
import { Icon } from './icons';
import { useLocale } from './i18n';
import { navigate } from './navigation';
import { useAction } from './ReadingRoomParts';
import {
    POLL_MS, bellLabel, categoryLabel, notificationPath, relativeTime, unreadBadge,
    type NotificationPage, type StaffNotification
} from '../core/notifications';

/** Le compteur de non lues, relu toutes les minutes tant que la page est visible. */
function useUnread(refreshKey: number): { count: number; reload: () => void } {
    const { notifications, epoch } = useSession();
    const [tick, setTick] = useState(0);
    useEffect(() => {
        if (!notifications) return;
        const timer = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState !== 'hidden') setTick(n => n + 1);
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [notifications]);
    const q = useResource<{ unread: number } | null>(
        async s => notifications ? await notifications.unread(s).catch(() => null) : null,
        `notifications-unread:${tick}:${refreshKey}:${epoch}`);
    return { count: q.data?.unread ?? 0, reload: () => setTick(n => n + 1) };
}

/** La cloche de l'en-tête : le nombre de non lues et, ouverte, les dernières notifications. Sans client, elle reste inerte. */
export function NotificationBell({ open, onToggle, onClose }: { open: boolean; onToggle: () => void; onClose: () => void }) {
    const { notifications } = useSession();
    const { tr } = useLocale();
    const [revision, setRevision] = useState(0);
    const unread = useUnread(revision);
    if (!notifications) {
        return <button type="button" className="nx-icon-btn" aria-label={tr('Notifications')}
            title={tr('Aucune notification disponible pour le moment')}><Icon name="bell" size={22} /></button>;
    }
    const badge = unreadBadge(unread.count);
    return <div className="nx-pop">
        <button type="button" className="nx-icon-btn" aria-label={bellLabel(unread.count)} aria-haspopup="true" aria-expanded={open}
            onClick={onToggle}>
            <Icon name="bell" size={22} />{badge && <span className="nx-badge" aria-hidden="true">{badge}</span>}
        </button>
        {open && <NotificationPopover onClose={onClose} onChanged={() => { setRevision(n => n + 1); unread.reload(); }} />}
    </div>;
}

function NotificationPopover({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
    const { notifications, epoch } = useSession();
    const { tr } = useLocale();
    const [revision, setRevision] = useState(0);
    const action = useAction();
    const q = useResource<NotificationPage>(s => notifications!.list('ALL', 0, s), `notifications-popover:${revision}:${epoch}`);
    const last = useRef<NotificationPage | null>(null);
    if (q.data) last.current = q.data;
    const data = q.data ?? last.current;
    const items = (data?.items ?? []).slice(0, 8);
    const changed = () => { setRevision(n => n + 1); onChanged(); };
    const openItem = async (n: StaffNotification) => {
        if (!n.read) await action.run({ read: n.id }, key => notifications!.markRead(n.id, key));
        const path = notificationPath(n.objectType, n.objectId);
        changed();
        if (path) { onClose(); navigate(path); }
    };
    const readAll = async () => { if (await action.run({ readAll: revision }, key => notifications!.markAllRead(key))) changed(); };
    return <div className="nx-menu notifications" role="region" aria-label={tr('Notifications')}>
        <div className="notification-head"><strong>{tr('Notifications')}</strong>
            <button type="button" className="text-link" disabled={action.busy || (data?.unread ?? 0) === 0} onClick={readAll}>
                {tr('Tout marquer comme lu')}</button></div>
        {action.error ? <ErrorNotice error={action.error} /> : null}
        {q.loading && !data ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : items.length === 0 ? <p className="notification-empty">{tr('Aucune notification pour le moment.')}</p>
                : <ul className="notification-list">{items.map(n => <li key={n.id}>
                    <button type="button" className={`notification-item${n.read ? '' : ' unread'}`}
                        onClick={() => openItem(n)} disabled={action.busy}>
                        <span className="notification-title">{n.title}</span>
                        {n.message && <span className="notification-message">{n.message}</span>}
                        <small>{tr(categoryLabel(n.category))} · {relativeTime(n.createdAt)}</small>
                    </button></li>)}</ul>}
        <div className="notification-foot">
            <button type="button" className="text-link" onClick={() => { onClose(); navigate('/app/notifications'); }}>
                {tr('Voir toutes les notifications')}</button></div>
    </div>;
}
