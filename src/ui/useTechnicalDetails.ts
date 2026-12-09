import { useState } from 'react';

const KEY = 'snae.details-techniques';

/** Les colonnes et les gestes d'archiviste (type, empreinte, intégrité…) restent repliés ; le choix de la personne est retenu. */
export function useTechnicalDetails(): [boolean, (shown: boolean) => void] {
    const [shown, setShown] = useState(() => {
        try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
    });
    return [shown, (next: boolean) => {
        setShown(next);
        try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* stockage refusé : le choix ne vaut que pour cette page */ }
    }];
}
