import React from 'react';
import { FilterBar } from './FilterBar';
import type { BarFilter } from './FilterBar';
import { ETAT_LABELS, PRISE_EN_CHARGE_LABELS } from '../core/heritageAssets';
import { assetFilterChips } from '../core/heritagePage';
import type { AssetFilters, AssetSetting } from '../core/heritagePage';
import type { HeritageReference } from '../core/types';

const SEARCH = { name: 'Rechercher un bien', placeholder: 'Intitulé, identifiant, numéro d’inventaire' };

/** Les trois réglages de la liste des biens : la catégorie, la prise en charge et l'état matériel. */
function settings(filters: AssetFilters, categories: HeritageReference[]): BarFilter[] {
    return [
        { key: 'categorie', name: 'Catégorie', all: 'Toutes les catégories', value: filters.categorie,
            options: categories.map(c => [c.code, c.libelle]) },
        { key: 'statutPriseEnCharge', name: 'Prise en charge', all: 'Toutes les prises en charge', value: filters.statutPriseEnCharge,
            options: Object.entries(PRISE_EN_CHARGE_LABELS) },
        { key: 'etatMateriel', name: 'État matériel', all: 'Tous les états', value: filters.etatMateriel,
            options: Object.entries(ETAT_LABELS) }
    ];
}

/** La barre de la liste des biens : la recherche, les trois filtres repliés et la création. */
export function AssetBar({ filters, categories, onQuery, onSet, onClear, onCreate }: {
    filters: AssetFilters; categories: HeritageReference[]; onQuery: (q: string) => void;
    onSet: (key: AssetSetting, value: string) => void; onClear: () => void; onCreate?: () => void;
}) {
    return <FilterBar search={{ ...SEARCH, value: filters.q, onChange: onQuery }} filters={settings(filters, categories)}
        chips={assetFilterChips(filters, categories)} onSet={(key, value) => onSet(key as AssetSetting, value)} onClear={onClear}
        create={onCreate && { text: 'Nouveau bien', onClick: onCreate }} />;
}
