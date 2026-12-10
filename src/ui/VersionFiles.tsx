import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { awaitsValidation, fileIsReadable } from '../core/file-content';
import { formatBytes } from '../core/format';
import { can } from '../core/policy';
import { isImageFile, isPdfFile } from '../core/scanProfiles';
import type { DocumentFile, IntegrityCheck } from '../core/types';
import { IntentKey } from '../core/validation';
import { ActionsMenu } from './ActionsMenu';
import { Badge, Busy, ErrorNotice, Field, formatDate, Modal, Notice, useResource } from './components';
import { FileContentDialog } from './FileContentDialog';
import { PreservationDialog } from './FilePreservationDialog';
import { Icon } from './icons';
import { ImageTechnicalDialog, PdfaDialog } from './ScanProfiles';
import { useWorkspace } from './workspace';
import './VersionFiles.css';

const ROLE_LINES: Record<string, string> = {
    PIECE_JOINTE: 'Pièce jointe', MAITRE_CONSERVATION: 'Maître de conservation', DERIVE_CONSULTATION: 'Copie de consultation',
    DERIVE_PUBLIC: 'Copie publique', PREVIEW: 'Aperçu', AUTRE: 'Autre fichier',
};

/** Un fichier déposé par erreur sort du compte sans être effacé : il reste dans la liste, « Écarté », avec le motif au journal. */
function SetAsideDialog({ file, onClose, onDone }: { file: DocumentFile; onClose: () => void; onDone: () => void }) {
    const { records } = useSession();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const key = useRef(new IntentKey());
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || !reason.trim()) return;
        setBusy(true); setError(null);
        try {
            const path = '/files/' + file.id + '/reject', body = { reason: reason.trim() };
            await records!.command(path, body, key.current.forRequest('POST', path, body));
            onDone();
        } catch (err) { setError(err); setBusy(false); }
    };
    return <Modal title="Écarter ce fichier" subtitle={file.originalFilename} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Notice>
                    Le fichier ne comptera plus et ne bloquera plus le scellement. Il reste enregistré et ne peut pas être repris.
                </Notice>
                <Field label="Motif *" wide><textarea aria-label="Motif" value={reason} onChange={e => setReason(e.target.value)}
                    maxLength={500} rows={3} required disabled={busy} /></Field>
            </div>
            {Boolean(error) && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Garder le fichier</button>
                <button type="submit" className="btn danger" disabled={busy || !reason.trim()}>
                    {busy ? <span className="spinner" /> : <Icon name="close" size={17} />} Écarter</button>
            </footer>
        </form>
    </Modal>;
}

function IntegrityLine({ check }: { check: IntegrityCheck }) {
    const ok = check.result === 'OK' && !check.blocked;
    return <small className={'file-card-integrity' + (ok ? ' ok' : '')} title={'SHA-256 attendu : ' + check.expectedSha256}>
        <Icon name={ok ? 'check' : 'alert'} size={14} />
        {check.blocked ? 'Fichier bloqué' : ok ? 'Intégrité confirmée' : 'Contrôle en anomalie'} · {formatDate(check.checkedAt)}
    </small>;
}

interface FileCardsProps {
    files: DocumentFile[];
    editable: boolean;
    /** Le type, le rôle et l’analyse d’archiviste sont affichés. */
    technical: boolean;
    onChanged: () => void;
}

/** Les fichiers d'une version, un par carte : le geste utile est visible, les gestes rares sont derrière « Plus ». */
function FileCards({ files, editable, technical, onChanged }: FileCardsProps) {
    const { me, records, digitization } = useSession();
    const { scope } = useWorkspace();
    const [busy, setBusy] = useState<string | null>(null);
    const [checking, setChecking] = useState<string | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [integrity, setIntegrity] = useState<Record<string, IntegrityCheck>>({});
    const [preservationFile, setPreservationFile] = useState<string | null>(null);
    const [imageFile, setImageFile] = useState<DocumentFile | null>(null);
    const [pdfFile, setPdfFile] = useState<DocumentFile | null>(null);
    const [opened, setOpened] = useState<{ file: DocumentFile; preview: boolean } | null>(null);
    const [aside, setAside] = useState<DocumentFile | null>(null);
    const validationKeys = useRef<Record<string, string>>({});
    const canValidate = can(me, 'FILE_VALIDATE_MASTER', scope);
    const canIngest = can(me, 'FILE_INGEST', scope);
    const canReadContent = can(me, 'FILE_CONTENT_DOWNLOAD', scope);
    const canCheck = can(me, 'FILE_INTEGRITY_CHECK', scope);
    const canReadImage = !!digitization && can(me, 'DOCUMENT_READ', scope);
    const canManagePreservation = can(me, 'PRESERVATION_EVENT_MANAGE', scope);
    const canReadPreservation = canManagePreservation || can(me, 'PRESERVATION_EVENT_READ', scope);
    const validate = async (fileId: string) => {
        if (busy) return;
        setBusy(fileId); setError(null);
        const key = validationKeys.current[fileId] ??= crypto.randomUUID();
        try { await records!.command('/files/' + fileId + '/validate-master', {}, key); onChanged(); }
        catch (err) { setError(err); }
        finally { setBusy(null); }
    };
    const verify = async (fileId: string) => {
        if (checking) return;
        setChecking(fileId); setError(null);
        try {
            const result = await records!.verifyIntegrity(fileId, crypto.randomUUID());
            setIntegrity(prev => ({ ...prev, [fileId]: result }));
        } catch (err) { setError(err); }
        finally { setChecking(null); }
    };
    const validateLabel = (f: DocumentFile) =>
        busy === f.id ? 'Validation…' : f.role === 'MAITRE_CONSERVATION' ? 'Valider comme maître' : 'Valider le fichier';
    const stateLabel = (f: DocumentFile) => f.state === 'REJETE' ? 'Écarté' : awaitsValidation(f) ? 'À valider' : undefined;
    const rare = (f: DocumentFile) => ({
        aside: editable && canIngest && !f.validatedAt && !f.master && (f.state === 'QUARANTINED' || f.state === 'PENDING_SCAN'),
        image: canReadImage && isImageFile(f.mediaType),
        pdf: canReadImage && isPdfFile(f.mediaType),
    });
    return <>
        {Boolean(error) && <ErrorNotice error={error} />}
        {files.length ? <ul className="file-cards">{files.map(f => {
            const more = rare(f);
            const check = integrity[f.id];
            const readable = fileIsReadable(f) && canReadContent && !check?.blocked;
            const look = 'file-card' + (awaitsValidation(f) ? ' waiting' : '') + (f.state === 'REJETE' ? ' aside' : '');
            return <li key={f.id} className={look}>
                <span className="file-card-icon"><Icon name="document" size={22} /></span>
                <div className="file-card-name">
                    <strong translate="no">{f.originalFilename}</strong>
                    <small>{f.master ? 'Fichier principal' : ROLE_LINES[f.role]} · {formatBytes(f.size)}</small>
                    {technical && <small className="file-card-technical">
                        <code>{f.mediaType}</code> <Badge value={f.role} /> <Badge value={f.scanStatus} /></small>}
                    {check && <IntegrityLine check={check} />}
                </div>
                <div className="file-card-state">
                    <Badge value={f.state} label={stateLabel(f)} />
                    {!technical && f.state !== 'REJETE' && f.scanStatus !== 'CLEAN' && <Badge value={f.scanStatus} />}
                </div>
                <div className="table-actions">
                    {editable && awaitsValidation(f) && canValidate && <button type="button" className="btn small primary"
                        disabled={busy !== null} onClick={() => validate(f.id)}>{validateLabel(f)}</button>}
                    {readable && <>
                        <button type="button" className="btn small secondary" onClick={() => setOpened({ file: f, preview: true })}>
                            Consulter</button>
                        <button type="button" className="btn small secondary" onClick={() => setOpened({ file: f, preview: false })}>
                            <Icon name="download" size={14} />Télécharger</button>
                    </>}
                    {(more.aside || more.image || more.pdf || canCheck || canReadPreservation) && <ActionsMenu label="Plus">
                        {close => <>
                            {more.aside && <button type="button" className="btn small secondary" disabled={busy !== null}
                                onClick={() => { close(); setAside(f); }}>Écarter</button>}
                            {canCheck && <button type="button" className="btn small secondary" disabled={checking !== null}
                                onClick={() => { close(); void verify(f.id); }}>
                                {checking === f.id ? 'Vérification…' : 'Vérifier l’intégrité'}</button>}
                            {canReadPreservation && <button type="button" className="btn small secondary"
                                onClick={() => { close(); setPreservationFile(f.id); }}>Journal de préservation</button>}
                            {more.image && <button type="button" className="btn small secondary"
                                onClick={() => { close(); setImageFile(f); }}>Caractéristiques</button>}
                            {more.pdf && <button type="button" className="btn small secondary"
                                onClick={() => { close(); setPdfFile(f); }}>PDF/A</button>}
                        </>}
                    </ActionsMenu>}
                </div>
            </li>;
        })}</ul> : <p className="file-cards-empty">Aucun fichier enregistré pour cette version</p>}
        {aside && <SetAsideDialog file={aside} onClose={() => setAside(null)} onDone={() => { setAside(null); onChanged(); }} />}
        {preservationFile && <PreservationDialog fileId={preservationFile} canManage={canManagePreservation}
            onClose={() => setPreservationFile(null)} />}
        {opened && <FileContentDialog file={opened.file} preview={opened.preview} onClose={() => setOpened(null)} />}
        {imageFile && <ImageTechnicalDialog fileId={imageFile.id} fileName={imageFile.originalFilename}
            institutionId={scope.institutionId ?? null} onClose={() => setImageFile(null)} />}
        {pdfFile && <PdfaDialog fileId={pdfFile.id} fileName={pdfFile.originalFilename} onClose={() => setPdfFile(null)} />}
    </>;
}

export interface VersionFilesProps {
    versionId: string;
    sealed: boolean;
    /** Change après un dépôt : la liste est relue. */
    revision: number;
    technical: boolean;
    onChanged: () => void;
}

export function VersionFiles({ versionId, sealed, revision, technical, onChanged }: VersionFilesProps) {
    const { records, epoch } = useSession();
    const q = useResource(s => records!.files(versionId, s), JSON.stringify(['files', versionId, revision, epoch]));
    if (q.loading) return <Busy />;
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    return <>
        <FileCards files={q.data!} editable={!sealed} technical={technical} onChanged={() => { q.refresh(); onChanged(); }} />
        <button type="button" className="file-cards-refresh" onClick={q.refresh}>Actualiser les fichiers</button>
    </>;
}

/** Déposer en glissant le fichier, ou en cliquant pour le choisir. */
export function FileDropZone({ onFile, onChoose }: { onFile: (file: File) => void; onChoose: () => void }) {
    const [over, setOver] = useState(false);
    return <button type="button" className={'file-drop' + (over ? ' over' : '')} onClick={onChoose}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) onFile(file);
        }}>
        <Icon name="upload" size={18} />Glissez un fichier ici, ou cliquez pour le choisir. Un fichier à la fois.
    </button>;
}
