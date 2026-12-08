import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { BASKET_WORDS, documentPath, filledBaskets, waitingCount, type MyWork, type WorkItem } from '../core/myWork';
import { canAnywhere } from '../core/policy';
import { uuid } from '../core/validation';
import type { Page, WorkflowInboxItem } from '../core/types';
import { moduleVisible } from '../design/navigation';
import { Busy, ErrorNotice, Modal, Notice, formatDate, useResource } from './components';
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
                            else navigate(documentPath(item.documentId, true));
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

/** « Terminer » : sceller puis clore, avec une seule confirmation. Si la clôture échoue, on peut la relancer sans resceller. */
export function FinishDialog({ item, onClose, onDone }: { item: WorkItem; onClose: () => void; onDone: () => void }) {
    const { records } = useSession();
    const [busy, setBusy] = useState(false);
    const [sealed, setSealed] = useState(item.sealed);
    const [error, setError] = useState<unknown>(null);
    // les mêmes clés d'un essai à l'autre : un nouvel envoi ne rejoue pas ce qui a déjà abouti
    const keys = useRef({ seal: crypto.randomUUID(), close: crypto.randomUUID() });
    const finish = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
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
        <Notice tone="warning">Le fichier sera scellé et le document clos : ils ne se modifieront plus.</Notice>
        {!!error && sealed && !item.sealed &&
            <Notice>Le fichier est scellé, mais la clôture n’a pas abouti. Vous pouvez réessayer.</Notice>}
        {error ? <ErrorNotice error={error} /> : null}
        <div className="modal-actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button>
            <button type="button" className="btn warning" disabled={busy} onClick={finish}>{busy ? 'En cours…' : 'Terminer'}</button>
        </div>
    </Modal>;
}
