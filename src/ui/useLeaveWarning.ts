import { useEffect } from 'react';

/** Tant qu'un envoi est en cours, le navigateur demande confirmation avant de quitter la page. */
export function useLeaveWarning(active: boolean) {
    useEffect(() => {
        if (!active) return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [active]);
}
