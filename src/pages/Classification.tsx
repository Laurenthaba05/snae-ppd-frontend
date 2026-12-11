import { ClassificationImport } from '../ui/ClassificationImport';
import { EditNodeButton } from '../ui/ClassificationNodeEdit';
import { MoveNodeButton } from '../ui/ClassificationNodeMove';
import { ClassificationKeywordsButton } from '../ui/ClassificationSuggestions';
import { OptionalFields, useOptionalFields } from '../ui/OptionalFields';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import React, { useMemo, useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { orderedPlan } from '../core/classificationPlan';
import { can } from '../core/policy';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Modal, Field, Badge } from '../ui/components';
import type { ClassificationNode } from '../core/types';
import { display } from '../core/format';

export function CreateNodeDialog({ nodes, onClose, onCreated }: {
    nodes: ClassificationNode[];
    onClose: () => void;
    onCreated: () => void;
}) {
    const { classification } = useSession();
    const { scope } = useWorkspace();
    const [libelle, setLibelle] = useState('');
    const [code, setCode] = useState('');
    const [typeNoeud, setTypeNoeud] = useState('');
    const [description, setDescription] = useState('');
    const [parentId, setParentId] = useState('');
    const extra = useOptionalFields('classificationDetails');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const details = extra.payload();
            if (details.dateDebutValidite && details.dateFinValidite && String(details.dateFinValidite) < String(details.dateDebutValidite)) throw new Error('La fin de validité doit suivre le début.');
            await classification!.command('/nodes', { ...details, parentId: parentId || null, institutionId: scope.institutionId ?? null, code: code.trim() || null, libelle: libelle.trim(), description: description.trim() || null, typeNoeud: typeNoeud.trim() }, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un nœud de classement" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Libellé" wide><input value={libelle} onChange={e => setLibelle(e.target.value)} required maxLength={500} disabled={busy}/></Field>
                <Field label="Type de nœud" hint="Ex. FONDS, SERIE, SOUS-SERIE"><input value={typeNoeud} onChange={e => setTypeNoeud(e.target.value)} required maxLength={40} disabled={busy}/></Field>
                <Field label="Code" hint="Optionnel"><input value={code} onChange={e => setCode(e.target.value)} maxLength={100} disabled={busy}/></Field>
                <Field label="Nœud parent" wide><select value={parentId} onChange={e => setParentId(e.target.value)} disabled={busy}><option value="">Aucun (racine)</option>{nodes.map(n => <option key={n.id} value={n.id}>{n.code ? n.code + ' · ' : ''}{n.libelle}</option>)}</select></Field>
                <Field label="Description" wide><textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy}/></Field>
                <OptionalFields form={extra} disabled={busy} />
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Créer</button></footer>
        </form>
    </Modal>;
}

/** Les actions d'une rubrique. Une rubrique nationale ne se modifie qu'avec un droit national. */
function NodeActions({ node, nodes, pending, onToggle, onChanged }: {
    node: ClassificationNode;
    nodes: ClassificationNode[];
    pending: boolean;
    onToggle: (node: ClassificationNode) => void;
    onChanged: () => void;
}) {
    const { me } = useSession();
    const editable = can(me, 'CLASSIFICATION_MANAGE', { institutionId: node.institutionId });
    return <div className="table-actions">
        {editable && <EditNodeButton node={node} onChanged={onChanged}/>}
        {editable && <MoveNodeButton node={node} nodes={nodes} onChanged={onChanged}/>}
        <ClassificationKeywordsButton id={node.id} editable={editable}/>
        {editable && <button className="btn small secondary" disabled={pending} onClick={() => onToggle(node)}>
            {node.statut === 'ACTIF' ? 'Désactiver' : 'Activer'}
        </button>}
    </div>;
}

export function ClassificationPage() {
    const { me, classification, epoch } = useSession();
    const { scope } = useWorkspace();
    const [creating, setCreating] = useState(false);
    const [importing, setImporting] = useState(false);
    const q = useResource(
        signal => classification!.nodes(scope.institutionId, signal),
        JSON.stringify(['classification-nodes', scope.institutionId, epoch])
    );
    const nodes = useMemo(() => q.data ?? [], [q.data]);
    const plan = useMemo(() => orderedPlan(nodes), [nodes]);
    const canManage = can(me, 'CLASSIFICATION_MANAGE', scope);
    const [pending, setPending] = useState<string | null>(null);
    const [failure, setFailure] = useState<unknown>(null);
    const toggle = async (node: ClassificationNode) => {
        setPending(node.id);
        setFailure(null);
        try {
            const action = node.statut === 'ACTIF' ? 'deactivate' : 'activate';
            await classification!.command(`/nodes/${node.id}/${action}`, {}, crypto.randomUUID(), 'POST');
            q.refresh();
        }
        catch (e) {
            setFailure(e);
        }
        finally {
            setPending(null);
        }
    };
    return <>
        <PageHead eyebrow="CLASSEMENT" title="Plan de classement"
            description="Organiser les séries et catégories documentaires du périmètre courant.">
            {canManage && <button className="btn secondary" disabled={q.loading || !!q.error} onClick={() => setImporting(true)}>
                Importer un plan
            </button>}
            {canManage && <button className="btn primary" onClick={() => setCreating(true)}>Créer un nœud</button>}
        </PageHead>
        {failure ? <ErrorNotice error={failure}/> : null}
        <div className="panel">
            {q.loading ? <Busy/>
                : q.error ? <div className="panel-padding"><ErrorNotice error={q.error} onRetry={q.refresh}/></div>
                : !plan.length ? <Empty title="Aucun nœud de classement" description="Créez le premier nœud pour ce périmètre."/>
                : <div className="table-scroll"><table>
                    <thead><tr><th>Libellé</th><th>Type</th><th>Code</th><th>Statut</th><th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{plan.map(({ node, depth }) => <tr key={node.id}>
                        <td style={{ paddingLeft: 12 + depth * 20 }}>
                            <strong>{node.libelle}</strong>
                            <ResourceDetailsButton resource="classificationNode" id={node.id} title={node.libelle}/>
                        </td>
                        <td>{display(node.typeNoeud)}</td>
                        <td>{node.code ?? '—'}</td>
                        <td><Badge value={node.statut}/></td>
                        <td>{canManage && <NodeActions node={node} nodes={nodes} pending={pending === node.id}
                            onToggle={toggle} onChanged={q.refresh}/>}</td>
                    </tr>)}</tbody>
                </table></div>}
        </div>
        {creating && <CreateNodeDialog nodes={nodes} onClose={() => setCreating(false)} onCreated={q.refresh}/>}
        {importing && <ClassificationImport nodes={nodes} institutionId={scope.institutionId ?? null}
            onClose={() => setImporting(false)} onDone={q.refresh}/>}
    </>;
}
