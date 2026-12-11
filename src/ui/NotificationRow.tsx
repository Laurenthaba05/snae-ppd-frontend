import React from 'react';
import { Icon } from './icons';
import { useLocale } from './i18n';
import { categoryLabel, domainOf, relativeTime } from '../core/notifications';
import type { StaffNotification } from '../core/notifications';
import './NotificationsPage.css';

interface RowProps {
    notification: StaffNotification; busy: boolean; onOpen: () => void; onRead: () => void; onArchive: () => void;
}

/**
 * Une notification : son domaine en repère, son titre (qui l'ouvre et la marque lue), son message, sa catégorie et son âge.
 * Marquer comme lue et archiver sont deux petits gestes à droite, visibles au survol ou au clavier.
 */
export function NotificationRow({ notification: n, busy, onOpen, onRead, onArchive }: RowProps) {
    const { tr } = useLocale();
    const domain = domainOf(n.category);
    return <li className={'nx-row' + (n.read ? '' : ' unread')}>
        <span className={'nx-mark tone-' + domain.key} aria-hidden="true"><Icon name={domain.icon} size={18} /></span>
        <div className="nx-text">
            <div className="nx-title">
                {!n.read && <i className="nx-dot" aria-hidden="true" />}
                {!n.read && <span className="sr-only">{tr('Non lue')}</span>}
                <button type="button" className="nx-open" disabled={busy} onClick={onOpen}>{n.title}</button>
            </div>
            {n.message && <p>{n.message}</p>}
        </div>
        <div className="nx-actions">
            {!n.read && <button type="button" className="nx-act" disabled={busy} aria-label={tr('Marquer comme lue')}
                title={tr('Marquer comme lue')} onClick={onRead}><Icon name="check" size={17} /></button>}
            {!n.archivedAt && <button type="button" className="nx-act" disabled={busy} aria-label={tr('Archiver')}
                title={tr('Archiver')} onClick={onArchive}><Icon name="archive" size={17} /></button>}
        </div>
        <div className="nx-meta"><b>{tr(categoryLabel(n.category))}</b>{relativeTime(n.createdAt)}</div>
    </li>;
}
