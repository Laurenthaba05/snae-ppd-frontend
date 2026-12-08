import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import type { WorkItem } from '../core/myWork';
import { can } from '../core/policy';
import type { ClassificationNode } from '../core/types';
import { uuid } from '../core/validation';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';
import { classificationLabel, usableClassification } from './DocumentClassification';

/** Ce qu'il en est du classement avant de terminer. */
type Filing =
    | { need: 'none' }
    | { need: 'choose'; nodes: ClassificationNode[] }
    /** le document n'est pas classé et ne peut pas l'être ici : on prévient, sans bloquer */
    | { need: 'warn'; cause: 'right' | 'plan' };

function useFiling(documentId: string) {
    const { me, records, classification, epoch } = useSession();
    return useResource<Filing>(async signal => {
        const document = await records!.document(documentId, signal);
        if (document.classificationNodeId) return { need: 'none' };
        const target = {
            institutionId: document.institutionId, departmentId: document.departmentId,
            holderInstitutionId: document.holderInstitutionId,
        };
        if (!classification || !can(me, 'DOCUMENT_CLASSIFY', target) || !can(me, 'CLASSIFICATION_READ', target))
            return { need: 'warn', cause: 'right' };
        const nodes = (await classification.nodes(document.institutionId, signal))
            .filter(node => usableClassification(node, document.institutionId));
        return nodes.length ? { need: 'choose', nodes } : { need: 'warn', cause: 'plan' };
    }, `finish-filing:${documentId}:${epoch}`);
}

/**
 * « Terminer » : classer si le document ne l'est pas, sceller puis clore, avec une seule confirmation.
 * Le classement passe en premier : s'il est refusé, rien n'est encore figé. Un nouvel essai ne refait pas ce qui a abouti.
 */
export function FinishDialog({ item, onClose, onDone }: { item: WorkItem; onClose: () => void; onDone: () => void }) {
    const { records } = useSession();
    const filing = useFiling(item.documentId);
    const [nodeId, setNodeId] = useState('');
    const [filed, setFiled] = useState(false);
    const [sealed, setSealed] = useState(item.sealed);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    // les mêmes clés d'un essai à l'autre : un nouvel envoi ne rejoue pas ce qui a déjà abouti
    const keys = useRef({ seal: crypto.randomUUID(), close: crypto.randomUUID() });
    const choices = filing.data?.need === 'choose' && !filed ? filing.data.nodes : null;
    const ready = !!filing.data && (!choices || !!nodeId);
    const finish = async () => {
        if (busy || !ready) return;
        setBusy(true);
        setError(null);
        try {
            if (choices) {
                await records!.classify(item.documentId, nodeId, crypto.randomUUID());
                setFiled(true);
            }
            if (!sealed && item.versionId) {
                await records!.command('/versions/' + uuid(item.versionId) + '/seal', {}, keys.current.seal);
                setSealed(true);
            }
            await records!.command('/documents/' + uuid(item.documentId) + '/close', {}, keys.current.close);
            onDone();
        } catch (e) {
            setError(e);
            setBusy(false);
        }
    };
    return <Modal title="Terminer le document" subtitle={item.reference + ' — ' + item.title} onClose={onClose} locked={busy}>
        {filing.loading ? <Busy label="Lecture du document…" />
            : filing.error ? <ErrorNotice error={filing.error} onRetry={filing.refresh} /> : null}
        {choices && <Field label="Classement du document" hint="Obligatoire : ce document n’est pas encore classé.">
            <select value={nodeId} disabled={busy} onChange={e => setNodeId(e.target.value)}>
                <option value="">Choisir une rubrique…</option>
                {choices.map(node => <option key={node.id} value={node.id} translate="no">{classificationLabel(node)}</option>)}
            </select>
        </Field>}
        {filing.data?.need === 'warn' && <Notice tone="warning">
            {filing.data.cause === 'right'
                ? <p>Ce document n’est pas classé, et votre habilitation ne permet pas de le classer.</p>
                : <p>Ce document n’est pas classé, et le plan de classement n’a aucune rubrique disponible.</p>}
            <p>Vous pouvez le terminer. Il faudra le classer par « Corriger la saisie » avant l’archivage définitif.</p>
        </Notice>}
        <Notice tone="warning">Le fichier sera scellé et le document clos : ils ne se modifieront plus.</Notice>
        {!!error && sealed && !item.sealed &&
            <Notice>Le fichier est scellé, mais la clôture n’a pas abouti. Vous pouvez réessayer.</Notice>}
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
            <button type="button" className="btn warning" disabled={busy || !ready} onClick={finish}>
                {busy ? 'En cours…' : 'Terminer'}
            </button>
        </div>
    </Modal>;
}
