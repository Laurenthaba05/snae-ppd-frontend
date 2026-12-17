import React, { useEffect, useRef, useState } from 'react';
import { documentSeparatorDocument } from '../core/codeSheets';
import {
    analysisProblem, codeLevel, codeRead, documentName, documentRanks, documentsLabel, documentsOf, hasSeparatorSheet, levelCovers,
    pageName, PAGE_ROLES, pagesOfDocument, proposeRoles, roleLabel, splitProblem, splitWarnings, startCodes,
    type CodeLevel, type PageRole, type SplitMode,
} from '../core/documentSplit';
import { scanName, splitRoom, splitSizeProblem } from '../core/scanSeries';
import { Busy, ErrorNotice, Modal, Notice } from './components';
import { Icon } from './icons';
import { printHtml } from './printHtml';
import { analyzePages, splitPages, type AnalyzedPage } from './scanPages';
import type { SeriesScan } from './useScanSeries';
import './ScanSeries.css';

const MODES: ReadonlyArray<{ mode: SplitMode; label: string; note: string }> = [
    { mode: 'BLANK', label: 'Une page blanche entre deux documents', note: 'La page blanche n’est pas gardée.' },
    {
        mode: 'SHEET', label: 'Une feuille séparatrice SNAE entre deux documents',
        note: 'Imprimez-la, glissez-la dans la pile : elle n’est pas gardée.',
    },
    { mode: 'BOTH', label: 'L’un ou l’autre', note: 'Une page blanche ou une feuille séparatrice coupe la pile.' },
    {
        mode: 'CODE', label: 'Un code-barres sur la première page de chaque document',
        note: 'La page qui porte le code est gardée, elle ouvre le document.',
    },
];

type Analysis =
    | { status: 'WORKING'; done: number }
    | { status: 'READY'; level: CodeLevel; pages: AnalyzedPage[] }
    | { status: 'FAILED'; error: unknown };

/**
 * Découper un scan en documents : la pile est numérisée d'un seul passage, SNAE reconnaît où chaque document commence (page blanche,
 * feuille séparatrice, code-barres) et propose les documents. La personne relit la proposition page par page, corrige au besoin,
 * puis le scan est remplacé, dans la série, par un scan par document. Rien n'est créé ni envoyé ici.
 */
export function SplitScanDialog({ scan, scans, position, onSplit, onClose }: {
    scan: SeriesScan;
    scans: readonly SeriesScan[];
    position: number;
    onSplit: (id: string, parts: SeriesScan[]) => void;
    onClose: () => void;
}) {
    const [mode, setMode] = useState<SplitMode>('BLANK');
    const [analysis, setAnalysis] = useState<Analysis>({ status: 'WORKING', done: 0 });
    const [attempt, setAttempt] = useState(0);
    // les pages dont la personne a changé le rôle ; changer de méthode refait la proposition, donc efface ces choix
    const [edits, setEdits] = useState<Record<number, PageRole>>({});
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState<unknown>(null);
    const life = useRef(new AbortController());
    useEffect(() => { life.current = new AbortController(); return () => life.current.abort(); }, []);

    const tooLong = analysisProblem(scan.pages);
    const wanted = codeLevel(mode);
    const covered = analysis.status === 'READY' && levelCovers(analysis.level, wanted);
    useEffect(() => {
        if (covered || tooLong) return;
        const abort = new AbortController();
        setAnalysis({ status: 'WORKING', done: 0 });
        analyzePages(scan.file, wanted, done => { if (!abort.signal.aborted) setAnalysis({ status: 'WORKING', done }); }, abort.signal)
            .then(pages => { if (!abort.signal.aborted) setAnalysis({ status: 'READY', level: wanted, pages }); })
            .catch(failure => { if (!abort.signal.aborted) setAnalysis({ status: 'FAILED', error: failure }); });
        return () => abort.abort();
    }, [scan.file, wanted, covered, tooLong, attempt]);

    const pages = analysis.status === 'READY' ? analysis.pages : [];
    const roles = proposeRoles(pages, mode).map((role, index) => edits[index + 1] ?? role);
    const documents = documentsOf(roles);
    const ranks = documentRanks(roles);
    const room = splitRoom(scans, scan.id);
    const problem = pages.length ? splitProblem(documents, room) : null;
    const warnings = pages.length ? splitWarnings(pages, mode, roles) : [];
    const splitting = progress !== null;
    const chooseMode = (next: SplitMode) => { setMode(next); setEdits({}); setError(null); };
    const setRole = (number: number, role: PageRole) => setEdits(previous => ({ ...previous, [number]: role }));

    const confirm = async () => {
        setError(null);
        setProgress(0);
        try {
            const { signal } = life.current;
            const files = await splitPages(scan.file, scan.dpi, documents, done => { if (!signal.aborted) setProgress(done); }, signal);
            const parts = files.map((bytes, index): SeriesScan => {
                const file = new File([bytes], 'scan-' + crypto.randomUUID() + '.pdf', { type: 'application/pdf', lastModified: 0 });
                return { id: crypto.randomUUID(), file, pages: documents[index]!.length, bytes: file.size, dpi: scan.dpi, split: true };
            });
            const tooBig = splitSizeProblem(scans, scan.id, parts.map(part => part.bytes));
            if (tooBig) throw new Error(tooBig);
            if (!life.current.signal.aborted) onSplit(scan.id, parts);
        } catch (failure) {
            if (!life.current.signal.aborted) setError(failure);
        } finally {
            if (!life.current.signal.aborted) setProgress(null);
        }
    };

    return <Modal title="Découper le scan en documents" subtitle={scanName(position)} onClose={onClose} wide locked={splitting}>
        <p className="series-hint">
            Dites à quoi SNAE reconnaît le début d’un nouveau document dans la pile. Vous relisez la proposition page par page avant de
            découper : rien n’est créé tant que vous n’avez pas rangé les documents.
        </p>
        <fieldset className="split-modes" disabled={splitting}>
            <legend>Comment reconnaître un nouveau document ?</legend>
            {MODES.map(item => <label key={item.mode}>
                <input type="radio" name="split-mode" checked={mode === item.mode} onChange={() => chooseMode(item.mode)} />
                <span>{item.label}<small>{item.note}</small></span>
            </label>)}
        </fieldset>
        {(mode === 'SHEET' || mode === 'BOTH') && <p className="split-print">
            <button type="button" className="btn small secondary" onClick={() => printHtml(documentSeparatorDocument())}>
                <Icon name="docList" size={15} />Imprimer la feuille séparatrice</button>
            <span>La même feuille sert pour tous les documents : imprimez-en plusieurs ou photocopiez-la.</span>
        </p>}
        {tooLong && <Notice tone="warning">{tooLong}</Notice>}
        {!tooLong && analysis.status === 'WORKING' && <div className="upload-progress">
            <progress max={scan.pages} value={analysis.done} aria-label="Analyse des pages" />
            <Busy label="Analyse des pages en cours…" />
        </div>}
        {!tooLong && analysis.status === 'FAILED' &&
            <ErrorNotice error={analysis.error} onRetry={() => { setAnalysis({ status: 'WORKING', done: 0 }); setAttempt(n => n + 1); }} />}
        {warnings.map(text => <Notice key={text} tone="warning">{text}</Notice>)}
        {pages.length > 0 && <>
            <h3 className="split-title">{documentsLabel(documents.length)}</h3>
            {problem && <Notice tone="warning">{problem}</Notice>}
            <ol className="split-documents">{documents.map((numbers, index) => <li key={numbers[0]}>
                <strong>{documentName(index + 1)}</strong> : {pagesOfDocument(numbers)}</li>)}</ol>
            <ul className="split-pages" aria-label="Les pages du scan">{pages.map((page, index) => {
                const role = roles[index]!, code = startCodes(page)[0];
                return <li key={page.number} className={'is-' + role.toLowerCase()}>
                    <img src={page.thumbnail} alt="" />
                    <strong>{pageName(page.number)}</strong>
                    <span className="split-owner">{ranks[index] ? documentName(ranks[index]!) : roleLabel(role)}</span>
                    {page.blank && <small className="split-code">Page blanche</small>}
                    {hasSeparatorSheet(page) && <small className="split-code">Feuille séparatrice SNAE</small>}
                    {code && <small className="split-code">{codeRead(code)}</small>}
                    <select aria-label={`Rôle de la page ${page.number}`} value={role} disabled={splitting}
                        onChange={event => setRole(page.number, event.target.value as PageRole)}>
                        {PAGE_ROLES.map(item => <option key={item} value={item}>{roleLabel(item)}</option>)}
                    </select>
                </li>;
            })}</ul>
        </>}
        {splitting && <div className="upload-progress">
            <progress max={documents.flat().length} value={progress ?? 0} aria-label="Découpage du scan" />
            <p role="status">Découpage en cours…</p>
        </div>}
        {!!error && <ErrorNotice error={error} />}
        <div className="modal-actions">
            <button type="button" className="btn secondary" disabled={splitting} onClick={onClose}>Annuler</button>
            <button type="button" className="btn primary" disabled={!pages.length || !!problem || splitting} onClick={() => void confirm()}>
                <Icon name="arrow" size={17} />
                {documents.length > 1 ? `Découper en ${documents.length} documents` : 'Découper'}</button>
        </div>
    </Modal>;
}
