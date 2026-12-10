import { ResourceDetailsButton } from '../ui/ResourceDetails';
import { OptionalFields, useOptionalFields } from '../ui/OptionalFields';
import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { can } from '../core/policy';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Modal, Field } from '../ui/components';
import type { LegalSource } from '../core/types';
import { CommunicabilityCatalogPanel } from '../ui/Communicability';

function CreateSourceDialog({ onClose, onCreated }: {
    onClose: () => void;
    onCreated: () => void;
}) {
    const { rights } = useSession();
    const [typeSource, setTypeSource] = useState('');
    const [reference, setReference] = useState('');
    const [titre, setTitre] = useState('');
    const [autorite, setAutorite] = useState('');
    const extra = useOptionalFields('source');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await rights!.command('/sources', { ...extra.payload(), typeSource: typeSource.trim(), reference: reference.trim(), titre: titre.trim() || null, autorite: autorite.trim() || null }, crypto.randomUUID(), 'POST');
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
    return <Modal title="Créer une source juridique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                
                <Field label="Type" hint="Ex. LOI, DECRET, CIRCULAIRE"><input value={typeSource} onChange={e => setTypeSource(e.target.value)} required maxLength={50} disabled={busy}/></Field>
                <Field label="Référence" wide><input value={reference} onChange={e => setReference(e.target.value)} required maxLength={255} disabled={busy}/></Field>
                <Field label="Titre" wide hint="Optionnel"><input value={titre} onChange={e => setTitre(e.target.value)} disabled={busy}/></Field>
                <Field label="Autorité" hint="Optionnelle"><input value={autorite} onChange={e => setAutorite(e.target.value)} maxLength={255} disabled={busy}/></Field>
            <details className="span2"><summary>Informations complémentaires</summary><div className="form-grid"><OptionalFields form={extra} disabled={busy}/></div></details>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Créer</button></footer>
        </form>
    </Modal>;
}

export function RightsPage() {
    const { me, rights, epoch } = useSession();
    const { scope: workspaceScope } = useWorkspace();
    const canManage = can(me, 'RIGHTS_SOURCE_MANAGE', {});
    const [creating, setCreating] = useState(false);
    const sourcesQ = useResource<LegalSource[]>(s => rights!.sources(s), 'rights-sources:' + epoch);
    return <><PageHead eyebrow="DROITS" title="Droits et sources juridiques" description="Référentiel national des sources juridiques utilisées pour motiver les statuts et restrictions d’accès.">
        {canManage && <button className="btn primary" onClick={() => setCreating(true)}>Créer une source</button>}
    </PageHead>
        <div className="panel">
            <div className="section-heading"><h3>Sources juridiques</h3></div>
            {sourcesQ.loading ? <Busy /> : sourcesQ.error ? <ErrorNotice error={sourcesQ.error} onRetry={sourcesQ.refresh}/> : sourcesQ.data?.length ? <div className="table-scroll"><table><thead><tr><th>Type</th><th>Référence</th><th>Titre</th><th>Autorité</th></tr></thead><tbody>{sourcesQ.data.map(s => <tr key={s.id}><td>{s.typeSource}</td><td>{s.reference}<ResourceDetailsButton resource="legalSource" id={s.id} title={s.reference} /></td><td>{s.titre ?? '—'}</td><td>{s.autorite ?? '—'}</td></tr>)}</tbody></table></div> : <Empty title="Aucune source juridique" description="Créez la première source du référentiel."/>}
        </div>
        {workspaceScope.institutionId && can(me, 'RIGHTS_READ', workspaceScope) && <CommunicabilityCatalogPanel institutionId={workspaceScope.institutionId}
            canCatalog={can(me, 'RIGHTS_SOURCE_MANAGE', workspaceScope)} canApply={can(me, 'RIGHTS_RESTRICTION_MANAGE', workspaceScope)}/>}
        {creating && <CreateSourceDialog onClose={() => setCreating(false)} onCreated={sourcesQ.refresh}/>}
        </>;
}
