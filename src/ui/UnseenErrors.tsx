import React, { useEffect, useState } from 'react';
import { ApiError } from '../core/http';
import { ErrorNotice } from './components';
import { useLocale } from './i18n';

/** Le filet : un échec qu'aucun écran n'a pris en charge se voit quand même, au lieu de laisser un bouton sans effet. */
export function UnseenErrors() {
    const { tr } = useLocale();
    const [error, setError] = useState<unknown>(null);
    useEffect(() => {
        const catchIt = (event: PromiseRejectionEvent) => {
            const reason = event.reason as unknown;
            // une lecture abandonnée en changeant d'écran n'est pas un échec ; la fin de session a son propre écran
            if ((reason as Error | null)?.name === 'AbortError' || (reason instanceof ApiError && reason.status === 401)) return;
            setError(reason);
        };
        window.addEventListener('unhandledrejection', catchIt);
        return () => window.removeEventListener('unhandledrejection', catchIt);
    }, []);
    if (error === null || error === undefined) return null;
    return <div className="unseen-error"><ErrorNotice error={error}/><button type="button" className="btn small secondary" onClick={() => setError(null)}>{tr('Fermer ce message')}</button></div>;
}
