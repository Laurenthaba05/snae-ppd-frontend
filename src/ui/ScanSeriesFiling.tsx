import React, { useEffect, useState } from 'react';
import type { Capabilities } from '../api/acquisition';
import { useSession } from '../auth/session';
import { blankForm, documentBody, type AddForm } from '../core/addDocument';
import { pdfFileName } from '../core/fileName';
import { can, canAnywhere } from '../core/policy';
import {
    commonTitleNeeded, documentPlan, eachDocumentNote, filingProblem, oneDocumentLabel, seriesSummary, seriesTotals, type FilingMode,
} from '../core/scanSeries';
import type { PaperOriginal } from '../core/paperScan';
import { AddDocumentFields, type PaperFields, type SetField } from './AddDocumentFields';
import { ErrorNotice, Notice } from './components';
import { Icon } from './icons';
import { ScanSeriesRun, type RunDocument } from './ScanSeriesRun';
import { ScanSeriesFileName } from './ScanSeriesFileName';
import { ScanSeriesTitles } from './ScanSeriesTitles';
import type { SeriesFile, SeriesScan } from './useScanSeries';
import { useWorkspace } from './workspace';
import './ScanSeries.css';

/** Le même fichier sous un autre nom : le contenu n'est pas copié. */
const named = (file: File, name: string): File => (file.name === name ? file : new File([file], name, { type: file.type }));

type Run = { documents: RunDocument[]; form: AddForm; validate: boolean; text: boolean; originalId: string | null };

/**
 * Ranger la série dans de nouveaux documents : un seul document de toutes les pages, ou un document par scan, tous dans le même dossier.
 * « Ajouter et continuer » crée, envoie, fait contrôler et valide, puis propose de terminer (sceller et clore) sans quitter l'écran.
 */
export function ScanSeriesFiling({ scans, file, capabilities, onStarted, onReopened, onAnother, pollMs }: {
    scans: readonly SeriesScan[];
    file: SeriesFile;
    capabilities: Capabilities;
    /** Le rangement commence : la série ne doit plus bouger. */
    onStarted: () => void;
    /** La personne revient au formulaire parce que rien n'a pu être créé : la série peut de nouveau bouger. */
    onReopened: () => void;
    onAnother: () => void;
    pollMs?: number;
}) {
    const { me } = useSession();
    const { scope } = useWorkspace();
    const [mode, setMode] = useState<FilingMode>('ONE');
    const [form, setForm] = useState(() => ({ ...blankForm(scope.institutionId ?? '', scope.departmentId ?? ''), origin: 'NUMERISE' }));
    const [validate, setValidate] = useState(true);
    const [text, setText] = useState(true);
    const [original, setOriginal] = useState<PaperOriginal | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [run, setRun] = useState<Run | null>(null);
    // le titre propre à chaque scan suit le scan (par son identifiant), même si la série change d'ordre
    const [titles, setTitles] = useState<Record<string, string>>({});
    // le nom du fichier d'un document unique ; vide : il prend le titre (en un document par scan, chaque fichier prend son titre)
    const [fileName, setFileName] = useState('');
    const set: SetField = (field, value) => setForm(previous => ({ ...previous, [field]: value }));
    const target = { institutionId: form.institutionId || scope.institutionId, departmentId: form.departmentId || scope.departmentId };
    const mayValidate = can(me, 'FILE_VALIDATE_MASTER', target);
    const several = scans.length > 1;
    // des documents issus d'un découpage se rangent un par un : le choix se pose dès qu'il y en a
    const split = scans.some(item => item.split);
    useEffect(() => { if (split) { setMode('EACH'); setOriginal(null); } }, [split]);
    const each = several && mode === 'EACH';
    const paper: PaperFields = {
        original, onOriginal: setOriginal, fixed: false, text, onText: setText,
        textAvailable: capabilities.extractionEnabled && capabilities.workerEnabled && can(me, 'ACQUISITION_EXTRACT', target),
        // un seul original ne se relie qu'à un seul document
        mayLink: !each && canAnywhere(me, 'PHYSICALARCHIVES_MANAGE') && canAnywhere(me, 'PHYSICALARCHIVES_READ'),
    };
    const chooseMode = (next: FilingMode) => {
        setMode(next);
        if (next === 'EACH') setOriginal(null);
    };
    const assembled = file.status === 'READY' ? file.file : null;
    const waiting = !each && file.status !== 'READY';
    const shown = each ? scans[0]?.file ?? null : assembled;
    const own = scans.map(item => titles[item.id] ?? '');
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        try {
            documentBody(commonTitleNeeded(mode, scans.length, own) ? form : { ...form, title: own[0]!.trim() });
            const problem = filingProblem({ count: scans.length, mode, dossierId: form.dossierId });
            if (problem) throw new Error(problem);
            if (waiting || !assembled) throw new Error('Le document est en cours d’assemblage : patientez un instant.');
            const documents = documentPlan(mode, scans.length, form.title.trim(), own).map(item => ({
                title: item.title,
                file: named(item.scans.length > 1 ? assembled : scans[item.scans[0]!]!.file, pdfFileName(item.title, each ? '' : fileName)),
            }));
            setRun({ documents, form, validate: validate && mayValidate, text, originalId: original?.id ?? null });
            onStarted();
        } catch (problem) {
            setError(problem);
        }
    };
    if (run) {
        return <ScanSeriesRun documents={run.documents} onAnother={onAnother} onEdit={() => { setRun(null); onReopened(); }}
            options={{ form: run.form, validate: run.validate, text: run.text, originalId: run.originalId, pollMs }} />;
    }
    return <form onSubmit={submit}>
        {several && <fieldset className="series-modes">
            <legend>Comment ranger ces scans ?</legend>
            <label><input type="radio" name="series-mode" checked={mode === 'ONE'} onChange={() => chooseMode('ONE')} />
                <span>{oneDocumentLabel(seriesTotals(scans).pages)}
                    <small>Les scans sont assemblés dans l’ordre de la liste.</small></span></label>
            <label><input type="radio" name="series-mode" checked={mode === 'EACH'} onChange={() => chooseMode('EACH')} />
                <span>Un document par scan<small>{eachDocumentNote(scans.length)}</small></span></label>
        </fieldset>}
        {!each && file.status === 'WORKING' && <div className="upload-progress">
            <progress max={file.total} value={file.done} aria-label="Assemblage du document" />
            <p role="status">Assemblage du document en cours…</p>
        </div>}
        {!each && file.status === 'FAILED' && <>
            <Notice tone="warning">Les scans n’ont pas pu être assemblés en un seul document. Vous pouvez les ranger un par scan.</Notice>
            <ErrorNotice error={file.error} />
        </>}
        <div className="form-grid">
            <AddDocumentFields form={form} set={set} file={shown} onFile={() => undefined} validate={validate} onValidate={setValidate}
                mayValidate={mayValidate} disabled={false} paper={paper} fileSummary={seriesSummary(scans)}
                titleLabel={each ? 'Titre commun' : undefined}
                titleExtra={each
                    ? <ScanSeriesTitles scans={scans} common={form.title} titles={titles}
                        onChange={(id, value) => setTitles(previous => ({ ...previous, [id]: value }))} />
                    : <ScanSeriesFileName title={form.title} value={fileName} onChange={setFileName} />} />
        </div>
        {!!error && <ErrorNotice error={error} />}
        <div className="modal-actions">
            <button type="submit" className="btn primary" disabled={waiting}>
                <Icon name="arrow" size={17} /> Ajouter et continuer</button>
        </div>
    </form>;
}
