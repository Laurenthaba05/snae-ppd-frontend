import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { can } from '../core/policy';
import type { ClassificationNode } from '../core/types';
import { Field, Notice } from './components';
import { classificationLabel, usableClassification } from './DocumentClassification';

/*
 * La question du classement, posée avant tout geste qui clôt un document : sans rubrique, il ne pourra pas
 * être archivé définitivement. La même règle pour « Terminer » et pour la clôture depuis la fiche.
 */

/** Ce qu'il en est du classement d'un document qu'on s'apprête à clore. */
export type Filing =
    | { need: 'none' }
    | { need: 'choose'; nodes: ClassificationNode[] }
    /** le document n'est pas classé et ne peut pas l'être ici : on prévient, sans bloquer */
    | { need: 'warn'; cause: 'right' | 'plan' };

export function useFilingReader() {
    const { me, records, classification } = useSession();
    return async (documentId: string, signal?: AbortSignal): Promise<Filing> => {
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
    };
}

/** L'étape du classement dans une fenêtre qui clôt : la question à afficher, et son enregistrement. */
export function useFilingStep(documentId: string, filing: Filing | undefined, disabled: boolean) {
    const { records } = useSession();
    const [nodeId, setNodeId] = useState('');
    const [recorded, setRecorded] = useState(false);
    const choosing = filing?.need === 'choose' && !recorded;
    return {
        recorded,
        ready: !!filing && (!choosing || !!nodeId),
        question: filing && !recorded
            ? <FilingQuestion filing={filing} nodeId={nodeId} disabled={disabled} onChoose={setNodeId} /> : null,
        /** à appeler avant de sceller ou de clore : si le classement est refusé, rien n'est encore figé */
        record: async () => {
            if (!choosing) return;
            await records!.classify(documentId, nodeId, crypto.randomUUID());
            setRecorded(true);
        },
    };
}

function FilingQuestion({ filing, nodeId, disabled, onChoose }: {
    filing: Filing; nodeId: string; disabled: boolean; onChoose: (nodeId: string) => void;
}) {
    if (filing.need === 'choose') return <Field label="Classement du document" hint="Obligatoire : ce document n’est pas encore classé.">
        <select value={nodeId} disabled={disabled} onChange={e => onChoose(e.target.value)}>
            <option value="">Choisir une rubrique…</option>
            {filing.nodes.map(node => <option key={node.id} value={node.id} translate="no">{classificationLabel(node)}</option>)}
        </select>
    </Field>;
    if (filing.need === 'warn') return <Notice tone="warning">
        {filing.cause === 'right'
            ? <p>Ce document n’est pas classé, et votre habilitation ne permet pas de le classer.</p>
            : <p>Ce document n’est pas classé, et le plan de classement n’a aucune rubrique disponible.</p>}
        <p>Vous pouvez continuer. Il faudra le classer par « Corriger la saisie » avant l’archivage définitif.</p>
    </Notice>;
    return null;
}
