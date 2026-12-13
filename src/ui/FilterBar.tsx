import React, { useState } from 'react';
import { FilterChipButton } from './CatalogList';
import { Icon } from './icons';

/** Un réglage de la liste : sa liste déroulante, « Tous… » d'abord, puis chaque valeur. */
export interface BarFilter { key: string; name: string; all: string; options: Array<[string, string]>; value: string }

/** Une pastille de réglage actif : le réglage qu'elle retire, son nom, puis sa valeur. */
export interface BarChip { key: string; prefix?: string; text: string }

function Choice({ filter, onChange }: { filter: BarFilter; onChange: (value: string) => void }) {
    return <select aria-label={filter.name} value={filter.value} onChange={event => onChange(event.target.value)}>
        <option value="">{filter.all}</option>
        {filter.options.map(([code, text]) => <option value={code} key={code}>{text}</option>)}
    </select>;
}

/**
 * La barre d'une liste : la recherche, les réglages et la création. Un seul réglage reste visible dans la barre ; plusieurs se replient
 * sous « Filtres », où un nombre dit combien sont actifs et où chacun se retire d'un clic.
 */
export function FilterBar({ search, filters, chips, onSet, onClear, create }: {
    search: { name: string; placeholder: string; value: string; onChange: (value: string) => void };
    filters: BarFilter[]; chips: BarChip[]; onSet: (key: string, value: string) => void; onClear: () => void;
    create?: { text: string; onClick: () => void };
}) {
    const [open, setOpen] = useState(false);
    const folded = filters.length > 1;
    return <>
        <div className="catalog-bar">
            <div className="input-icon search-box catalog-search"><Icon name="search" />
                <input aria-label={search.name} maxLength={200} value={search.value} onChange={event => search.onChange(event.target.value)}
                    placeholder={search.placeholder} /></div>
            {folded
                ? <button type="button" className="btn secondary catalog-filter-button" aria-expanded={open}
                    onClick={() => setOpen(shown => !shown)}>Filtres{chips.length > 0 && <b>{chips.length}</b>}</button>
                : filters.map(filter => <Choice key={filter.key} filter={filter} onChange={value => onSet(filter.key, value)} />)}
            {create && <button type="button" className="btn primary" onClick={create.onClick}>
                <Icon name="plus" size={18} />{create.text}</button>}
        </div>
        {folded && open && <div className="catalog-filters">
            {filters.map(filter => <Choice key={filter.key} filter={filter} onChange={value => onSet(filter.key, value)} />)}
        </div>}
        {folded && chips.length > 0 && <div className="catalog-chips">
            {chips.map(chip => <FilterChipButton key={chip.key} chip={chip} onRemove={() => onSet(chip.key, '')} />)}
            <button type="button" className="btn small secondary" onClick={onClear}>Effacer les filtres</button>
        </div>}
    </>;
}
