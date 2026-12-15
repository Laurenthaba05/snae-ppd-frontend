import React from 'react';
import { scanName, titleHint } from '../core/scanSeries';
import type { SeriesScan } from './useScanSeries';

/**
 * Un document par scan : le titre de chacun, à écrire ou à laisser vide pour reprendre le titre commun suivi du rang.
 * Le champ vide montre déjà le titre que le document recevra.
 */
export function ScanSeriesTitles({ scans, common, titles, onChange }: {
    scans: readonly SeriesScan[];
    common: string;
    titles: Readonly<Record<string, string>>;
    onChange: (scanId: string, value: string) => void;
}) {
    return <fieldset className="span2 series-titles">
        <legend>Titre de chaque document</legend>
        <p className="series-hint">Laissez un champ vide pour reprendre le titre commun suivi de son rang : « Titre (1/3) ».</p>
        {scans.map((item, rank) => <label key={item.id} className="field">
            <span>{scanName(rank + 1)}</span>
            <input value={titles[item.id] ?? ''} maxLength={500} placeholder={titleHint(common, rank, scans.length)}
                aria-label={'Titre du scan ' + (rank + 1)} onChange={event => onChange(item.id, event.target.value)} />
        </label>)}
    </fieldset>;
}
