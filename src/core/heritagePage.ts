import type { DescriptionStatus, HeritageAssetSummary, HeritageDashboard } from './types.js';
import { DESCRIPTION_LABELS, ETAT_LABELS, PRISE_EN_CHARGE_LABELS, label } from './heritageAssets.js';
import type { StatusTab } from './catalogList.js';

/* La page Patrimoine : ses onglets, ses chiffres en tête, ce qu'une ligne de bien dit. Aucune lecture du serveur ici. */

export type HeritageTab = 'biens' | 'entrees' | 'localisation' | 'recolements' | 'conservation' | 'mouvements' | 'dossiers'
    | 'numerisation' | 'sorties' | 'referentiels';

/** Un onglet : son texte court, qui tient sur une ligne, et son nom complet, dit en info-bulle. */
export interface HeritageTabDef { key: HeritageTab; text: string; title: string }

const TABS: HeritageTabDef[] = [
    { key: 'biens', text: 'Biens', title: 'Biens patrimoniaux' },
    { key: 'entrees', text: 'Entrées', title: 'Entrées et provenance' },
    { key: 'localisation', text: 'Localisation', title: 'Localisation et vérifications' },
    { key: 'recolements', text: 'Récolements', title: 'Récolements' },
    { key: 'conservation', text: 'Conservation', title: 'Conservation' },
    { key: 'mouvements', text: 'Mouvements', title: 'Mouvements' },
    { key: 'dossiers', text: 'Prêts', title: 'Prêts et expositions' },
    { key: 'numerisation', text: 'Numérisation', title: 'Numérisation' },
    { key: 'sorties', text: 'Sorties', title: 'Sorties de collection' },
    { key: 'referentiels', text: 'Référentiels', title: 'Lieux, événements et sujets' }
];

/** Où se trouve un objet précieux est une information sensible : l'onglet de la localisation exige le droit de lire les archives
 * physiques. */
export function heritageTabs(canLocate: boolean): HeritageTabDef[] {
    return TABS.filter(tab => tab.key !== 'localisation' || canLocate);
}

export const DESCRIPTION_STATUSES: DescriptionStatus[] = ['MINIMALE', 'EN_REDACTION', 'A_RELIRE', 'VALIDEE'];

const count = (dashboard: HeritageDashboard, status: DescriptionStatus): number => dashboard.parStatutDescription[status] ?? 0;

export type AssetFigureKey = 'total' | 'toReview' | 'validated' | 'noOriginal';

/** Un chiffre en tête : `status` est l'état de description qu'un clic sélectionne (« Tous » le relâche),
 * et « sans original » n'ouvre rien. */
export interface AssetFigure {
    key: AssetFigureKey; label: string; value: number; note?: string; status?: DescriptionStatus | ''; open: boolean
}

export function assetFigures(dashboard: HeritageDashboard): AssetFigure[] {
    const toReview = count(dashboard, 'A_RELIRE');
    return [
        { key: 'total', label: 'Biens inventoriés', value: dashboard.total, status: '', open: true },
        { key: 'toReview', label: 'À relire', value: toReview, note: 'à traiter', status: 'A_RELIRE', open: true },
        { key: 'validated', label: 'Validés', value: count(dashboard, 'VALIDEE'), status: 'VALIDEE', open: true },
        { key: 'noOriginal', label: 'Sans original localisé', value: dashboard.sansOriginal, note: 'à localiser', open: false }
    ];
}

/** Les pastilles « état de la description » : le nombre de chaque état, « Tous » en tête. */
export function descriptionTabs(dashboard: HeritageDashboard | undefined): StatusTab[] {
    const counted = (status: DescriptionStatus | ''): number | null => {
        if (!dashboard) return null;
        return status === '' ? dashboard.total : count(dashboard, status);
    };
    return (['', ...DESCRIPTION_STATUSES] as const).map(value => ({
        value, text: value ? DESCRIPTION_LABELS[value] : 'Tous', count: counted(value)
    }));
}

/** Les points d'attention de la collection : seulement ceux qui ne sont pas à zéro. */
export interface AssetAlert { key: 'lost' | 'provenance' | 'legal' | 'value'; value: number }

export function assetAlerts(dashboard: HeritageDashboard): AssetAlert[] {
    const all: AssetAlert[] = [
        { key: 'lost', value: dashboard.introuvables }, { key: 'provenance', value: dashboard.provenanceAEtablir },
        { key: 'legal', value: dashboard.situationJuridiqueAClarifier }, { key: 'value', value: dashboard.valeurNonEvaluee }];
    return all.filter(alert => alert.value > 0);
}

/** Les réglages de la liste : la recherche, l'état de description (les pastilles) et les trois filtres de la fenêtre « Filtres ». */
export interface AssetFilters {
    q: string; categorie: string; statutDescription: string; statutPriseEnCharge: string; etatMateriel: string
}
export const NO_ASSET_FILTERS: AssetFilters = { q: '', categorie: '', statutDescription: '', statutPriseEnCharge: '', etatMateriel: '' };
export type AssetSetting = 'categorie' | 'statutPriseEnCharge' | 'etatMateriel';

/** Une pastille de réglage actif : le réglage qu'elle retire, son nom, puis sa valeur. */
export interface AssetChip { key: AssetSetting; prefix: string; text: string }

/** Les réglages actifs de la fenêtre « Filtres », un par pastille ; la recherche et l'état de description se voient ailleurs. */
export function assetFilterChips(filters: AssetFilters, categories: Array<{ code: string; libelle: string }>): AssetChip[] {
    const chips: AssetChip[] = [];
    const category = categories.find(c => c.code === filters.categorie)?.libelle ?? filters.categorie;
    if (filters.categorie) chips.push({ key: 'categorie', prefix: 'Catégorie :', text: category });
    if (filters.statutPriseEnCharge) {
        const text = label(PRISE_EN_CHARGE_LABELS, filters.statutPriseEnCharge);
        chips.push({ key: 'statutPriseEnCharge', prefix: 'Prise en charge :', text });
    }
    if (filters.etatMateriel) {
        chips.push({ key: 'etatMateriel', prefix: 'État matériel :', text: label(ETAT_LABELS, filters.etatMateriel) });
    }
    return chips;
}

export const hasAssetFilters = (filters: AssetFilters): boolean => Object.values(filters).some(Boolean);

/** L'icône d'une ligne : celle de la catégorie du bien. */
const ICONS: Record<string, string> = {
    MANUSCRIT: 'book', REGISTRE: 'book', CORRESPONDANCE: 'mail', CARTE_PLAN: 'grid', PHOTOGRAPHIE: 'eye', AFFICHE: 'document',
    JOURNAL_PRESSE: 'document', ENREGISTREMENT_SONORE: 'headset', FILM: 'scanner', DOCUMENT_NUMERIQUE: 'stack'
};
export const categoryIcon = (category: string): string => ICONS[category] ?? 'box';

/** Ce que dit la ligne d'un bien sur son original : numérique, relié, ou pas encore localisé. */
export type OriginalState = { kind: 'digital' } | { kind: 'linked'; count: number } | { kind: 'unplaced' };
export function originalState(asset: Pick<HeritageAssetSummary, 'natureOriginale' | 'originaux'>): OriginalState {
    if (asset.natureOriginale === 'NUMERIQUE_NATIF') return { kind: 'digital' };
    return asset.originaux > 0 ? { kind: 'linked', count: asset.originaux } : { kind: 'unplaced' };
}

/** Une prise en charge ne se dit sur la ligne que lorsqu'elle sort de l'ordinaire : une acquisition validée est le cas courant. */
export const chargeWorthSaying = (status: string): boolean => status !== 'ACQUISITION_VALIDEE';

/** L'état matériel ne se dit sur la ligne que lorsqu'il est connu : « non évalué » n'apprend rien. */
export const worthSaying = (etat: string): boolean => etat !== 'NON_EVALUE';

/** Un état matériel qui appelle l'attention : en orange s'il est fragile, en rouge s'il faut intervenir. */
export function etatTone(etat: string): 'warn' | 'bad' | '' {
    return etat === 'INTERVENTION_REQUISE' ? 'bad' : etat === 'FRAGILE' ? 'warn' : '';
}
