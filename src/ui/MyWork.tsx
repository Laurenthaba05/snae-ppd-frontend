import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { BASKET_WORDS, documentPath, filledBaskets, waitingCount, type MyWork, type WorkItem } from '../core/myWork';
import { canAnywhere } from '../core/policy';
import type { Page, WorkflowInboxItem } from '../core/types';
import { moduleVisible } from '../design/navigation';
import { Busy, ErrorNotice, formatDate, useResource } from './components';
import { FinishDialog } from './FinishDialog';
import { navigate } from './navigation';
import { useWorkspace } from './workspace';
import './MyWork.css';

const TASKS_SHOWN = 5;

/** En tête de l'accueil : les documents qui attendent un geste, chacun avec son bouton. */
export function MyWorkPanel() {
    const { me, demo, epoch, records, workflow } = useSession();
    const { scope } = useWorkspace();
    const [finishing, setFinishing] = useState<WorkItem | null>(null);
    const [message, setMessage] = useState('');
    const shown = !demo && !!records && canAnywhere(me, 'DOCUMENT_READ');
    const withTasks = shown && !!workflow && moduleVisible(me, 'taches', scope);
    const key = [epoch, scope.institutionId, scope.departmentId].join(':');
    const work = useResource<MyWork | null>(
        async signal => shown ? records!.myWork(scope, signal) : null, 'my-work:' + key);
    const tasks = useResource<Page<WorkflowInboxItem> | null>(
        async signal => withTasks ? workflow!.inbox('MINE', {}, 0, signal) : null, 'my-work-tasks:' + key);
    if (!shown) return null;
    const baskets = work.data ? filledBaskets(work.data) : [];
    const mine = tasks.data?.items ?? [];
    const waiting = (work.data ? waitingCount(work.data) : 0) + mine.length;
    const finished = () => {
        setFinishing(null);
        setMessage('Document terminé.');
        work.refresh();
    };
    return <section className="db-card hm-card dv-card mw" aria-label="Mon travail">
        <div className="hm-card-head"><div className="dv-card-title">
            <h2>Mon travail</h2>
            {work.data && <p>{waiting ? <>En attente : {waiting}</> : 'Rien ne vous attend pour le moment.'}</p>}
        </div></div>
        {message && <p className="mw-message" role="status">{message}</p>}
        {work.loading ? <Busy label="Recherche de ce qui vous attend…" />
            : work.error ? <ErrorNotice error={work.error} onRetry={work.refresh} /> : null}
        <div className="mw-baskets">
            {mine.length > 0 && <div className="mw-basket">
                <h3>Validations qui vous sont confiées{' '}
                    <span className="mw-count">{mine.length}{tasks.data?.hasMore ? '+' : ''}</span></h3>
                <p className="mw-hint">Approuvez ou renvoyez, depuis la boîte des tâches.</p>
                <ul>{mine.slice(0, TASKS_SHOWN).map(task => <li key={task.id}>
                    <div className="mw-what">
                        <strong translate="no">{task.documentTitle}</strong><small translate="no">{task.stepLabel}</small>
                    </div>
                    <button type="button" className="btn small primary" onClick={() => navigate('/app/taches')}>Traiter</button>
                </li>)}</ul>
            </div>}
            {baskets.map(basket => {
                const words = BASKET_WORDS[basket.code];
                return <div className="mw-basket" key={basket.code}>
                    <h3>{words.title} <span className="mw-count">{basket.total}</span></h3>
                    <p className="mw-hint">{words.hint}</p>
                    <ul>{basket.items.map(item => <li key={item.documentId}>
                        <div className="mw-what">
                            <button type="button" className="text-link" translate="no"
                                onClick={() => navigate(documentPath(item.documentId, false))}>{item.title}</button>
                            <small><span translate="no">{item.reference}</span> · {formatDate(item.createdAt)}</small>
                        </div>
                        <button type="button" className="btn small primary" onClick={() => {
                            setMessage('');
                            if (basket.code === 'A_TERMINER') setFinishing(item);
                            // le type se vérifie sur la description de la fiche ; les autres gestes se font sur ses fichiers
                            else navigate(documentPath(item.documentId, basket.code !== 'TYPE_A_CONFIRMER'));
                        }}>{words.action}</button>
                    </li>)}</ul>
                    {basket.total > basket.items.length &&
                        <p className="mw-more">Seuls les plus récents sont affichés.{' '}
                            <button type="button" className="text-link"
                                onClick={() => navigate('/app/documents')}>Voir tous les documents</button>
                        </p>}
                </div>;
            })}
        </div>
        {finishing && <FinishDialog item={finishing} onClose={() => { setFinishing(null); work.refresh(); }} onDone={finished} />}
    </section>;
}
