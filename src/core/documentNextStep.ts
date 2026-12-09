import { awaitsValidation } from './file-content.js';
import { currentStep, lifecycleSteps } from './lifecycle.js';
import type { DocumentFile, DocumentLifecycle } from './types.js';

/**
 * La prochaine étape d'un document, en une phrase et un seul geste : en tête de la fiche, on lit quoi faire maintenant.
 * Le serveur dit où en est le document (`DocumentLifecycle`) et quels fichiers il porte ; ici on choisit la consigne la plus précise.
 */
export type NextAction =
    | 'ADD_FILE' | 'VALIDATE_FILE' | 'FINISH' | 'REFRESH' | 'SHOW_FILES' | 'SHOW_RETENTION';

export type NextTone = 'todo' | 'wait' | 'blocked' | 'done';

export interface NextStep {
    tone: NextTone;
    title: string;
    text: string;
    /** Une phrase en plus quand le geste revient à une autre personne : la phrase complète est traduite, pas assemblée. */
    note?: string;
    /** Le geste proposé ; `null` quand il n'y a rien à faire ou que la personne n'en a pas le droit. */
    action: NextAction | null;
    label: string;
    /** Pour « Valider le fichier » : le fichier à valider. */
    fileId?: string;
}

/** Ce que la personne a le droit de faire sur ce document (le serveur revérifie tout). */
export interface NextRights {
    ingest: boolean;
    validate: boolean;
    /** Sceller puis clore. */
    finish: boolean;
    /** L'onglet « Conservation » est ouvert à la personne. */
    retention: boolean;
}

const LACKING = 'Cette étape revient à une personne habilitée.';

const pending = (file: DocumentFile) => file.scanStatus === 'PENDING_SCAN' || file.state === 'PENDING_SCAN';
const refused = (file: DocumentFile) => !pending(file) && file.scanStatus !== 'CLEAN';

/** Le geste n'est proposé que s'il est permis ; sinon la phrase dit à qui il revient. */
function gated(allowed: boolean, step: Omit<NextStep, 'action'> & { action: NextAction }): NextStep {
    return allowed ? step : { ...step, action: null, note: LACKING };
}

/**
 * `files` : les fichiers de la version courante.
 * Sans le chemin du document (serveur plus ancien), `lifecycle` est `null` : rien n'est affiché.
 */
export function nextStepOf(lifecycle: DocumentLifecycle | null, files: readonly DocumentFile[], rights: NextRights): NextStep | null {
    if (!lifecycle || lifecycle.destroyed) return null;
    const steps = lifecycleSteps(lifecycle);
    const close = steps.find(step => step.key === 'CLOSE');
    if (close?.state === 'DONE') {
        const retention = steps.find(step => step.key === 'RETENTION');
        const plan = retention?.state === 'TODO' && rights.retention;
        return {
            tone: 'done', title: 'Document terminé', label: plan ? 'Voir la conservation' : '',
            text: plan
                ? 'Le document est clos : il ne se modifie plus. Il reste à vérifier son échéance de conservation.'
                : 'Le document est clos : il ne se modifie plus.',
            action: plan ? 'SHOW_RETENTION' : null,
        };
    }
    if (lifecycle.version && !lifecycle.version.sealed) {
        const live = files.filter(file => file.state !== 'REJETE');
        const waiting = live.filter(awaitsValidation);
        if (live.length === 0) {
            return gated(rights.ingest, {
                tone: 'todo', title: 'Ajoutez le fichier', label: 'Ajouter un fichier', action: 'ADD_FILE',
                text: 'Ce document n’a pas encore de fichier. Déposez-le pour pouvoir le valider, puis le terminer.',
            });
        }
        if (live.some(pending)) {
            return {
                tone: 'wait', title: 'Le fichier est en cours de contrôle', label: 'Actualiser', action: 'REFRESH',
                text: 'Le contrôle antivirus prend quelques secondes. La page se met à jour toute seule.',
            };
        }
        if (live.some(refused)) {
            return {
                tone: 'blocked', title: 'Un fichier est refusé', label: 'Voir les fichiers', action: 'SHOW_FILES',
                text: 'Le contrôle antivirus a refusé un fichier. Écartez-le, puis déposez-en un autre.',
            };
        }
        if (waiting.length === 1) {
            return gated(rights.validate, {
                tone: 'todo', title: 'Validez le fichier', label: 'Valider le fichier', action: 'VALIDATE_FILE', fileId: waiting[0]!.id,
                text: 'Le fichier est sain. Validez-le pour confirmer que c’est le bon fichier.',
            });
        }
        if (waiting.length > 1) {
            return {
                tone: 'todo', title: 'Validez les fichiers', label: 'Voir les fichiers', action: 'SHOW_FILES',
                text: 'Plusieurs fichiers attendent leur validation. Validez-les depuis la liste.',
            };
        }
    }
    const blockers = lifecycle.version?.sealed ? lifecycle.closeBlockers : lifecycle.sealBlockers;
    const ready = lifecycle.version !== null && blockers.length === 0;
    if (ready) {
        return gated(rights.finish, {
            tone: 'todo', title: 'Terminez le document', label: 'Terminer', action: 'FINISH',
            text: 'Le fichier est validé. En terminant, le document est scellé puis clos : il ne se modifie plus.',
        });
    }
    // un obstacle que les cas ci-dessus n'expliquent pas : l'étape du chemin du document le dit,
    // le détail est dans « Fichiers & versions »
    const now = currentStep(steps);
    if (!now) return null;
    const tone = now.state === 'BLOCKED' ? 'blocked' : 'wait';
    return { tone, title: now.title, text: now.text, action: 'SHOW_FILES', label: 'Voir le détail' };
}

/** Le fichier à montrer en tête de fiche : le maître de conservation lisible, sinon le premier fichier lisible. */
export function mainFile<T extends DocumentFile>(files: readonly T[], readable: (file: T) => boolean): T | null {
    const open = files.filter(readable);
    return open.find(file => file.master) ?? open[0] ?? null;
}
