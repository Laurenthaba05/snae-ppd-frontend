import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { errorText as mailCodeText } from '../core/mail';
import { ErrorNotice, Notice, formatDate, useResource } from './components';
import { Icon } from './icons';

/**
 * L'envoi des accès d'un compte à sa personne : ce qui s'est passé, et le renvoi tant qu'elle n'a pas choisi son mot de passe. Rien ne s'affiche là où le courrier n'est pas réglé
 * et où rien n'a jamais été demandé.
 */
export function AccessMailPanel({ userId, email, canSend }: { userId: string; email: string | null; canSend: boolean }) {
    const { api, epoch } = useSession();
    const q = useResource(signal => api!.accessMail(userId, signal), 'access-mail:' + userId + epoch);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [sentNow, setSentNow] = useState(false);
    const key = useRef(crypto.randomUUID());
    const status = q.data;
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh}/>;
    if (!status || (!status.available && status.state === 'AUCUN')) return null;
    const send = async () => {
        setBusy(true); setError(null); setSentNow(false);
        try {
            await api!.sendAccess(userId, key.current);
            key.current = crypto.randomUUID();
            setSentNow(true);
            q.refresh();
        } catch (e) { setError(e); }
        finally { setBusy(false); }
    };
    return <div className="access-mail">
        <h4>Accès par courriel</h4>
        <p>{status.state === 'ENVOYE' ? <>Accès envoyés à {email} le {formatDate(status.sentAt)}.</>
            : status.state === 'EN_ATTENTE' ? <>Envoi en cours à {email}.</>
            : status.state === 'ECHEC' ? <>Dernier envoi non parti : {mailCodeText(status.errorCode)}</>
            : <>Aucun accès n’a été envoyé à ce compte.</>}</p>
        {sentNow && <Notice tone="info">Les accès partent dans la minute, avec un nouveau mot de passe provisoire.</Notice>}
        {Boolean(error) && <ErrorNotice error={error}/>}
        {canSend && status.available && status.state !== 'EN_ATTENTE' && <button type="button" className="btn secondary full" disabled={busy} onClick={() => void send()}>
            {busy ? <span className="spinner"/> : <Icon name="upload" size={16}/>}Renvoyer les accès</button>}
    </div>;
}
