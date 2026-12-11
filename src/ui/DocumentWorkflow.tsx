import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { formatDay } from '../core/format';
import { ApiError } from '../core/http';
import { can } from '../core/policy';
import type { WorkflowInstance, WorkflowTask } from '../core/types';
import { IntentKey } from '../core/validation';
import { ActionsMenu } from './ActionsMenu';
import { Badge, Busy, Empty, ErrorNotice, Field, Notice, formatDate, useResource } from './components';
import { Fold } from './Fold';
import { IntakeLinkPicker } from './IntakeLinkPicker';
import { OptionalFields, useOptionalFields } from './OptionalFields';
import { ResourceDetailsButton } from './ResourceDetails';
import { useTechnicalDetails } from './useTechnicalDetails';
import { useWorkspace } from './workspace';
import { CancelWorkflowDialog, CompleteTaskDialog } from './WorkflowDialogs';
import { WorkflowDefinitionChoice } from './WorkflowDefinitionChoice';
import { WorkflowPath, WorkflowPerson } from './WorkflowPath';
import './DocumentWorkflow.css';

const running = (instance: WorkflowInstance) => instance.status === 'EN_COURS' || instance.status === 'SUSPENDU';
const waiting = (task: WorkflowTask) => task.status === 'OUVERTE' || task.status === 'EN_COURS';

/** « 2 terminés · 1 annulé » : ce que contient la liste des circuits précédents, avant de l'ouvrir. */
function summary(instances: WorkflowInstance[]) {
    const done = instances.filter(i => i.status === 'TERMINE').length;
    const cancelled = instances.filter(i => i.status === 'ANNULE').length;
    return [done ? `${done} terminé${done > 1 ? 's' : ''}` : '', cancelled ? `${cancelled} annulé${cancelled > 1 ? 's' : ''}` : '']
        .filter(Boolean).join(' · ');
}

interface TaskToDoProps {
    task: WorkflowTask;
    busy: boolean;
    canCancel: boolean;
    onClaim: () => void;
    onComplete: () => void;
}

/** L'étape qui attend quelqu'un : qui peut agir, avant quand, et le seul bouton utile. */
function TaskToDo({ task, busy, canCancel, onClaim, onComplete }: TaskToDoProps) {
    const { me } = useSession();
    const { scope } = useWorkspace();
    const open = task.status === 'OUVERTE';
    // une étape prise (ou attribuée) n'est faisable que par cette personne : le serveur refuse les autres
    const mine = !task.assignedUserId || task.assignedUserId === me?.user.id;
    // le serveur dit si cette personne peut prendre l'étape : sinon le bouton ne mènerait qu'à un refus
    const refused = open && mine && task.claimable === false;
    const orphan = refused && task.roleHasHolder === false;
    const allowed = mine && !refused && can(me, open ? 'WORKFLOW_TASK_CLAIM' : 'WORKFLOW_TASK_COMPLETE', scope);
    const late = !!task.dueAt && Date.parse(task.dueAt) < Date.now();
    const due = task.dueAt ? formatDate(task.dueAt) : '';
    return <div className={'circuit-todo' + (late ? ' late' : '')}>
        <div>
            <p className="circuit-todo-title">À faire maintenant : <span translate={task.stepLabel ? 'no' : undefined}>
                {task.stepLabel ?? 'Étape'}</span></p>
            <p>
                {open && !task.assignedUserId && <span>Personne ne l’a encore pris en charge.</span>}
                {open && task.assignedUserId && (mine ? <span>Cette étape vous est attribuée.</span>
                    : <span>Étape attribuée à <WorkflowPerson task={task}/></span>)}
                {!open && (mine && task.assignedUserId ? <span>Vous avez pris cette étape en charge.</span>
                    : <span>Prise en charge par <WorkflowPerson task={task}/>. Seule cette personne peut terminer l’étape.</span>)}
                {open && task.roleName && <> <span>Rôle attendu : <span translate="no">{task.roleName}</span></span></>}
            </p>
            {refused && <p><strong>{orphan
                ? 'Aucun compte actif n’a ce rôle : l’étape ne peut pas avancer. Demandez à un administrateur de l’attribuer.'
                : 'Vous n’avez pas le rôle ou le droit nécessaire pour la prendre en charge.'}</strong>
                {orphan && canCancel && <> <span>Vous pouvez aussi annuler le circuit (bouton « Plus »).</span></>}</p>}
            {due && <p>{late ? `En retard : à traiter avant le ${due}` : `À traiter avant le ${due}`}</p>}
        </div>
        {allowed && open && <button type="button" className="btn primary" disabled={busy} onClick={onClaim}>Prendre en charge</button>}
        {allowed && !open && <button type="button" className="btn primary" onClick={onComplete}>Terminer l’étape</button>}
    </div>;
}

interface StartCircuitProps {
    again: boolean;
    starting: boolean;
    definitionId: string;
    intakeId: string;
    fields: ReturnType<typeof useOptionalFields>;
    onDefinition: (id: string) => void;
    onIntake: (id: string) => void;
    onStart: () => void;
}

/** Démarrer un circuit : un bouton ; le choix d'un autre circuit reste replié. */
function StartCircuit(props: StartCircuitProps) {
    const { again, starting, definitionId, intakeId, fields, onDefinition, onIntake, onStart } = props;
    const [technical, setTechnical] = useTechnicalDetails();
    return <div className="circuit-start">
        <div className="circuit-start-line">
            <div>
                <strong>{again ? 'Faire passer un nouveau circuit' : 'Aucun circuit en cours'}</strong>
                <small>{definitionId ? 'Le circuit choisi ci-dessous sera utilisé.'
                    : 'Le circuit prévu pour ce type de document sera utilisé.'}</small>
            </div>
            <button type="button" className={'btn ' + (again ? 'secondary' : 'primary')} disabled={starting} onClick={onStart}>
                Démarrer le circuit</button>
        </div>
        <details className="circuit-options">
            <summary>Choisir un autre circuit</summary>
            <div className="form-grid">
                <WorkflowDefinitionChoice value={definitionId} onChange={onDefinition} disabled={starting}/>
                {technical && <OptionalFields form={fields} disabled={starting}/>}
                <Field label="Entrée archivistique associée">
                    <IntakeLinkPicker value={intakeId} onChange={onIntake} disabled={starting}/></Field>
            </div>
            <button type="button" className="circuit-technical" onClick={() => setTechnical(!technical)}>
                {technical ? 'Masquer les détails techniques' : 'Afficher les détails techniques'}</button>
        </details>
    </div>;
}

/** L'onglet « Traitement » d'un document : l'étape à faire, le parcours du circuit, puis les circuits passés. */
export function WorkflowPanel({ documentId }: { documentId: string }) {
    const { me, workflow, epoch } = useSession();
    const { scope } = useWorkspace();
    const startFields = useOptionalFields('workflowStart');
    const startIntent = useRef(new IntentKey());
    const [intakeId, setIntakeId] = useState('');
    const [definitionId, setDefinitionId] = useState('');
    const [starting, setStarting] = useState(false);
    const [cancelling, setCancelling] = useState<WorkflowInstance | null>(null);
    const [completing, setCompleting] = useState<WorkflowTask | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<unknown>(null);
    const instancesQ = useResource<WorkflowInstance[]>(s => workflow!.documentWorkflows(documentId, s),
        'document-workflows:' + documentId + epoch);
    // le serveur les rend du plus récent au plus ancien
    const instances = instancesQ.data ?? [];
    const active = instances.find(running);
    const shown = active ?? (instances[0]?.status === 'TERMINE' ? instances[0] : undefined);
    const earlier = instances.filter(i => i !== shown);
    const canStart = can(me, 'WORKFLOW_START', scope) && !active;
    const canCancel = can(me, 'WORKFLOW_CANCEL', scope);
    const start = async () => {
        if (starting) return;
        setStarting(true); setActionError(null);
        try {
            const chosen = { ...(definitionId ? { definitionId } : {}), ...(intakeId ? { entreeArchivistiqueId: intakeId } : {}) };
            const body = { ...startFields.payload(), ...chosen };
            const path = `/documents/${documentId}/workflow`;
            await workflow!.command(path, body, startIntent.current.forRequest('POST', path, body), 'POST');
            startIntent.current.clear();
            instancesQ.refresh();
        }
        catch (e) {
            setActionError(e);
        }
        finally {
            setStarting(false);
        }
    };
    const claim = async (task: WorkflowTask) => {
        setBusy(task.taskId); setActionError(null);
        try {
            await workflow!.command(`/workflow-tasks/${task.taskId}/claim`, {}, crypto.randomUUID(), 'POST');
            instancesQ.refresh();
        }
        catch (e) {
            setActionError(e);
        }
        finally {
            setBusy(null);
        }
    };
    const missing = actionError instanceof ApiError && actionError.code === 'WORKFLOW_DEFINITION_MISSING';
    // le serveur masque un refus de droit en « tâche introuvable » : ici, l'étape est sous les yeux
    const claimRefused = actionError instanceof ApiError && actionError.code === 'WORKFLOW_TASK_NOT_FOUND';
    const startedOn = shown ? formatDay(shown.startedAt) : '';
    const endedOn = shown?.completedAt ? formatDay(shown.completedAt) : '';
    const nothing = !instances.length && !canStart;
    return <>
        <section className="panel circuit" aria-label="Circuit de validation">
            <div className="circuit-head">
                <div className="circuit-title">
                    <h3>Circuit de validation</h3>
                    {shown && <><Badge value={shown.status}/><small>{`démarré le ${startedOn}`}</small></>}
                </div>
                {shown && <ActionsMenu label="Plus">{close => <>
                    <ResourceDetailsButton resource="workflow" id={shown.instanceId}/>
                    {canCancel && running(shown) && <button type="button" className="btn secondary"
                        onClick={() => { close(); setCancelling(shown); }}>Annuler le circuit</button>}
                </>}</ActionsMenu>}
            </div>
            {actionError !== null && (missing
                ? <Notice tone="warning"><strong>Aucun circuit ne s’applique à ce type de document.</strong> Un circuit actif doit
                    être lié au type du document (page « Circuits de validation », fiche du circuit, rubrique « Types de documents
                    liés »).</Notice>
                : claimRefused ? <Notice tone="warning"><strong>Votre compte ne peut pas prendre cette étape en charge.</strong>
                    {' '}Elle demande un rôle que vous n’avez pas, ou elle a changé entre-temps : actualisez la page.</Notice>
                    : <ErrorNotice error={actionError}/>)}
            {instancesQ.loading ? <Busy /> : instancesQ.error ? <ErrorNotice error={instancesQ.error} onRetry={instancesQ.refresh}/> : <>
                {active?.status === 'SUSPENDU' && <Notice tone="warning">Le circuit est suspendu : aucune action pour le moment.</Notice>}
                {active?.status === 'EN_COURS' && active.tasks.filter(waiting).map(task => <TaskToDo key={task.taskId} task={task}
                    busy={busy === task.taskId} canCancel={canCancel} onClaim={() => claim(task)} onComplete={() => setCompleting(task)}/>)}
                {shown?.status === 'TERMINE' && <p className="circuit-done">
                    {endedOn ? `Circuit terminé le ${endedOn}` : 'Circuit terminé'}</p>}
                {shown && <><h4>Parcours</h4><WorkflowPath tasks={shown.tasks}/></>}
                {canStart && <StartCircuit again={!!shown} starting={starting} definitionId={definitionId} intakeId={intakeId}
                    fields={startFields} onDefinition={setDefinitionId} onIntake={setIntakeId} onStart={start}/>}
                {nothing && <Empty title="Aucun circuit de validation"
                    description="Aucun circuit n’a encore été démarré pour ce document."/>}
                {!shown && !canStart && !nothing && <p>Aucun circuit en cours</p>}
            </>}
        </section>
        {earlier.length > 0 && <Fold title="Circuits précédents" hint={summary(earlier)}>
            <div className="panel circuit">{earlier.map(instance => <div key={instance.instanceId} className="circuit-earlier">
                <div className="circuit-title">
                    <Badge value={instance.status}/><small>{`démarré le ${formatDay(instance.startedAt)}`}</small>
                    <ResourceDetailsButton resource="workflow" id={instance.instanceId}/>
                </div>
                <WorkflowPath tasks={instance.tasks}/>
            </div>)}</div>
        </Fold>}
        {cancelling && <CancelWorkflowDialog instanceId={cancelling.instanceId} onClose={() => setCancelling(null)}
            onDone={instancesQ.refresh} />}
        {completing && <CompleteTaskDialog task={completing} onClose={() => setCompleting(null)} onDone={instancesQ.refresh}/>}
    </>;
}
