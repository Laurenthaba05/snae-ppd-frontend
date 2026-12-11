import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, ErrorNotice, useResource } from './components';
import { Fold } from './Fold';
import { Icon } from './icons';
import { useLocale } from './i18n';
import { useAction } from './ReadingRoomParts';
import { CATEGORY_HINTS, categoryLabel, groupPreferences } from '../core/notifications';
import type { NotificationPreference } from '../core/notifications';
import './NotificationsPage.css';

/** Une catégorie : ce qu'elle annonce, et deux cases — dans l'application, puis par courriel (sans objet pour le courrier lui-même). */
function PreferenceRow({ preference: p, busy, onChange }: {
    preference: NotificationPreference; busy: boolean; onChange: (enabled: boolean, emailEnabled?: boolean) => void;
}) {
    const { tr } = useLocale();
    const label = tr(categoryLabel(p.category));
    return <div className="nx-pref-row" role="row">
        <div className="nx-pref-text"><strong>{label}</strong><small>{tr(CATEGORY_HINTS[p.category] ?? '')}</small></div>
        <label className="nx-pref-cell">
            <input type="checkbox" aria-label={label} checked={p.enabled} disabled={busy} onChange={e => onChange(e.target.checked)} />
        </label>
        <label className="nx-pref-cell">
            {p.category !== 'MAIL_DELIVERY_FAILED' && <input type="checkbox" aria-label={'Courriel : ' + label}
                checked={p.emailEnabled ?? false} disabled={busy || !p.enabled} onChange={e => onChange(p.enabled, e.target.checked)} />}
        </label>
    </div>;
}

/** Ce que la personne souhaite recevoir, rangé par domaine, sous un repli : la boîte reste la vedette de la page. */
export function NotificationPreferences() {
    const { notifications, epoch } = useSession();
    const { tr } = useLocale();
    const [revision, setRevision] = useState(0);
    const action = useAction();
    const q = useResource<NotificationPreference[]>(s => notifications!.preferences(s), `notification-preferences:${revision}:${epoch}`);
    const change = async (category: string, enabled: boolean, emailEnabled?: boolean) => {
        const saved = await action.run({ category, enabled, emailEnabled },
            key => notifications!.setPreference(category, enabled, key, emailEnabled));
        if (saved) setRevision(n => n + 1);
    };
    return <Fold title="Préférences de notification" hint="Ce que vous souhaitez recevoir, dans l’application et par courriel.">
        <section className="panel" aria-label={tr('Préférences de notification')}>
            {action.error ? <div className="panel-padding"><ErrorNotice error={action.error} /></div> : null}
            {q.loading && !q.data ? <Busy />
                : q.error ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh} /></div>
                : <div className="nx-prefs" role="table">
                    <div className="nx-pref-head" role="row">
                        <span role="columnheader">Ce que vous souhaitez recevoir</span>
                        <span role="columnheader">Dans l’application</span><span role="columnheader">Par courriel</span>
                    </div>
                    {groupPreferences(q.data ?? []).map(({ domain, items }) => <div key={domain.key} role="rowgroup">
                        <h4 className="nx-pref-domain"><Icon name={domain.icon} size={15} />{domain.label}</h4>
                        {items.map(p => <PreferenceRow key={p.category} preference={p} busy={action.busy}
                            onChange={(enabled, emailEnabled) => change(p.category, enabled, emailEnabled)} />)}
                    </div>)}
                </div>}
            <p className="nx-pref-note">
                <span>Le courriel contient un avis générique, sans contenu documentaire.</span>
                <span>Il utilise l’adresse de votre profil et nécessite un serveur de courrier configuré.</span>
            </p>
            <p className="nx-pref-note">
                <span>Une catégorie refusée ne dépose plus rien dans votre boîte.</span>
                <span>Les décisions et les tâches elles-mêmes restent consultables dans leurs écrans.</span>
            </p>
        </section>
    </Fold>;
}
