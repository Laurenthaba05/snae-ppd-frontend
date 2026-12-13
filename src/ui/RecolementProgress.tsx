import React from 'react';
import { progressSegments } from '../core/recolement';
import { progressSummary, progressText } from '../core/recolementList';
import type { RecolementProgress } from '../core/types';

/**
 * La barre d'avancement : chaque élément y figure une fois ; un report n'est pas une vérification. Compacte, elle tient sur une ligne
 * de liste avec la part vérifiée et le nombre d'éléments ; entière, elle détaille la répartition.
 */
export function ProgressBar({ progress, compact = false }: { progress: RecolementProgress; compact?: boolean }) {
    const segments = progressSegments(progress);
    return <div className={'rec-progress' + (compact ? ' compact' : '')}>
        <div className="rec-bar" role="img" aria-label={progressSummary(progress)}>
            {segments.filter(s => s.count > 0).map(s => <span key={s.key} className={'seg ' + s.key} style={{ width: s.percent + '%' }}
                title={s.label + ' : ' + s.count} />)}
        </div>
        {compact
            ? <small>{progressText(progress)}{progress.total > 0 && <> · {progress.verifies} / {progress.total}</>}</small>
            : <ul className="rec-legend" aria-label="Répartition des éléments">
                {segments.map(s => <li key={s.key}><i className={'seg ' + s.key} />{s.label} <strong>{s.count}</strong></li>)}
            </ul>}
    </div>;
}
