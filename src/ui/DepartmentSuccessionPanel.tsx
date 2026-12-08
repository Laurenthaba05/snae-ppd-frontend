import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { text } from '../core/validation';
import type { Department, SuccessionDepartment } from '../core/types';
import { CommandDialog } from './CommandDialog';
import { ErrorNotice, Field, Notice, formatDate, useResource } from './components';
import { navigate } from './navigation';
import { ReferencePicker } from './ReferencePicker';

/**
 * La réorganisation d'un service : on le ferme en désignant celui qui reprend ses droits. Les documents gardent leur service
 * d'origine. Rien ne s'affiche pour un service sans histoire quand le compte ne peut pas le fermer.
 */
export function DepartmentSuccessionPanel({ department, canManage, onChanged }: {
    department: Department;
    canManage: boolean;
    onChanged: () => void;
}) {
    const { api, epoch } = useSession();
    const q = useResource(signal => api!.departmentSuccession(department.id, signal), 'succession:' + department.id + epoch);
    const [closing, setClosing] = useState(false);
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh}/>;
    const data = q.data;
    if (!data) return null;
    const mayClose = canManage && !data.successor && department.status !== 'ARCHIVE';
    if (!data.successor && !data.predecessors.length && !mayClose) return null;
    return <section className="panel panel-padding">
        <h3>Réorganisation du service</h3>
        {data.successor && <>
            <p>
            Ce service est fermé depuis le {formatDate(data.closedAt)}. Ses droits sont repris par <ServiceLink service={data.successor}/>.
            </p>
            <p>Motif : <span translate="no">{data.reason}</span></p>
            {data.actReference && <p>Référence de l’acte : <span translate="no">{data.actReference}</span></p>}
        </>}
        {data.predecessors.length > 0 && <>
            <p>Services repris par celui-ci :</p>
            <ul>{data.predecessors.map(service => <li key={service.id}><ServiceLink service={service}/></li>)}</ul>
        </>}
        {mayClose && <>
            <p>Supprimé ou fusionné ? Fermez-le et désignez le service qui reprend ses documents.</p>
            <button type="button" className="btn secondary" onClick={() => setClosing(true)}>Fermer et désigner un successeur</button>
        </>}
        {closing && <CloseDialog department={department} onClose={() => setClosing(false)} onDone={() => { q.refresh(); onChanged(); }}/>}
    </section>;
}

function ServiceLink({ service }: { service: SuccessionDepartment }) {
    return <button type="button" className="text-link" translate="no" onClick={() => navigate('/app/departments/' + service.id)}>
        {service.nom}
    </button>;
}

function CloseDialog({ department, onClose, onDone }: { department: Department; onClose: () => void; onDone: () => void }) {
    const { api, epoch } = useSession();
    const [successorId, setSuccessor] = useState('');
    const [reason, setReason] = useState('');
    const [actReference, setActReference] = useState('');
    const impact = useResource(signal => api!.departmentImpact(department.id, signal), 'succession-impact:' + department.id + epoch);
    const build = () => {
        if (!successorId) throw new Error('Choisissez le service successeur.');
        return { successorId, reason: text(reason, 2000), actReference: actReference.trim() || null, expectedVersion: department.version };
    };
    return <CommandDialog title="Fermer ce service" description="Le service successeur reçoit les droits sur ses documents et dossiers."
        path={`/departments/${department.id}/succession`} build={build} onClose={onClose} onSuccess={() => { onDone(); onClose(); }}
        reviewNote="Les documents gardent leur service d’origine. Les sous-services ferment aussi, et leurs rôles cessent d’agir." danger
        label="Fermer le service">
        {impact.data && <div className="span2"><Notice>
            Sous-services concernés : {impact.data.descendantDepartments}. Comptes rattachés : {impact.data.attachedAccounts}.
            Attributions de rôle en cours ou à venir : {impact.data.currentOrFutureAssignments}.
        </Notice></div>}
        <p className="span2 subtle">Un sous-service qui continue d’exister doit être déplacé avant la fermeture.</p>
        <Field label="Service successeur *" wide><ReferencePicker kind="departments" label="Sélectionner le successeur" value={successorId}
            scope={{ institutionId: department.institutionId }} excludeId={department.id} onChange={setSuccessor}/></Field>
        <Field label="Motif *" wide><textarea required maxLength={2000} value={reason} onChange={e => setReason(e.target.value)}/></Field>
        <Field label="Référence de l’acte" hint="Arrêté ou note qui décide la réorganisation." wide>
            <input maxLength={200} value={actReference} onChange={e => setActReference(e.target.value)}/>
        </Field>
    </CommandDialog>;
}
