import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { formatDay } from '../core/format';
import { can } from '../core/policy';
import { retentionSituation } from '../core/retentionSituation';
import type { RetentionGesture, RetentionRight, RetentionStep } from '../core/retentionSituation';
import type { Disposition, RetentionEvent, RetentionPlanning } from '../core/types';
import { CloseDocumentDialog } from './CloseDocumentDialog';
import { Busy, ErrorNotice, useResource } from './components';
import { CertificateButton } from './Destruction';
import { useFilingReader, type Filing } from './Filing';
import { Icon } from './icons';
import { EntityName } from './names';
import {
    ExecuteDispositionDialog, ProposeDispositionDialog, ReexamineDispositionDialog, ValidateDispositionDialog
} from './RecordRetention';
import { RetentionPlanningBox } from './RetentionPlanningBox';
import { DeclareTriggerEventDialog } from './TriggerEvents';
import { useWorkspace } from './workspace';

const RIGHTS: Record<RetentionRight, string> = {
    close: 'DOCUMENT_CLOSE', schedule: 'RETENTION_SCHEDULE', rules: 'RETENTION_RULE_MANAGE',
    propose: 'DISPOSITION_PROPOSE', validate: 'DISPOSITION_VALIDATE', execute: 'DISPOSITION_EXECUTE'
};
const GESTURES: Record<RetentionGesture, string> = {
    close: 'Clore le document', schedule: 'Planifier la conservation', declare: 'Constater l’événement',
    configure: 'Configurer une règle', propose: 'Proposer une décision', validate: 'Valider ou rejeter',
    execute: 'Exécuter la décision', reexamine: 'Réexaminer'
};

interface Loaded<T> { data?: T; error?: unknown; loading: boolean; refresh: () => void }

function Step({ step }: { step: RetentionStep }) {
    const who = step.by && <> · <EntityName kind="users" id={step.by}/></>;
    return <li className={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
        {step.label}
        <small>{step.state === 'done' ? <>{formatDay(step.at)}{who}</>
            : step.key === 'due' ? formatDay(step.at)
                : step.state === 'current' ? 'à faire' : 'à venir'}</small>
    </li>;
}

export interface RetentionCardProps {
    documentId: string;
    dossierId: string | null;
    businessStatus: string;
    events: Loaded<RetentionEvent[]>;
    planning: Loaded<RetentionPlanning | null>;
    held: boolean;
    revision: number;
    onChanged: () => void;
    onDocumentChanged: () => void;
    onConfigureRule: () => void;
    /** Les messages qui concernent ce document (archives intermédiaires, versement, tri). */
    children?: React.ReactNode;
}

/** « Jusqu'à quand garder ce document, et que faire maintenant ? » */
export function RetentionCard(props: RetentionCardProps) {
    const { documentId, dossierId, businessStatus, events, planning, held, revision, onChanged, onDocumentChanged } = props;
    const { me, records, retention, epoch } = useSession();
    const { scope } = useWorkspace();
    const readFiling = useFilingReader();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [asking, setAsking] = useState<Filing | null>(null);
    // le geste ouvert garde sa décision : la carte se relit pendant que la fenêtre reste affichée
    const [acting, setActing] = useState<{ gesture: RetentionGesture; disposition?: Disposition; eventId?: string } | null>(null);
    // la fenêtre signale la réussite puis se ferme dans le même geste : un état serait encore l'ancien
    const done = useRef(false);
    const rights = new Set((Object.keys(RIGHTS) as RetentionRight[]).filter(right => can(me, RIGHTS[right], scope)));
    const facts = {
        businessStatus, events: events.data ?? [], planning: planning.data, held, me: me?.user.id, rights
    };
    const event = retentionSituation({ ...facts, dispositions: [] }).event;
    const decided = !!event && ['ECHEANCE', 'EN_DECISION', 'CLOTURE'].includes(event.status);
    const dispositions = useResource<Disposition[]>(
        s => decided ? retention!.eventDispositions(event.id, s) : Promise.resolve([]),
        `current-dispositions:${event?.id}:${decided}:${revision}:${epoch}`);
    const view = retentionSituation({ ...facts, dispositions: dispositions.data ?? [] });
    const loading = events.loading || (!event && planning.loading) || (decided && dispositions.loading);

    const run = async (work: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await work();
        } catch (cause) {
            setError(cause);
        } finally {
            setBusy(false);
        }
    };
    const close = () => run(async () => {
        const filing = await readFiling(documentId);
        // document non classé : la question d'abord, la clôture se fait alors dans la fenêtre
        if (filing.need !== 'none') {
            setAsking(filing);
            return;
        }
        await records!.command('/documents/' + documentId + '/close', {}, crypto.randomUUID(), 'POST');
        onDocumentChanged();
    });
    const schedule = () => run(async () => {
        await retention!.schedule(documentId, crypto.randomUUID());
        onChanged();
    });
    const start = (gesture: RetentionGesture) => {
        if (gesture === 'close') void close();
        else if (gesture === 'schedule') void schedule();
        else if (gesture === 'configure') props.onConfigureRule();
        else setActing({ gesture, disposition: view.disposition, eventId: view.event?.id });
    };
    const closeDialog = () => {
        setActing(null);
        if (done.current) {
            done.current = false;
            onChanged();
        }
    };
    const succeeded = () => { done.current = true; };
    const button = (gesture: RetentionGesture | undefined, kind: string) => gesture &&
        <button type="button" className={'btn ' + kind} disabled={busy} onClick={() => start(gesture)}>{GESTURES[gesture]}</button>;
    const executed = view.disposition?.status === 'EXECUTEE' && view.disposition.decision === 'ELIMINER' ? view.disposition : undefined;
    const rule = planning.data?.rule;
    const target = acting?.disposition;

    return <>
        <section className="panel retention-card" aria-label="Où en est la conservation">
            {loading ? <Busy/> : events.error ? <ErrorNotice error={events.error} onRetry={events.refresh}/> : <>
                <div className="retention-head">
                    <div><h3>{view.title}</h3><p>{view.detail}</p>{view.note && <p className="retention-note">{view.note}</p>}</div>
                    <div className="retention-actions">
                        {button(view.gesture, 'primary')}
                        {button(view.secondary, 'secondary')}
                        {executed && <CertificateButton label="Certificat de destruction"
                            load={signal => retention!.certificateOfAction(executed.id, signal)}/>}
                    </div>
                </div>
                {held && <p className="retention-hold"><Icon name="alert" size={16}/>
                    Gel légal en cours : rien ne peut être décidé ni exécuté tant qu’il n’est pas levé.</p>}
                {view.checks && planning.data && <RetentionPlanningBox planning={planning.data} bare/>}
                {view.steps && <ol className="retention-steps" aria-label="Étapes de la conservation">
                    {view.steps.map(step => <Step key={step.key} step={step}/>)}
                </ol>}
                {dispositions.error ? <ErrorNotice error={dispositions.error} onRetry={dispositions.refresh}/> : null}
            </>}
            {error ? <ErrorNotice error={error}/> : null}
            {props.children}
        </section>
        {asking && <CloseDocumentDialog documentId={documentId} filing={asking}
            onClose={classified => { setAsking(null); if (classified) onDocumentChanged(); }}
            onDone={() => { setAsking(null); onDocumentChanged(); }}/>}
        {acting?.gesture === 'declare' && rule?.triggerEventTypeId && <DeclareTriggerEventDialog documentId={documentId}
            dossierId={dossierId} typeId={rule.triggerEventTypeId} typeLabel={rule.triggerEventTypeLabel ?? 'Événement déclencheur'}
            onClose={closeDialog} onDone={() => { setActing(null); onChanged(); }}/>}
        {acting?.gesture === 'propose' && acting.eventId &&
            <ProposeDispositionDialog eventId={acting.eventId} onClose={closeDialog} onSuccess={succeeded}/>}
        {acting?.gesture === 'validate' && target && <ValidateDispositionDialog dispositionId={target.id} decision={target.decision}
            onClose={closeDialog} onSuccess={succeeded}/>}
        {acting?.gesture === 'execute' && target && <ExecuteDispositionDialog dispositionId={target.id} decision={target.decision}
            onClose={closeDialog} onSuccess={succeeded}/>}
        {acting?.gesture === 'reexamine' && target &&
            <ReexamineDispositionDialog dispositionId={target.id} onClose={closeDialog} onSuccess={succeeded}/>}
    </>;
}
