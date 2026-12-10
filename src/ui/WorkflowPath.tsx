import React from 'react';
import { formatDay } from '../core/format';
import type { WorkflowTask } from '../core/types';
import { Icon } from './icons';
import { EntityName } from './names';

/** La personne d'une étape, par son nom (retrouvé si le serveur ne le donne pas), jamais par son identifiant. */
export function WorkflowPerson({ task }: { task: WorkflowTask }) {
    if (task.assignedUserName) return <span translate="no">{task.assignedUserName}</span>;
    return task.assignedUserId ? <span translate="no"><EntityName kind="users" id={task.assignedUserId}/></span> : null;
}

const finished = (task: WorkflowTask) => task.status === 'TERMINEE' || task.status === 'ANNULEE';
const order = (task: WorkflowTask) => finished(task) ? Date.parse(task.completedAt ?? '') || 0 : Number.MAX_SAFE_INTEGER;
const LOOK = { TERMINEE: 'done', ANNULEE: 'cancelled', OUVERTE: 'current', EN_COURS: 'current' } as const;

function Progress({ task }: { task: WorkflowTask }) {
    const named = !!(task.assignedUserName || task.assignedUserId);
    const person = <WorkflowPerson task={task}/>;
    if (task.status === 'TERMINEE') return named ? <>Terminée par {person}</> : <>Terminée</>;
    if (task.status === 'ANNULEE') return <>Annulée</>;
    if (task.status === 'EN_COURS') return named ? <>En cours chez {person}</> : <>En cours</>;
    return <>En attente d’une prise en charge</>;
}

/** Le chemin parcouru dans un circuit : les étapes faites, puis celle qui attend. Les étapes à venir ne sont pas lisibles. */
export function WorkflowPath({ tasks }: { tasks: WorkflowTask[] }) {
    const ordered = [...tasks].sort((a, b) => order(a) - order(b));
    return <ol className="circuit-path" aria-label="Parcours du circuit">
        {ordered.map((task, index) => <li key={task.taskId} className={LOOK[task.status]}>
            <span className="circuit-dot" aria-hidden="true">
                {task.status === 'TERMINEE' ? <Icon name="check" size={14}/>
                    : task.status === 'ANNULEE' ? <Icon name="close" size={14}/> : index + 1}
            </span>
            <div>
                <strong translate={task.stepLabel ? 'no' : undefined}>{task.stepLabel ?? 'Étape'}</strong>
                <small>
                    <Progress task={task}/>
                    {task.roleName && <> · <span translate="no">{task.roleName}</span></>}
                    {task.completedAt && ` · ${formatDay(task.completedAt)}`}
                </small>
            </div>
        </li>)}
    </ol>;
}
