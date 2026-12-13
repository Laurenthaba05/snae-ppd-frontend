import React, { useState } from 'react';
import { FilterChipButton } from './CatalogList';
import { Icon } from './icons';
import { ETAT_LABELS, PRISE_EN_CHARGE_LABELS } from '../core/heritageAssets';
import { assetFilterChips } from '../core/heritagePage';
import type { AssetFilters, AssetSetting } from '../core/heritagePage';
import type { HeritageReference } from '../core/types';

/** Une liste de réglage : « Toutes… » d'abord, puis chaque valeur. */
function Choice({ name, all, options, value, onChange }: {
    name: string; all: string; options: Array<[string, string]>; value: string; onChange: (value: string) => void
}) {
    return <select aria-label={name} value={value} onChange={event => onChange(event.target.value)}>
        <option value="">{all}</option>
        {options.map(([code, text]) => <option value={code} key={code}>{text}</option>)}
    </select>;
}

/** La barre de la liste des biens : la recherche, les trois filtres repliés (un nombre dit combien sont actifs) et la création. */
export function AssetBar({ filters, categories, onQuery, onSet, onClear, onCreate }: {
    filters: AssetFilters; categories: HeritageReference[]; onQuery: (q: string) => void;
    onSet: (key: AssetSetting, value: string) => void; onClear: () => void; onCreate?: () => void;
}) {
    const [open, setOpen] = useState(false);
    const chips = assetFilterChips(filters, categories);
    return <>
        <div className="catalog-bar">
            <div className="input-icon search-box catalog-search"><Icon name="search" />
                <input aria-label="Rechercher un bien" maxLength={200} value={filters.q} onChange={event => onQuery(event.target.value)}
                    placeholder="Intitulé, identifiant, numéro d’inventaire" /></div>
            <button type="button" className="btn secondary catalog-filter-button" aria-expanded={open}
                onClick={() => setOpen(shown => !shown)}>Filtres{chips.length > 0 && <b>{chips.length}</b>}</button>
            {onCreate && <button type="button" className="btn primary" onClick={onCreate}>
                <Icon name="plus" size={18} />Nouveau bien</button>}
        </div>
        {open && <div className="catalog-filters">
            <Choice name="Catégorie" all="Toutes les catégories" options={categories.map(c => [c.code, c.libelle])}
                value={filters.categorie} onChange={value => onSet('categorie', value)} />
            <Choice name="Prise en charge" all="Toutes les prises en charge" options={Object.entries(PRISE_EN_CHARGE_LABELS)}
                value={filters.statutPriseEnCharge} onChange={value => onSet('statutPriseEnCharge', value)} />
            <Choice name="État matériel" all="Tous les états" options={Object.entries(ETAT_LABELS)}
                value={filters.etatMateriel} onChange={value => onSet('etatMateriel', value)} />
        </div>}
        {chips.length > 0 && <div className="catalog-chips">
            {chips.map(chip => <FilterChipButton key={chip.key} chip={chip} onRemove={() => onSet(chip.key, '')} />)}
            <button type="button" className="btn small secondary" onClick={onClear}>Effacer les filtres</button>
        </div>}
    </>;
}
