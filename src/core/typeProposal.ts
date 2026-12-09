/**
 * Le type d'un document proposé d'après le texte lu par l'OCR. Le serveur calcule la proposition et dit pourquoi ; ici on met les mots,
 * on décide quand la montrer et on prépare la décision. Rien ne change sur le document avant le clic d'une personne.
 */
import type { DocumentType } from './types.js';

export type ProposalStrength = 'FORTE' | 'MOYENNE' | 'FAIBLE';
export type ReadingState = 'NO_FILE' | 'PENDING' | 'READ' | 'FAILED' | 'NO_TEXT' | 'DISABLED' | 'NOT_STARTED';
export type TypeDecision = 'CONFIRM' | 'CHOOSE' | 'KEEP';

export interface ProposedType { id: string | null; code: string; label: string }
export interface TypeAlternative { type: ProposedType; score: number }
export interface TypeEvidence { signal: string; excerpt: string }

export interface TypeProposal {
    /** PROPOSEE tant que personne n'a tranché ; ensuite CONFIRMEE, CHOISIE ou GARDEE. */
    state: 'PROPOSEE' | 'CONFIRMEE' | 'CHOISIE' | 'GARDEE';
    /** Empreinte du texte lu : une décision prise sur un texte qui a changé depuis est refusée. */
    revision: string;
    suggested: ProposedType;
    strength: ProposalStrength;
    score: number;
    margin: number;
    alternatives: TypeAlternative[];
    evidence: TypeEvidence[];
    differs: boolean;
    decidedAt: string | null;
}

export interface Reading { state: ReadingState; files: number; read: number }

export interface DocumentTypeProposal {
    /** Faux quand la personne ne peut pas lire le texte du document : on ne montre alors rien. */
    available: boolean;
    currentType: ProposedType;
    reading: Reading | null;
    proposal: TypeProposal | null;
    canDecide: boolean;
}

export const STRENGTH_WORDS: Record<ProposalStrength, { title: string; hint: string }> = {
    FORTE: { title: 'Proposition très nette', hint: 'Le titre et les formules du texte désignent clairement ce type.' },
    MOYENNE: { title: 'Proposition à vérifier', hint: 'Plusieurs repères vont dans ce sens, vérifiez avant de confirmer.' },
    FAIBLE: { title: 'Proposition peu sûre', hint: 'Peu de repères : lisez le document avant de décider.' },
};

/** Il y a quelque chose à décider : une proposition en attente, et différente du type actuel. */
export function needsDecision(view: DocumentTypeProposal | null | undefined): boolean {
    return !!view?.available && view.proposal?.state === 'PROPOSEE' && view.proposal.differs;
}

/** Tant que la lecture est en cours, on relit la fiche : la proposition arrive à la fin. */
export const readingInProgress = (view: DocumentTypeProposal | null | undefined): boolean => view?.reading?.state === 'PENDING';

/**
 * Où en est la lecture du texte, dans les mots de la personne ; `null` quand il n'y a rien à dire
 * (pas de fichier à lire, ou une proposition à décider qui parle d'elle-même).
 */
export function readingMessage(view: DocumentTypeProposal | null | undefined): string | null {
    if (!view?.available || !view.reading || needsDecision(view)) return null;
    switch (view.reading.state) {
        case 'NO_FILE': return null;
        case 'PENDING': return 'Lecture du texte en cours…';
        case 'FAILED': return 'La lecture du texte a échoué. Le document peut être classé à la main.';
        case 'NO_TEXT': return 'Aucun texte n’a pu être lu sur ce document.';
        case 'DISABLED': return 'La lecture automatique du texte n’est pas activée sur ce serveur.';
        case 'NOT_STARTED': return 'Le texte de ce document n’a pas encore été lu.';
        case 'READ':
            if (!view.proposal) return 'Le texte a été lu, mais rien ne permet de reconnaître le type du document.';
            // une proposition déjà tranchée se lit dans l'historique des corrections, pas ici
            return view.proposal.state === 'PROPOSEE' ? 'Le texte lu correspond au type actuel du document.' : null;
    }
}

/** Les types qu'on peut choisir à la place de celui proposé : actifs, par ordre alphabétique, sans le type actuel. */
export function otherTypes(types: DocumentType[], currentId: string, suggestedId: string | null): DocumentType[] {
    return types.filter(type => type.status === 'ACTIF' && type.id !== currentId && type.id !== suggestedId)
        .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

export interface DecisionBody {
    decision: TypeDecision;
    typeDocumentId: string | null;
    expectedVersion: number;
    revision: string;
}

export function decisionBody(decision: TypeDecision, typeId: string | null, expectedVersion: number, revision: string): DecisionBody {
    if (decision === 'CHOOSE' && !typeId) throw new Error('Choisissez un type de document.');
    return { decision, typeDocumentId: decision === 'CHOOSE' ? typeId : null, expectedVersion, revision };
}
