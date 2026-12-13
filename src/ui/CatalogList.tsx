import React from 'react';
import { initials } from './FicheHead';
import { Icon } from './icons';
import { EntityName } from './names';
import { Badge } from './components';
import { useLocale } from './i18n';
import { label } from '../core/format';
import { isDepartment, isInstitution, isUser, userName, userWarnings, type StatusTab } from '../core/catalogList';
import type { RecordEntity } from '../core/types';
import './CatalogList.css';

/** Les onglets de statut : un clic filtre, « Tous » relâche le filtre. Le nombre est celui du serveur. */
export function StatusTabs({ tabs, value, onChange, label = 'Statut des comptes' }: {
    tabs: StatusTab[]; value: string; onChange: (status: string) => void; label?: string
}) {
    return <div className="status-tabs" role="group" aria-label={label}>
        {tabs.map(tab => <button key={tab.value} type="button" className="status-tab" aria-pressed={tab.value === value}
            onClick={() => onChange(tab.value)}>
            {tab.text}{tab.count !== null && <b>{tab.count}</b>}
        </button>)}
    </div>;
}

/** Une pastille de filtre actif ; un clic le retire. Le nom du bouton est traduit morceau par morceau, comme le texte affiché. */
export function FilterChipButton({ chip, onRemove }: { chip: { prefix?: string; text: string }; onRemove: () => void }) {
    const { tr } = useLocale();
    const name = [tr('Retirer le filtre :'), chip.prefix && tr(chip.prefix), tr(chip.text)].filter(Boolean).join(' ');
    return <button type="button" className="catalog-chip" aria-label={name} onClick={onRemove}>
        {chip.prefix && <>{chip.prefix} </>}{chip.text}<Icon name="close" size={14} />
    </button>;
}

/** Ce qu'une ligne dit d'une ressource : son repère, son titre, ses étiquettes, ce qui manque, sa ligne grise et son côté droit. */
export interface RowView {
    mark: React.ReactNode; round: boolean; title: string; tags?: string[]; warnings: string[];
    subline: React.ReactNode; side: React.ReactNode;
    /** Un repère qui prend la couleur de ce qui ne va pas, pour qu'on le voie avant de lire. */
    tone?: 'bad' | 'warn';
    /** Des alertes colorées par gravité, quand « ce qui manque » ne suffit pas à les dire. */
    alerts?: Array<{ text: string; tone: 'bad' | 'warn' | 'quiet' }>;
    /** Un bloc sous la ligne grise, pour ce qui se lit par paires (où elle est rangée, où elle est). */
    detail?: React.ReactNode
}

function describe(item: RecordEntity, icon: string): RowView {
    const status = <Badge value={item.status} />;
    if (isUser(item)) {
        const name = userName(item);
        return { mark: name ? initials(name) : '?', round: true, title: name || 'Compte sans nom', warnings: userWarnings(item),
            subline: item.email ?? 'Adresse non renseignée',
            // une institution nommée seulement si le compte en a une : la portée « National » se lit déjà dans sa pastille
            side: <>
                {item.institutionId && <span className="catalog-where"><EntityName kind="institutions" id={item.institutionId} /></span>}
                <Badge value={item.scope} />{status}</> };
    }
    const mark = <Icon name={icon} size={19} />;
    if (isInstitution(item)) {
        return { mark, round: false, title: item.nom, warnings: [], subline: [item.sigle, item.code].filter(Boolean).join(' · '),
            side: <><span className="tag">{label('institutionType', item.typeInstitution)}</span>{status}</> };
    }
    if (isDepartment(item)) {
        // le code, puis le type d'unité en morceau séparé : le type se traduit, le code non
        return { mark, round: false, title: item.nom, warnings: [],
            subline: <>{item.code}{item.typeUnite && <> · {label('unitType', item.typeUnite)}</>}</>,
            side: <><span className="catalog-where">
                <EntityName kind="institutions" id={item.institutionId} fallback="—" /></span>{status}</> };
    }
    return { mark, round: false, title: item.nom, warnings: [], subline: item.code, side: <><Badge value={item.scope} />{status}</> };
}

/**
 * Une ligne de liste ; toute la ligne agit, le titre en est le bouton. `expanded` (présent seulement pour une ligne qui se déplie) dit
 * si le contenu `children` est ouvert sous la ligne.
 */
export function ListRow({ view, onOpen, expanded, children }: {
    view: RowView; onOpen: () => void; expanded?: boolean; children?: React.ReactNode;
}) {
    return <li className={'catalog-item' + (expanded ? ' is-open' : '')}>
        <div className="catalog-row">
            <span className={'catalog-avatar' + (view.round ? '' : ' square') + (view.tone ? ' ' + view.tone : '')}
                aria-hidden="true">{view.mark}</span>
            <div className="catalog-text">
                <div className="catalog-title">
                    <button type="button" className="catalog-open" aria-expanded={expanded} onClick={onOpen}>{view.title}</button>
                    {view.tags?.map(tag => <em className="catalog-tag" key={tag}>{tag}</em>)}
                    {view.warnings.map(warning => <em className="catalog-warn" key={warning}>{warning}</em>)}
                    {view.alerts?.map(alert => <em className={'catalog-warn ' + alert.tone} key={alert.text}>{alert.text}</em>)}
                </div>
                {view.subline && <small>{view.subline}</small>}
                {view.detail}
            </div>
            <div className="catalog-side">{view.side}</div>
            <span className="catalog-chevron"><Icon name="chevron" size={17} /></span>
        </div>
        {children}
    </li>;
}

/** Une ligne d'une liste d'administration : toute la ligne ouvre la fiche de la ressource. */
export function CatalogRow({ item, icon, onOpen }: { item: RecordEntity; icon: string; onOpen: () => void }) {
    return <ListRow view={describe(item, icon)} onOpen={onOpen} />;
}
