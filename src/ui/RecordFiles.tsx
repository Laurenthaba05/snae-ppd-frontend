import { IntentKey } from '../core/validation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from './workspace';
import { navigate } from './navigation';
import { PageHead, Badge, Busy, ErrorNotice, Empty, useResource, CopyId, formatDate, Modal, Field, Notice } from './components';
import { Icon } from './icons';
import { PreservationMonitoring } from './PreservationMonitoring';
import { BackupMonitoring } from './BackupMonitoring';
import { ReplicationMonitoring } from './ReplicationMonitoring';
import { PreservationPlanningSection } from './PreservationPlanning';
import { DisseminationSection } from './Dissemination';
import { TrustAnchorsSection } from './TrustAnchors';
import { RevocationListsSection } from './RevocationLists';
import { SealKeyStatusSection } from './SealKeyStatus';
import { can } from '../core/policy';
import { ApiError } from '../core/http';
import { ingestionMessage, sealHint } from '../core/ingestion';
import { timestampFailure } from '../core/timestamp';
import { IngestionHistory } from './IngestionHistory';
import { UploadProgressBar } from './UploadProgressBar';
import { useTechnicalDetails } from './useTechnicalDetails';
import { useLeaveWarning } from './useLeaveWarning';
import { DocumentLifecycleBox } from './DocumentLifecycleBox';
import type { StepAction } from '../core/lifecycle';
import type { DocumentLifecycle, DocumentVersion, DocumentFile, Ingestion, QualifiedTimestamp,
    PreservationEventListItem } from '../core/types';
import { formatBytes } from '../core/format';
import { DocumentTombstone } from './Destruction';
import { Fold } from './Fold';
import { FileDropZone, VersionFiles } from './VersionFiles';

export { PreservationDialog } from './FilePreservationDialog';

/** La version n'a pas encore de fichier maître validé : le prochain dépôt est, en principe, le maître. */
function needsMaster(lifecycle: DocumentLifecycle | null, versionId: string): boolean {
    return !!lifecycle && lifecycle.version?.id === versionId && lifecycle.validatedMasters === 0 && lifecycle.sealBlockers.includes('VALIDATED_CONTENT_REQUIRED');
}

export function UploadDialog({ versionId, initialFile, defaultRole = 'PIECE_JOINTE', onClose, onSuccess }: {
    versionId: string;
    initialFile?: File;
    /** Rôle proposé au départ : « Maître de conservation » quand la version n'en a pas encore, « Pièce jointe » sinon. */
    defaultRole?: 'PIECE_JOINTE' | 'MAITRE_CONSERVATION';
    onClose: () => void;
    onSuccess: () => void;
}) {
    const { records } = useSession();
    const [file, setFile] = useState<File | null>(initialFile ?? null);
    const [key, setKey] = useState(initialFile ? crypto.randomUUID() : '');
    const [role, setRole] = useState<typeof defaultRole>(defaultRole);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [result, setResult] = useState<Ingestion | null>(null);
    // Octets déjà partis ; `null` hors envoi. Un gros fichier peut mettre des heures : la personne voit où elle en est et peut interrompre.
    const [sent, setSent] = useState<number | null>(null);
    const [stopped, setStopped] = useState(false);
    const sending = useRef<AbortController | null>(null);
    const onProgress = useCallback((bytes: number) => setSent(bytes), []);
    const uploading = sent !== null;
    useLeaveWarning(uploading);
    const pick = (f: File | null) => { setFile(f); setKey(f ? crypto.randomUUID() : ''); setResult(null); setError(null); setStopped(false); };
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file || busy)
            return;
        setBusy(true);
        setError(null);
        setStopped(false);
        setSent(0);
        const controller = new AbortController();
        sending.current = controller;
        try {
            const ingestion = await records!.uploadContent(versionId, file, role, key, controller.signal, onProgress);
            setResult(ingestion);
            if (ingestion.status === 'COMPLETED')
                onSuccess();
        }
        catch (err) {
            if (controller.signal.aborted)
                setStopped(true);
            else
                setError(err);
        }
        finally {
            setBusy(false);
            setSent(null);
            sending.current = null;
        }
    };
    const refreshStatus = async () => {
        if (!result || busy) return;
        setBusy(true); setError(null);
        try { const current = await records!.ingestion(result.id); setResult(current); if (current.status === 'COMPLETED') onSuccess(); }
        catch (err) { setError(err); }
        finally { setBusy(false); }
    };
    const done = result?.status === 'COMPLETED';
    const processing = result?.status === 'PROCESSING' && result.leaseExpired !== true;
    return <Modal title="Téléverser un fichier" subtitle="Le fichier est analysé et contrôlé par le serveur avant d’être associé à cette version." onClose={onClose} locked={busy}><form onSubmit={submit}><div className="form-grid">
        <Field label="Fichier *" wide hint={file ? 'Sélectionné : ' + file.name + ' (' + formatBytes(file.size) + ')' : 'Tous les formats sont acceptés : document, image, son, vidéo, archive…'}><input type="file" onChange={e => pick(e.target.files?.[0] ?? null)} required={!file} disabled={busy || done || processing}/></Field>
        <Field label="Rôle" hint="Maître de conservation : le fichier de référence du document. Pièce jointe : un complément."><select aria-label="Rôle" value={role} onChange={e => { setRole(e.target.value as typeof defaultRole); setKey(crypto.randomUUID()); setResult(null); setError(null); }} disabled={busy || done || processing}><option value="PIECE_JOINTE">Pièce jointe</option><option value="MAITRE_CONSERVATION">Maître de conservation</option></select></Field>
        {result && result.status === 'COMPLETED' && <Notice tone="info">Dépôt terminé : {result.filename} ({formatBytes(result.size)}). Validez ensuite le fichier dans la liste pour autoriser sa consultation.</Notice>}
        {result && result.status === 'REJECTED' && <Notice tone="warning">{ingestionMessage(result)}</Notice>}
        {result && (result.status === 'RETRYABLE' || result.leaseExpired === true) && <Notice tone="warning">{ingestionMessage(result)}</Notice>}
        {processing && <Notice tone="info">Analyse en cours. Actualisez le statut pour connaître le résultat.</Notice>}
        {stopped && <Notice tone="info">Envoi interrompu : le fichier n’a pas été enregistré.</Notice>}
        {uploading && file && <UploadProgressBar sent={sent} total={file.size}/>}
        </div>{Boolean(error) && <ErrorNotice error={error}/>}<footer className="modal-footer">{uploading && file && sent < file.size ? <button key="stop" type="button" className="btn secondary" onClick={() => sending.current?.abort()}>Interrompre l’envoi</button> : <button key="close" type="button" className="btn secondary" disabled={busy} onClick={onClose}>{done ? 'Fermer' : 'Annuler'}</button>}{processing ? <button type="button" className="btn primary" disabled={busy} onClick={refreshStatus}>Actualiser le statut</button> : !done && <button type="submit" className="btn primary" disabled={busy || !file || result?.status === 'REJECTED'}>{busy ? <span className="spinner"/> : <Icon name="arrow" size={17}/>} Téléverser</button>}</footer></form></Modal>;
}

function VersionTimestampCell({ versionId }: {
    versionId: string;
}) {
    const { me, records } = useSession();
    const { scope } = useWorkspace();
    const q = useResource<QualifiedTimestamp | null>(s => records!.timestamp(versionId, s).catch(err => { if (err instanceof ApiError && err.status === 404)
            return null; throw err; }), 'version-timestamp:' + versionId);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<unknown>(null);
    const canTimestamp = can(me, 'VERSION_TIMESTAMP', scope);
    const create = () => {
        setBusy(true); setFailure(null);
        records!.createTimestamp(versionId, crypto.randomUUID()).then(() => q.refresh()).catch(err => { setFailure(err); q.refresh(); }).finally(() => setBusy(false));
    };
    if (q.loading)
        return <Busy label="…"/>;
    if (q.data)
        return <span title={q.data.authority}><Badge value="VALIDEE"/> {formatDate(q.data.timestampedAt)}</span>;
    if (q.error)
        return <ErrorNotice error={q.error}/>;
    if (!canTimestamp) return <span>—</span>;
    return <>
        <button className="btn small warning" onClick={create} disabled={busy}>{busy ? 'Envoi…' : 'Horodater'}</button>
        {failure !== null && (() => {
            const known = failure instanceof ApiError ? timestampFailure(failure.code) : null;
            return known ? <Notice tone="warning">{known.text}</Notice> : <ErrorNotice error={failure}/>;
        })()}
    </>;
}

export function PreservationEventListPage() {
    const { me, records, epoch } = useSession();
    const { scope } = useWorkspace();
    const canReadEvents = can(me, 'PRESERVATION_EVENT_READ', scope);
    const q = useResource<PreservationEventListItem[]>(s => canReadEvents ? records!.allPreservationEvents(scope.institutionId, scope.departmentId, s) : Promise.resolve([]), JSON.stringify(['preservation-events-all', scope, epoch, canReadEvents]));
    const items = q.data ?? [];
    return <><PageHead eyebrow="CONSERVATION" title="Conservation" description="Suivi de l’intégrité des fichiers et des 200 derniers événements de préservation visibles dans votre périmètre."/>
        {canReadEvents && <PreservationMonitoring/>}
        <BackupMonitoring/>
        <ReplicationMonitoring/>
        <PreservationPlanningSection/>
        <DisseminationSection/>
        <TrustAnchorsSection/>
        <RevocationListsSection/>
        <SealKeyStatusSection/>
        {canReadEvents && <div className="panel">
            {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : items.length ? <div className="table-scroll"><table><thead><tr><th>Document</th><th>Type</th><th>Résultat</th><th>Outil</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td>{item.documentReference ?? 'Document non disponible'}</td><td><Badge value={item.typeEvenement}/></td><td><Badge value={item.resultat}/></td><td>{item.outil ?? '—'}</td><td>{formatDate(item.dateEvenement)}</td><td><button className="btn small secondary" onClick={() => navigate('/app/documents/' + item.documentId)}>Ouvrir le document</button></td></tr>)}</tbody></table></div> : <Empty title="Aucun événement" description="Aucun événement de préservation consigné dans ce périmètre."/>}
        </div>}
    </>;
}

/** L'empreinte et l'horodatage d'une version scellée : des détails d'archiviste. */
function VersionProof({ version }: { version: DocumentVersion }) {
    return <dl className="version-proof">
        <div><dt>Empreinte</dt><dd>{version.sealedHash ? <CopyId value={version.sealedHash}/> : '—'}</dd></div>
        <div><dt>Horodatage RFC 3161</dt><dd><VersionTimestampCell versionId={version.id}/></dd></div>
    </dl>;
}

/** L'onglet « Fichiers & versions » : où en est le document, les fichiers de la version courante, puis les versions précédentes. */
export function VersionsPanel({ documentId, goTo }: { documentId: string; goTo?: (tab: string) => void }) {
    const { me, records, epoch } = useSession();
    const { scope } = useWorkspace();
    const q = useResource<DocumentVersion[]>(s => records!.versions(documentId, s), 'versions:' + documentId + epoch);
    // Le chemin du document ; si le serveur ne le donne pas (plus ancien), le scellement garde son bouton auprès des fichiers.
    const lifecycleQ = useResource<DocumentLifecycle | null>(
        s => Promise.resolve().then(() => records!.lifecycle(documentId, s)).catch(() => null), 'lifecycle:' + documentId + epoch);
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [technical, setTechnical] = useTechnicalDetails();
    const [fileRevision, setFileRevision] = useState(0);
    const [upload, setUpload] = useState<{ versionId: string; file?: File } | null>(null);
    const [history, setHistory] = useState<string | null>(null);
    const [naming, setNaming] = useState(false);
    const [creatingVersion, setCreatingVersion] = useState(false);
    const [versionError, setVersionError] = useState<unknown>(null);
    const [sealing, setSealing] = useState<string | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [sealedVersion, setSealedVersion] = useState<string | null>(null);
    const versionKey = useRef(new IntentKey());
    const [versionComment, setVersionComment] = useState('');
    const sealKeys = useRef<Record<string, string>>({});
    const canUpload = can(me, 'FILE_INGEST', scope);
    const canVersion = can(me, 'DOCUMENT_VERSION_CREATE', scope);
    const canSeal = can(me, 'VERSION_SEAL', scope);
    const addVersion = async () => {
        if (creatingVersion) return;
        setCreatingVersion(true); setVersionError(null);
        try {
            const body = versionComment.trim() ? { comment: versionComment.trim() } : {};
            const path = '/documents/' + documentId + '/versions';
            await records!.command(path, body, versionKey.current.forRequest('POST', path, body));
            versionKey.current.clear(); setVersionComment(''); setNaming(false); q.refresh(); lifecycleQ.refresh();
        }
        catch (err) { setVersionError(err); }
        finally { setCreatingVersion(false); }
    };
    const seal = async (versionId: string) => {
        if (sealing) return;
        setSealing(versionId); setError(null); setSealedVersion(versionId);
        try {
            await records!.command('/versions/' + versionId + '/seal', {}, sealKeys.current[versionId] ??= crypto.randomUUID());
            q.refresh(); lifecycleQ.refresh();
        }
        catch (err) { setError(err); lifecycleQ.refresh(); }
        finally { setSealing(null); }
    };
    const refreshFiles = (versionId: string) => {
        setExpanded(prev => ({ ...prev, [versionId]: true })); setFileRevision(prev => prev + 1); lifecycleQ.refresh();
    };
    const lifecycle = lifecycleQ.data ?? null;
    const versions = q.data ?? [];
    const newest = versions.reduce<DocumentVersion | null>((last, v) => !last || v.number > last.number ? v : last, null);
    const current = versions.find(v => v.id === lifecycle?.version?.id) ?? newest;
    const previous = versions.filter(v => v.id !== current?.id).sort((a, b) => b.number - a.number);
    const onStep = (action: StepAction) => {
        const versionId = lifecycle?.version?.id;
        if (action === 'UPLOAD' && versionId) setUpload({ versionId });
        else if (action === 'INGESTIONS' && versionId) { setSealedVersion(versionId); setHistory(versionId); }
        else if (action === 'SEAL' && versionId) void seal(versionId);
        else if (action === 'NEW_VERSION') setNaming(true);
        else if (action === 'WORKFLOW') goTo?.('workflow');
        else if (action === 'CONSERVATION') goTo?.('preservation');
    };
    const files = (version: DocumentVersion) => <VersionFiles versionId={version.id} sealed={version.sealed} revision={fileRevision}
        technical={technical} onChanged={lifecycleQ.refresh}/>;
    const followUps = (version: DocumentVersion) => technical && canUpload &&
        <button type="button" className="btn small secondary" onClick={() => setHistory(version.id)}>Suivi de mes dépôts</button>;
    const sealButton = (version: DocumentVersion) => canSeal && !version.sealed &&
        <button type="button" className="btn small warning" onClick={() => seal(version.id)} disabled={sealing !== null}>
            {sealing === version.id ? 'Scellement…' : 'Sceller'}</button>;
    const newVersionButton = canVersion &&
        <button type="button" className="btn small secondary" onClick={() => setNaming(true)}>Nouvelle version</button>;
    const hint = error instanceof ApiError ? sealHint(error.code) : null;
    return <>
        {lifecycle?.destroyed && <DocumentTombstone documentId={documentId}/>}
        {lifecycle && <DocumentLifecycleBox lifecycle={lifecycle} busy={sealing !== null || creatingVersion} onAction={onStep}
            can={{ UPLOAD: canUpload, INGESTIONS: canUpload, SEAL: canSeal, NEW_VERSION: canVersion,
                WORKFLOW: goTo !== undefined, CONSERVATION: goTo !== undefined }} />}
        {Boolean(error) && <ErrorNotice error={error}/>}
        {hint && <Notice tone="warning"><span>{hint.text}</span>{hint.open === 'INGESTIONS' && sealedVersion &&
            <> <button className="btn small secondary" onClick={() => setHistory(sealedVersion)}>Ouvrir le suivi des dépôts</button></>}
        </Notice>}
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : !current
            ? <section className="panel version-files" aria-label="Fichiers">
                <Empty title="Aucune version enregistrée" icon="document"/>
                {canVersion && <div className="version-files-body">{newVersionButton}</div>}
            </section>
            : <section className="panel version-files" aria-label="Fichiers">
                <div className="section-heading">
                    <h3>Fichiers<small>version {current.number}</small><Badge value={current.state}/></h3>
                    <div className="table-actions">
                        {canUpload && !current.sealed && <button type="button" className="btn small primary"
                            onClick={() => setUpload({ versionId: current.id })}><Icon name="upload" size={14}/>Ajouter un fichier</button>}
                        {newVersionButton}
                        {followUps(current)}
                        {!lifecycleQ.loading && !lifecycle && sealButton(current)}
                    </div>
                </div>
                <div className="version-files-body">
                    {current.comment && <p className="version-comment">{current.comment}</p>}
                    {technical && current.sealed && <VersionProof version={current}/>}
                    {files(current)}
                    {canUpload && !current.sealed && <FileDropZone onFile={file => setUpload({ versionId: current.id, file })}
                        onChoose={() => setUpload({ versionId: current.id })}/>}
                </div>
            </section>}
        {previous.length > 0 && <Fold title="Versions précédentes" hint={previous.length + (previous.length > 1 ? ' versions' : ' version')}>
            <section className="panel"><ul className="version-list">{previous.map(v => <li key={v.id}>
                <div className="version-line">
                    <div><strong>Version {v.number}</strong> <Badge value={v.state}/>{v.comment && <small>{v.comment}</small>}</div>
                    <div className="table-actions">
                        <button type="button" className="btn small secondary" aria-expanded={!!expanded[v.id]}
                            onClick={() => setExpanded(prev => ({ ...prev, [v.id]: !prev[v.id] }))}>
                            {expanded[v.id] ? 'Masquer les fichiers' : 'Voir les fichiers'}</button>
                        {followUps(v)}
                        {canUpload && !v.sealed && <button type="button" className="btn small secondary"
                            onClick={() => setUpload({ versionId: v.id })}>Téléverser un fichier</button>}
                        {sealButton(v)}
                    </div>
                </div>
                {technical && v.sealed && <VersionProof version={v}/>}
                {expanded[v.id] && files(v)}
            </li>)}</ul></section>
        </Fold>}
        <button type="button" className="version-technical-toggle" aria-pressed={technical} onClick={() => setTechnical(!technical)}>
            {technical ? 'Masquer les détails techniques' : 'Afficher les détails techniques'}</button>
        {naming && <Modal title="Nouvelle version" onClose={() => setNaming(false)} locked={creatingVersion}
            subtitle="Elle reçoit ses propres fichiers ; les versions précédentes restent consultables.">
            <form onSubmit={e => { e.preventDefault(); void addVersion(); }}>
                <div className="form-grid">
                    <Field label="Commentaire de la nouvelle version" wide hint="Facultatif : explique le contenu ou le motif de cette version.">
                        <textarea aria-label="Commentaire de la nouvelle version" value={versionComment} maxLength={2000}
                            onChange={e => setVersionComment(e.target.value)} disabled={creatingVersion}/></Field>
                </div>
                {Boolean(versionError) && <ErrorNotice error={versionError}/>}
                <footer className="modal-footer">
                    <button type="button" className="btn secondary" disabled={creatingVersion} onClick={() => setNaming(false)}>Annuler</button>
                    <button type="submit" className="btn primary" disabled={creatingVersion}>
                        {creatingVersion ? 'Création…' : 'Créer la version'}</button>
                </footer>
            </form>
        </Modal>}
        {upload && <UploadDialog versionId={upload.versionId} initialFile={upload.file}
            defaultRole={needsMaster(lifecycle, upload.versionId) ? 'MAITRE_CONSERVATION' : 'PIECE_JOINTE'}
            onClose={() => { refreshFiles(upload.versionId); setUpload(null); }} onSuccess={() => refreshFiles(upload.versionId)}/>}
        {history && <IngestionHistory versionId={history} onClose={() => { setHistory(null); lifecycleQ.refresh(); }}
            onRefreshFiles={() => refreshFiles(history)}/>}
    </>;
}

export function useDocumentFiles(documentId: string) {
    const { records, epoch } = useSession();
    const versions = useResource<DocumentVersion[]>(s => records!.versions(documentId, s), 'publish-versions:' + documentId + epoch);
    const [files, setFiles] = useState<Array<DocumentFile & {
        versionNumber: number;
    }> | null>(null);
    useEffect(() => {
        if (!versions.data)
            return;
        let alive = true;
        Promise.all(versions.data.map(v => records!.files(v.id).then(fs => fs.map(f => ({ ...f, versionNumber: v.number }))))).then(lists => { if (alive)
            setFiles(lists.flat()); });
        return () => { alive = false; };
    }, [versions.data]);
    return { loading: versions.loading || (!!versions.data && files === null), error: versions.error, files: files ?? [] };
}
