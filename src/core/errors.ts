/** Ce qu'une personne lit quand quelque chose échoue : ce qui s'est passé, quoi faire, et à part ce que l'assistance demandera. */
import { ApiError } from './http.js';

export interface ErrorView {
    title: string;
    message: string;
    /** Quoi faire maintenant, quand le message ne le dit pas déjà. */
    advice: string | null;
    /** Pour l'assistance seulement. */
    code: string | null;
    reference: string | null;
    fields: { field: string; message: string }[];
}

const UNEXPECTED = 'L’application a rencontré une erreur inattendue.';
const RELOAD = 'Actualisez la page, puis recommencez. Si cela continue, signalez-le à l’assistance.';

/** Une faute de programmation ou un refus du navigateur : leur texte, en anglais, n'a rien à dire à la personne. */
const unexpected = (error: unknown) => error instanceof TypeError || error instanceof ReferenceError || error instanceof RangeError || error instanceof SyntaxError;
const browser = (error: unknown): error is DOMException => typeof DOMException !== 'undefined' && error instanceof DOMException;

function heading(error: ApiError): { title: string; advice: string | null } {
    const { status, code } = error;
    if (status === 0) return { title: 'Le serveur ne répond pas', advice: null };
    if (status === 401) return { title: 'Session terminée', advice: null };
    if (status === 403) return { title: 'Accès refusé', advice: 'Si cette action fait partie de votre travail, demandez ce droit à l’administrateur de votre institution.' };
    if (status === 404) return { title: 'Introuvable', advice: 'Actualisez la page : l’élément a pu être retiré, ou vous n’y avez pas accès.' };
    if (status === 409) return { title: 'Impossible en l’état actuel', advice: /STALE|VERSION|OPTIMISTIC|CHANGED/.test(code) ? 'Actualisez la page pour voir la situation actuelle, puis recommencez.' : null };
    if (status === 413) return { title: 'Fichier trop volumineux', advice: null };
    if (status === 429) return { title: 'Trop de demandes à la fois', advice: 'Attendez une minute, puis réessayez.' };
    if (status === 507) return { title: 'Plus de place sur le serveur de fichiers', advice: 'Prévenez la personne qui gère le serveur.' };
    if (status >= 500) return { title: 'Service momentanément indisponible', advice: 'Réessayez dans quelques minutes. Si cela continue, signalez-le à l’assistance.' };
    if (status === 400 || status === 422) return { title: 'À corriger', advice: null };
    return { title: 'Opération non aboutie', advice: null };
}

export function describeError(error: unknown): ErrorView {
    const bare = { advice: null, code: null, reference: null, fields: [] };
    if (error instanceof ApiError) {
        const { title, advice } = heading(error);
        // une réponse perdue après un envoi : le message du réseau le dit déjà, les autres non
        const check = error.uncertain && error.code !== 'NETWORK_UNCERTAIN' ? 'Avant de recommencer, vérifiez que l’opération n’a pas déjà été enregistrée.' : null;
        return {
            title, message: error.message, advice: check ?? advice,
            code: error.code || null, reference: error.correlationId,
            fields: Object.entries(error.fieldErrors).map(([field, message]) => ({ field, message }))
        };
    }
    if (browser(error))
        return error.name === 'AbortError'
            ? { ...bare, title: 'Opération interrompue', message: 'L’opération a été arrêtée avant la fin.' }
            : { ...bare, title: 'Action refusée par le navigateur', message: 'Votre navigateur n’a pas permis cette action.', advice: 'Vérifiez les autorisations du navigateur, puis recommencez.', code: error.name };
    if (unexpected(error))
        return { ...bare, title: 'Erreur de l’application', message: UNEXPECTED, advice: RELOAD, code: (error as Error).name };
    return { ...bare, title: 'Opération non aboutie', message: error instanceof Error && error.message ? error.message : 'Une erreur est survenue.' };
}

/** Pour les écrans qui affichent une seule phrase : le message utile, sinon `fallback`. */
export function errorText(error: unknown, fallback: string): string {
    if (error instanceof ApiError) return error.message;
    if (!(error instanceof Error) || unexpected(error) || browser(error)) return fallback;
    return (error as Error).message || fallback;
}
