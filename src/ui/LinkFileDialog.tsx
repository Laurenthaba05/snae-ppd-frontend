import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { OTHER_OUTPUT, OUTPUT_TYPES, documentFileLabel, outputTypeValue } from '../core/elementFiles';
import type { DigitizationElement, DocumentFile, DocumentVersion } from '../core/types';
import { uuid } from '../core/validation';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';
import { useTreatmentProjectScope } from './TreatmentProjectScope';

type VersionFiles = { version: DocumentVersion; files: DocumentFile[] };

/**
 * Rattacher à un élément un fichier du document : on le choisit par son nom, parmi ceux des versions du document.
 * Un élément qui n'a pas encore de document en reçoit un avec son premier fichier : on le choisit d'abord, dans le périmètre du projet.
 */
export function LinkFileDialog({ element, onClose, onLinked }: {
    element: DigitizationElement;
    onClose: () => void;
    onLinked: () => void;
}) {
    const { digitization, records, epoch } = useSession();
    const scope = useTreatmentProjectScope();
    const [documentId, setDocumentId] = useState<string | null>(element.documentId ?? null);
    const [fileId, setFileId] = useState('');
    const [type, setType] = useState(OUTPUT_TYPES[0]!.value);
    const [other, setOther] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const found = useResource<VersionFiles[]>(async signal => {
        if (!documentId) return [];
        const versions = await records!.versions(documentId, signal);
        const lists = await Promise.all(versions.map(version => records!.files(version.id, signal)));
        return versions.map((version, index) => ({ version, files: lists[index]! }));
    }, JSON.stringify(['link-file', documentId, epoch]));
    const groups = (found.data ?? []).filter(group => group.files.length > 0);
    const typeValue = outputTypeValue(type, other);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const path = `/elements/${element.id}/files/${uuid(fileId)}`;
            await digitization!.command(path, { typeSortie: typeValue }, crypto.randomUUID(), 'POST');
            onLinked();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Rattacher un fichier numérisé" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                {!element.documentId && <ArchiveRecordPicker kind="documents" required label="Document"
                    institution={scope.institutionId ?? ''} department={scope.departmentId ?? null} value={documentId} disabled={busy}
                    onChange={id => { setDocumentId(id); setFileId(''); }} />}
                {documentId && <Field label="Fichier" wide>
                    {found.loading ? <Busy /> : found.error ? <ErrorNotice error={found.error} onRetry={found.refresh} />
                        : <select value={fileId} onChange={e => setFileId(e.target.value)} required disabled={busy}>
                            <option value="">Choisir un fichier</option>
                            {groups.map(group => <optgroup key={group.version.id} label={'Version ' + group.version.number}>
                                {group.files.map(file => <option key={file.id} value={file.id}>{documentFileLabel(file)}</option>)}
                            </optgroup>)}
                        </select>}
                </Field>}
                {documentId && !found.loading && !found.error && groups.length === 0 &&
                    <Notice>Ce document n’a pas encore de fichier : ajoutez-le depuis sa fiche, puis revenez ici.</Notice>}
                <Field label="Type de sortie" hint="Seul le fichier maître compte pour le contrôle des pages.">
                    <select value={type} onChange={e => setType(e.target.value)} disabled={busy}>
                        {OUTPUT_TYPES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                        <option value={OTHER_OUTPUT}>Autre type…</option>
                    </select>
                </Field>
                {type === OTHER_OUTPUT && <Field label="Autre type" hint="Un mot court qui dit ce qu’est ce fichier.">
                    <input value={other} onChange={e => setOther(e.target.value)} required maxLength={40} disabled={busy} />
                </Field>}
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !fileId || !typeValue}>Rattacher</button>
            </footer>
        </form>
    </Modal>;
}
