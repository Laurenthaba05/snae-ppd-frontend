import { dayText } from './placement.js';
import type { Disposition, RetentionEvent, RetentionPlanning } from './types.js';

/**
 * Ce que l'onglet « Conservation » dit en tête : jusqu'à quand garder le document, où l'on en est et quel est le prochain geste.
 * Les règles sont celles du serveur : trois personnes différentes proposent, valident et exécutent ; un gel légal suspend et bloque.
 */
export type RetentionGesture = 'close' | 'schedule' | 'declare' | 'configure' | 'propose' | 'validate' | 'execute' | 'reexamine';
export type RetentionRight = 'close' | 'schedule' | 'rules' | 'propose' | 'validate' | 'execute';
export type StepState = 'done' | 'current' | 'todo';
export interface RetentionStep { key: string; label: string; state: StepState; at?: string | null; by?: string | null }

export interface RetentionSituation {
    title: string;
    detail: string;
    note?: string;
    gesture?: RetentionGesture;
    secondary?: RetentionGesture;
    /** Montrer ce qui manque pour qu'une échéance existe. */
    checks?: boolean;
    steps?: RetentionStep[];
    event?: RetentionEvent;
    disposition?: Disposition;
}

export interface RetentionFacts {
    businessStatus: string;
    events: RetentionEvent[];
    /** Absent quand le serveur ne sait pas dire ce qui manque. */
    planning?: RetentionPlanning | null;
    /** Les décisions de l'échéance courante. */
    dispositions: Disposition[];
    held: boolean;
    me?: string | null;
    rights: ReadonlySet<RetentionRight>;
}

const OPEN = ['PLANIFIE', 'ECHEANCE', 'EN_DECISION', 'SUSPENDU'];

/** L'échéance dont il s'agit aujourd'hui : l'ouverte la plus proche, sinon la dernière close. Une échéance annulée ne compte pas. */
export function currentEvent(events: RetentionEvent[]): RetentionEvent | undefined {
    const open = events.filter(e => OPEN.includes(e.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (open.length) return open[0];
    return events.filter(e => e.status === 'CLOTURE').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))[0];
}

const PROPOSED: Record<string, string> = {
    ELIMINER: 'Décision proposée : éliminer le document',
    CONSERVER_DEFINITIVEMENT: 'Décision proposée : conserver définitivement',
    TRANSFERER: 'Décision proposée : transférer le document',
    REEXAMINER: 'Décision proposée : réexaminer plus tard'
};
const VALIDATED: Record<string, string> = {
    ELIMINER: 'Décision validée : éliminer le document',
    CONSERVER_DEFINITIVEMENT: 'Décision validée : conserver définitivement',
    TRANSFERER: 'Décision validée : transférer le document',
    REEXAMINER: 'Décision validée : réexaminer plus tard'
};

function unplanned({ businessStatus, planning, rights }: RetentionFacts): RetentionSituation {
    const offer = (gesture: RetentionGesture, right: RetentionRight) => rights.has(right) ? gesture : undefined;
    const open = businessStatus !== 'CLOS';
    if (!planning) {
        return {
            title: 'Aucune échéance planifiée', detail: 'Le document doit être clos et une règle de conservation applicable doit exister.',
            gesture: open ? offer('close', 'close') : offer('schedule', 'schedule')
        };
    }
    const has = (code: string) => planning.blockers.includes(code);
    if (has('DOCUMENT_PERMANENTLY_PRESERVED')) {
        return { title: 'Ce document est conservé définitivement', detail: 'Sa conservation ne se replanifie pas.' };
    }
    const configure = has('NO_APPLICABLE_RULE') || has('RULES_AMBIGUOUS') ? offer('configure', 'rules') : undefined;
    const title = 'Pas encore de date de fin de conservation';
    if (!planning.documentClosed) {
        const close = open ? offer('close', 'close') : undefined;
        return {
            title, detail: 'La date se calcule quand le document est clos.', checks: true,
            gesture: close ?? configure, secondary: close ? configure : undefined
        };
    }
    if (planning.blockers.length) {
        const declare = has('EVENT_NOT_DECLARED') && planning.rule?.triggerEventTypeId ? offer('declare', 'schedule') : undefined;
        return { title, detail: 'Il reste à lever ce qui est marqué ci-dessous.', checks: true, gesture: declare ?? configure };
    }
    return {
        title: 'Prêt à planifier la conservation', detail: 'Aucune date n’est encore fixée.', checks: true,
        gesture: offer('schedule', 'schedule')
    };
}

function stepsOf(event: RetentionEvent, disposition: Disposition | undefined): RetentionStep[] {
    const status = disposition?.status;
    const waiting = event.status === 'PLANIFIE' || event.status === 'SUSPENDU';
    const deciding = event.status === 'ECHEANCE' || event.status === 'EN_DECISION';
    const state = (done: boolean, current: boolean): StepState => done ? 'done' : current ? 'current' : 'todo';
    const executed = status === 'EXECUTEE';
    return [
        { key: 'start', label: 'Départ du délai', state: 'done', at: event.baseDate },
        { key: 'due', label: 'Échéance', state: state(!waiting, waiting), at: event.dueDate },
        { key: 'proposed', label: 'Proposée', state: state(!!disposition, deciding),
            at: disposition?.proposedAt, by: disposition?.proposedBy },
        { key: 'validated', label: 'Validée', state: state(status === 'VALIDEE' || executed, status === 'PROPOSEE'),
            at: disposition?.validatedAt, by: disposition?.validatedBy },
        { key: 'executed', label: 'Exécutée', state: state(executed, status === 'VALIDEE'),
            at: disposition?.executedAt, by: disposition?.executedBy }
    ];
}

/** La décision qui compte : celle en cours, ou celle qui a clos l'échéance. */
function relevant(event: RetentionEvent, dispositions: Disposition[]): Disposition | undefined {
    if (event.status === 'EN_DECISION') return dispositions.find(d => d.status === 'PROPOSEE' || d.status === 'VALIDEE');
    if (event.status !== 'CLOTURE') return undefined;
    return dispositions.filter(d => d.status === 'EXECUTEE').sort((a, b) => (b.executedAt ?? '').localeCompare(a.executedAt ?? ''))[0];
}

function closedTitle(disposition: Disposition | undefined): string {
    const day = dayText(disposition?.executedAt);
    if (disposition?.decision === 'ELIMINER') return `Document éliminé le ${day}`;
    if (disposition?.decision === 'TRANSFERER') return `Document transféré le ${day}`;
    if (disposition?.decision === 'CONSERVER_DEFINITIVEMENT') return 'Document conservé définitivement';
    return 'Échéance close';
}

function awaitingValidation(facts: RetentionFacts, disposition: Disposition, detail: string): RetentionSituation {
    const title = PROPOSED[disposition.decision] ?? 'Décision proposée';
    if (facts.held) return { title, detail };
    if (!!facts.me && facts.me === disposition.proposedBy) {
        return { title, detail, note: 'Vous l’avez proposée : une autre personne doit la valider.' };
    }
    return facts.rights.has('validate') ? { title, detail, gesture: 'validate' }
        : { title, detail, note: 'Elle attend la validation d’une personne habilitée.' };
}

function awaitingExecution(facts: RetentionFacts, disposition: Disposition, detail: string): RetentionSituation {
    const title = VALIDATED[disposition.decision] ?? 'Décision validée';
    if (facts.held) return { title, detail };
    if (!!facts.me && (facts.me === disposition.proposedBy || facts.me === disposition.validatedBy)) {
        return { title, detail, note: 'L’exécution revient à une troisième personne : ni celle qui a proposé, ni celle qui a validé.' };
    }
    const gesture = disposition.decision === 'REEXAMINER' ? 'reexamine' : 'execute';
    return facts.rights.has('execute') ? { title, detail, gesture }
        : { title, detail, note: 'Elle attend son exécution par une personne habilitée.' };
}

function planned(facts: RetentionFacts, event: RetentionEvent, disposition: Disposition | undefined): RetentionSituation {
    const due = dayText(event.dueDate);
    const detail = `Échéance du ${due}.`;
    if (event.status === 'PLANIFIE') {
        const phase = dayText(event.intermediatePhaseDate);
        return {
            title: `À conserver jusqu’au ${due}`,
            detail: event.intermediatePhaseDate ? `Archives intermédiaires à partir du ${phase}.`
                : 'La décision sur son sort se prendra à cette date.'
        };
    }
    if (event.status === 'SUSPENDU') return { title: 'Délai de conservation suspendu', detail: `Échéance prévue le ${due}.` };
    if (event.status === 'CLOTURE') return { title: closedTitle(disposition), detail };
    if (event.status === 'EN_DECISION') {
        if (disposition?.status === 'PROPOSEE') return awaitingValidation(facts, disposition, detail);
        if (disposition?.status === 'VALIDEE') return awaitingExecution(facts, disposition, detail);
        return { title: 'Décision en cours', detail };
    }
    const rejected = [...facts.dispositions].sort((a, b) => b.proposedAt.localeCompare(a.proposedAt))[0]?.status === 'REJETEE';
    const title = 'Échéance atteinte : une décision est à proposer';
    const text = rejected ? `Échéance du ${due}. La proposition précédente a été rejetée.` : detail;
    if (facts.held) return { title, detail: text };
    return facts.rights.has('propose') ? { title, detail: text, gesture: 'propose' }
        : { title, detail: text, note: 'La proposition revient à une personne habilitée.' };
}

export function retentionSituation(facts: RetentionFacts): RetentionSituation {
    const event = currentEvent(facts.events);
    if (!event) return unplanned(facts);
    const disposition = relevant(event, facts.dispositions);
    // une échéance close sans décision lue (bordereau, versement) : pas de chemin, il serait faux
    const steps = event.status === 'CLOTURE' && !disposition ? undefined : stepsOf(event, disposition);
    return { ...planned(facts, event, disposition), event, disposition, steps };
}
