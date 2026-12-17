/**
 * Une rubrique du plan peut être proposée parce que son texte contient des expressions de la rubrique, ou parce que des documents
 * semblables y sont déjà rangés (ou les deux). Le serveur dit combien et lesquels ; ici on met les mots. Les champs de ressemblance
 * manquent d'un serveur plus ancien : on les lit alors comme « aucun ».
 */
export interface SimilarityInfo {
    matchedTerms: string[];
    similarCount?: number;
    similarBest?: number;
    similarExamples?: string[];
}

/** La phrase entière (jamais recollée de morceaux : la traduction se fait par phrase) ; `null` quand aucun document ne ressemble. */
export function similarSentence(candidate: SimilarityInfo): string | null {
    const count = candidate.similarCount ?? 0;
    if (count <= 0) return null;
    const best = Math.round(candidate.similarBest ?? 0);
    if (count === 1) return `Un document déjà rangé dans cette rubrique lui ressemble (ressemblance : ${best} %).`;
    return `${count} documents déjà rangés dans cette rubrique lui ressemblent (le plus proche : ${best} %).`;
}

/** Les titres de quelques-uns de ces documents, entre guillemets, pour que la personne voie sur quoi repose la proposition. */
export const similarExamples = (candidate: SimilarityInfo): string =>
    (candidate.similarExamples ?? []).map(title => '« ' + title + ' »').join(' ; ');

/** Les expressions de la rubrique retrouvées dans le texte : seulement quand il y en a (une rubrique peut ne venir que des documents). */
export const hasMatchedTerms = (candidate: SimilarityInfo): boolean => candidate.matchedTerms.length > 0;
