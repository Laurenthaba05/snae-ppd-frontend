import { useEffect, useRef, useState } from 'react';

/** Où en est le rattachement du fichier reçu au document qui vient d'être créé : rien de fait, en cours, fait, ou refusé par le serveur. */
export interface Filing {
    state: 'idle' | 'busy' | 'done' | 'failed';
    error: unknown;
    retry: () => void;
}

/**
 * Une fois le document créé et son fichier versé (`ready`), rattache le fichier reçu à ce document : le serveur vérifie que le
 * document porte bien le même fichier. Sans fichier reçu (`attach` absent), ne fait rien. Un refus se dit et se réessaie ;
 * il n'annule pas le document.
 */
export function useFileReceived(documentId: string | null, ready: boolean, attach?: (documentId: string) => Promise<unknown>): Filing {
    const [state, setState] = useState<Filing['state']>('idle');
    const [error, setError] = useState<unknown>(null);
    const started = useRef(false);
    const run = (id: string) => {
        if (!attach) return;
        started.current = true;
        setState('busy'); setError(null);
        attach(id).then(() => setState('done'), failure => { setError(failure); setState('failed'); });
    };
    useEffect(() => {
        if (attach && ready && documentId && !started.current) run(documentId);
        // `attach` change à chaque rendu : seul le moment où le document est prêt compte
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, documentId]);
    return { state, error, retry: () => { if (documentId) run(documentId); } };
}
