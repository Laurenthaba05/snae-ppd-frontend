import React, { useState } from 'react';
import { useSession } from '../auth/session';
import {
    circuitStep, hasFollowUps, metadataStep, nodeName, usualNodes, type UsualNode,
} from '../core/typeFollowUps';
import { ErrorNotice, useResource } from './components';

interface CardProps {
    documentId: string;
    version: number;
    /** Change quand les métadonnées sont enregistrées : la fiche ne change pas de version, la carte doit quand même se relire. */
    refreshKey: number;
    onChanged: () => void;
    onFillMetadata: () => void;
    onShowCircuit: () => void;
}

/**
 * Les suites du type du document, au même endroit : les métadonnées à remplir, la rubrique où ce type est d'habitude classé,
 * le circuit de validation prévu. La carte propose et mène au bon endroit ; elle ne démarre rien et ne classe rien sans un clic.
 */
export function DocumentTypeFollowUpsCard({ documentId, version, refreshKey, onChanged, onFillMetadata, onShowCircuit }: CardProps) {
    const { records, epoch } = useSession();
    const q = useResource(signal => records!.typeFollowUps(documentId, signal),
        'type-follow-ups:' + documentId + ':' + version + ':' + refreshKey + ':' + epoch);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);

    const classify = async (node: UsualNode) => {
        if (busy) return;
        setBusy(true); setError(null);
        try {
            await records!.classifyUsualNode(documentId, node.nodeId, version, crypto.randomUUID());
            // la fiche se relit en entier : la rubrique y apparaît et la proposition disparaît
            onChanged();
        } catch (failure) {
            // le refus reste à l'écran ; « Réessayer » relit la fiche, qui a pu changer entre-temps
            setError(failure);
        } finally { setBusy(false); }
    };

    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    const view = q.data;
    if (!view || (!hasFollowUps(view) && !error)) return null;
    const metadata = metadataStep(view);
    const nodes = usualNodes(view);
    const circuit = circuitStep(view);
    return <section className="panel panel-padding" aria-label="Suites du type de document">
        <div className="section-heading"><h3>Ensuite, pour ce type de document</h3></div>
        <p>Type : <strong translate="no">{view.typeLabel}</strong></p>
        {error ? <ErrorNotice error={error} onRetry={() => { setError(null); onChanged(); }} /> : null}
        {view.typeToConfirm
            ? <p>Confirmez d’abord le type : les métadonnées, le classement et le circuit en dépendent.</p>
            : <>
                {metadata && <div className="actions">
                    <p>{metadata.sentence}</p>
                    <button type="button" className={metadata.required ? 'btn primary' : 'btn secondary'} onClick={onFillMetadata}>
                        Voir les métadonnées</button>
                </div>}
                {nodes.map(node => <div className="actions" key={node.nodeId}>
                    <p>Les documents de ce type sont souvent classés dans <strong translate="no">{nodeName(node)}</strong>
                        {' '}<span className="subtle">{`(${node.documents} sur ${node.outOf})`}</span>.</p>
                    {view.classification?.canClassify && <button type="button" className="btn secondary" disabled={busy}
                        onClick={() => classify(node)}>Classer ici</button>}
                </div>)}
                {circuit && <div className="actions">
                    <p>Circuit de validation prévu : <strong translate="no">{circuit.name}</strong>.
                        {circuit.blocked && <>{' '}
                            <span className="subtle">Il démarre une fois les métadonnées obligatoires remplies.</span></>}</p>
                    {circuit.canStart && !circuit.blocked && <button type="button" className="btn secondary" onClick={onShowCircuit}>
                        Voir le circuit</button>}
                </div>}
            </>}
    </section>;
}
