import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, Empty, ErrorNotice, Notice, PageHead, Pagination, useResource } from '../ui/components';
import { useLocale } from '../ui/i18n';
import { navigate } from '../ui/navigation';
import { NotificationPreferences } from '../ui/NotificationPreferences';
import { NotificationRow } from '../ui/NotificationRow';
import { NotificationTarget } from '../ui/NotificationTarget';
import { useAction } from '../ui/ReadingRoomParts';
import { FILTERS, groupByDay, notificationPath } from '../core/notifications';
import type { NotificationFilter, NotificationPage, StaffNotification } from '../core/notifications';

/** La ligne sous le titre : combien de notifications attendent, puis ce que cette page rassemble. */
function Subtitle({ unread }: { unread: number }) {
    return <>
        {unread > 0 && <>{unread} {unread > 1 ? 'non lues' : 'non lue'} · </>}
        Ce qui attend votre action : tâches, versements à contrôler, décisions.
    </>;
}

const EMPTY_TITLES: Record<NotificationFilter, string> = {
    UNREAD: 'Rien ne vous attend', ALL: 'Aucune notification', ARCHIVED: 'Aucune notification archivée'
};

/** La page des notifications : la boîte rangée par jour, ses filtres, la lecture et l'archivage, puis les préférences par domaine. */
export function NotificationsPage() {
    const { notifications, epoch } = useSession();
    const { tr } = useLocale();
    const [filter, setFilter] = useState<NotificationFilter>('UNREAD');
    const [page, setPage] = useState(0);
    const [revision, setRevision] = useState(0);
    const action = useAction();
    const q = useResource<NotificationPage | null>(s => notifications ? notifications.list(filter, page, s) : Promise.resolve(null),
        `notifications-page:${filter}:${page}:${revision}:${epoch}`);
    // pendant une relecture, la dernière liste du même filtre reste affichée : la page ne clignote pas à chaque action
    const last = useRef<{ key: string; data: NotificationPage } | null>(null);
    const key = `${filter}:${page}`;
    if (q.data) last.current = { key, data: q.data };
    const data = q.data ?? (last.current?.key === key ? last.current.data : undefined);
    const items = data?.items ?? [];
    const changed = () => setRevision(n => n + 1);
    const title = tr('Mes notifications');
    if (!notifications) return <>
        <PageHead title={title} description={<Subtitle unread={0} />} />
        <Notice>{tr('Les notifications ne sont pas disponibles en démonstration.')}</Notice>
    </>;
    const read = async (n: StaffNotification) => {
        if (await action.run({ read: n.id }, k => notifications.markRead(n.id, k))) changed();
    };
    const archive = async (n: StaffNotification) => {
        if (await action.run({ archive: n.id }, k => notifications.archive(n.id, k))) changed();
    };
    const readAll = async () => {
        if (await action.run({ readAll: revision }, k => notifications.markAllRead(k))) changed();
    };
    const open = async (n: StaffNotification) => {
        if (!n.read) await action.run({ read: n.id }, k => notifications.markRead(n.id, k));
        const path = notificationPath(n.objectType, n.objectId);
        if (path) navigate(path); else changed();
    };
    const unread = data?.unread ?? 0;
    return <>
        <PageHead title={title} description={<Subtitle unread={unread} />}>
            <button type="button" className="btn secondary" disabled={action.busy || unread === 0} onClick={readAll}>
                {tr('Tout marquer comme lu')}</button>
        </PageHead>
        <div role="tablist" className="asset-tabs page-tabs nx-tabs" aria-label={tr('Filtre des notifications')}>
            {FILTERS.map(([value, text]) => <button key={value} role="tab" type="button" aria-selected={filter === value}
                className={filter === value ? 'active' : ''} onClick={() => { setFilter(value); setPage(0); }}>
                {tr(text)}{value === 'UNREAD' && unread > 0 && <b>{unread}</b>}</button>)}
        </div>
        {action.error ? <ErrorNotice error={action.error} /> : null}
        <section className="panel" aria-label={tr('Notifications')}>
            {q.loading && !data ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
                : items.length === 0
                    ? <Empty title={EMPTY_TITLES[filter]} icon="bell"
                        description={filter === 'UNREAD' ? 'Toutes vos notifications sont lues.' : 'La boîte est vide.'} />
                    : groupByDay(items).map(group => <section key={group.label} className="nx-day-group">
                        <h4 className="nx-day">{group.label}</h4>
                        <ul className="nx-rows">{group.items.map(n => <NotificationRow key={n.id} notification={n} busy={action.busy}
                            onOpen={() => open(n)} onRead={() => read(n)} onArchive={() => archive(n)} />)}</ul>
                    </section>)}
            {data && <Pagination page={page} hasMore={data.hasMore} onChange={setPage} count={items.length} />}
        </section>
        <NotificationPreferences />
        <NotificationTarget />
    </>;
}
