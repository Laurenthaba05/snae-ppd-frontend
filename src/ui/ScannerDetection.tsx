import React from 'react';
import type { ScannerDetection } from '../api/acquisition';

/**
 * Le scanner est-il branché ? Dit ce que le connecteur voit, sans rien bloquer : un scanner que la détection ne voit pas
 * (réseau, pilote particulier) peut quand même servir, et une erreur de détection n'empêche pas de numériser.
 */
export function ScannerDetectionStatus({ detection }: { detection: ScannerDetection | null }) {
    const state = detection?.status ?? 'UNKNOWN';
    const names = [...new Set((detection?.items ?? []).map(item => item.name))].join(', ');
    return <p className={'scanner-detect scanner-detect-' + state.toLowerCase()} role="status"><span className="scanner-detect-text">
        {state === 'PRESENT'
            ? <><span>Scanner détecté :</span> <strong translate="no">{names}</strong></>
            : state === 'ABSENT'
                ? 'Aucun scanner détecté. Branchez-le et allumez-le : cette ligne se met à jour toute seule.'
                : state === 'ERROR'
                    ? 'La détection du scanner n’a pas répondu. Vous pouvez tout de même lancer une numérisation.'
                    : 'Recherche du scanner…'}
    </span></p>;
}
