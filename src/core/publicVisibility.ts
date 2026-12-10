// Ce qui empêche le public de voir un document, d'après ce que la personne a le droit de lire.
// Le verdict, lui, vient toujours du serveur : ces conditions ne font que l'expliquer.
import type { AccessRestriction, ConfidentialityLevel, Publication } from './types.js';
import type { RedactionZone } from './communicability.js';

/** Ce que les rubriques de l'onglet ont lu ; une valeur absente n'est ni lue ni jugée. */
export interface VisibilityFacts {
    publications?: readonly Publication[];
    restrictions?: readonly AccessRestriction[];
    zones?: readonly RedactionZone[];
}

export interface VisibilityDocument {
    confidentiality?: ConfidentialityLevel;
    personalData?: 'A_EVALUER' | 'AUCUNE' | 'PRESENTES';
    sensitiveData?: boolean;
}

export interface Condition {
    key: 'publication' | 'confidentiality' | 'personal' | 'restrictions' | 'redaction';
    met: boolean;
    text: string;
    hint?: string;
}

const LIFTED = ['INACTIF', 'LEVEE', 'EXPIREE', 'ANNULEE'];

/** Une restriction qui s'applique maintenant : ni levée, ni à venir, ni échue (même règle que le serveur). */
export function inForce(restriction: AccessRestriction, now = Date.now()): boolean {
    return !LIFTED.includes(restriction.statut) && Date.parse(restriction.dateDebut) <= now
        && (!restriction.dateFin || Date.parse(restriction.dateFin) > now);
}

const LEVELS: Record<ConfidentialityLevel, string> = {
    PUBLIC: 'Confidentialité : publique', INTERNE: 'Confidentialité : interne',
    CONFIDENTIEL: 'Confidentialité : confidentiel', SECRET: 'Confidentialité : secret'
};

function confidentialityCondition(level: ConfidentialityLevel): Condition {
    const condition: Condition = { key: 'confidentiality', met: level === 'PUBLIC', text: LEVELS[level] };
    if (level === 'INTERNE') condition.hint = 'La publication permet de le rendre public, avec un motif.';
    else if (level !== 'PUBLIC') condition.hint = 'Ce document reste protégé par sa confidentialité.';
    return condition;
}

function personalCondition(document: VisibilityDocument): Condition {
    const evaluation = document.personalData ?? 'A_EVALUER';
    if (evaluation === 'A_EVALUER') {
        return { key: 'personal', met: false, text: 'Données personnelles : à évaluer', hint: 'Se règle dans l’onglet « Document ».' };
    }
    if (evaluation === 'PRESENTES' || document.sensitiveData) {
        return { key: 'personal', met: false, text: 'Données personnelles ou sensibles présentes',
            hint: 'Un document qui en contient ne peut pas être montré au public.' };
    }
    return { key: 'personal', met: true, text: 'Aucune donnée personnelle ni sensible' };
}

export function publicConditions(document: VisibilityDocument, facts: VisibilityFacts, now = Date.now()): Condition[] {
    const conditions: Condition[] = [];
    if (facts.publications) {
        const published = facts.publications.some(p => p.statut === 'PUBLIEE' && p.visibilite === 'PUBLIC');
        conditions.push({ key: 'publication', met: published,
            text: published ? 'Un fichier est publié pour le public' : 'Aucun fichier publié pour le public' });
    }
    if (document.confidentiality) conditions.push(confidentialityCondition(document.confidentiality));
    conditions.push(personalCondition(document));
    if (facts.restrictions) {
        const open = facts.restrictions.filter(r => inForce(r, now)).length;
        conditions.push({ key: 'restrictions', met: !open,
            text: open ? `Restrictions d’accès en cours : ${open}` : 'Aucune restriction d’accès en cours' });
    }
    if (facts.zones) {
        const hidden = facts.zones.filter(z => z.status === 'ACTIVE').length;
        conditions.push({ key: 'redaction', met: !hidden, text: hidden ? `Zones occultées : ${hidden}` : 'Aucune zone occultée' });
    }
    return conditions;
}
