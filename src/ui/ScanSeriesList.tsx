import React, { lazy, Suspense, useState } from 'react';
import { formatBytes } from '../core/format';
import { pagesLabel, scanName, seriesSummary } from '../core/scanSeries';
import { Busy, ErrorNotice, Modal, Notice } from './components';
import { SplitScanDialog } from './SplitScanDialog';
import type { SeriesFile, SeriesScan } from './useScanSeries';
import './ScanSeries.css';

const PdfPreview = lazy(() => import('./PdfPreview'));
const splitLabel = (number: number) => `Découper le scan ${number} en documents`;

/**
 * La série de scans : chaque scan avec ses pages, que l'on peut revoir, monter, descendre ou retirer. L'ordre de la liste est celui
 * des pages du document assemblé. Une fois le rangement commencé, la liste ne bouge plus (`locked`).
 */
export function ScanSeriesList({ scans, locked, onMove, onRemove, onSplit, onClear }: {
    scans: readonly SeriesScan[];
    locked: boolean;
    onMove: (index: number, offset: -1 | 1) => void;
    onRemove: (id: string) => void;
    /** Le scan est remplacé, à sa place, par les documents issus de son découpage. */
    onSplit: (id: string, parts: SeriesScan[]) => void;
    onClear: () => void;
}) {
    const [viewed, setViewed] = useState<number | null>(null);
    const [splitting, setSplitting] = useState<number | null>(null);
    const shown = viewed === null ? undefined : scans[viewed];
    return <section className="acq-panel series-list" aria-label="Votre série de scans">
        <div className="series-head">
            <h2>Votre série de scans</h2>
            <span role="status">{seriesSummary(scans)}</span>
        </div>
        <p className="series-hint">Les scans sont assemblés dans l’ordre de cette liste.</p>
        <ol>{scans.map((scan, index) => <li key={scan.id}>
            <div className="series-name">
                <strong>{scanName(index + 1)}</strong>
                <small>{pagesLabel(scan.pages) + ' · ' + formatBytes(scan.bytes) + ' · ' + scan.dpi + ' ppp'}</small>
                {scan.split && <small>Issu d’un découpage</small>}
            </div>
            <div className="series-actions">
                <button type="button" className="btn small secondary" onClick={() => setViewed(index)}>Voir</button>
                {scan.pages > 1 && <button type="button" className="btn small secondary" disabled={locked}
                    aria-label={splitLabel(index + 1)} onClick={() => setSplitting(index)}>Découper</button>}
                <button type="button" className="btn small secondary" disabled={locked || index === 0}
                    aria-label={'Monter le scan ' + (index + 1)} onClick={() => onMove(index, -1)}>Monter</button>
                <button type="button" className="btn small secondary" disabled={locked || index === scans.length - 1}
                    aria-label={'Descendre le scan ' + (index + 1)} onClick={() => onMove(index, 1)}>Descendre</button>
                <button type="button" className="btn small secondary" disabled={locked}
                    aria-label={'Retirer le scan ' + (index + 1)} onClick={() => onRemove(scan.id)}>Retirer</button>
            </div>
        </li>)}</ol>
        {!locked && scans.length > 1 &&
            <button type="button" className="btn small secondary series-clear" onClick={onClear}>Tout effacer</button>}
        {splitting !== null && scans[splitting] && <SplitScanDialog scan={scans[splitting]} scans={scans} position={splitting + 1}
            onSplit={(id, parts) => { setSplitting(null); onSplit(id, parts); }} onClose={() => setSplitting(null)} />}
        {shown && <Modal title={scanName(viewed! + 1)} subtitle={pagesLabel(shown.pages)} onClose={() => setViewed(null)} wide>
            <Suspense fallback={<Busy label="Ouverture du lecteur PDF…" />}><PdfPreview blob={shown.file} /></Suspense>
        </Modal>}
    </section>;
}

/** Tant que les scans ne sont pas réunis en un seul fichier : l'avancement de l'assemblage, ou ce qui l'a empêché. */
export function SeriesFileStatus({ file }: { file: SeriesFile }) {
    if (file.status === 'FAILED') return <>
        <Notice tone="warning">Les scans n’ont pas pu être assemblés en un seul fichier. Retirez-en ou refaites-les.</Notice>
        <ErrorNotice error={file.error} />
    </>;
    return <div className="upload-progress">
        {file.status === 'WORKING' && <progress max={file.total} value={file.done} aria-label="Assemblage du document" />}
        <p role="status">Assemblage du document en cours…</p>
    </div>;
}
