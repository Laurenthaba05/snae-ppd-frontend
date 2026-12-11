import React from 'react';
import { initials } from './FicheHead';
import { Icon } from './icons';
import { EntityName } from './names';
import { Badge } from './components';
import { label } from '../core/format';
import { isDepartment, isInstitution, isUser, userName, userWarnings, type StatusTab } from '../core/catalogList';
import type { RecordEntity } from '../core/types';
import './CatalogList.css';

/** Les onglets de statut des comptes : un clic filtre, « Tous » relâche le filtre. Le nombre est celui du serveur. */
export function StatusTabs({ tabs, value, onChange }: { tabs: StatusTab[]; value: string; onChange: (status: string) => void }) {
    return <div className="status-tabs" role="group" aria-label="Statut des comptes">
        {tabs.map(tab => <button key={tab.value} type="button" className="status-tab" aria-pressed={tab.value === value}
            onClick={() => onChange(tab.value)}>
            {tab.text}{tab.count !== null && <b>{tab.count}</b>}
        </button>)}
    </div>;
}

/** Ce qu'une ligne dit d'une ressource : son repère, son titre, ce qui manque, sa ligne grise et son côté droit. */
interface RowView {
    mark: React.ReactNode; round: boolean; title: string; warnings: string[]; subline: React.ReactNode; side: React.ReactNode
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

/** Une ligne de liste ; toute la ligne ouvre la fiche, le nom en est le bouton. */
export function CatalogRow({ item, icon, onOpen }: { item: RecordEntity; icon: string; onOpen: () => void }) {
    const view = describe(item, icon);
    return <li className="catalog-row">
        <span className={'catalog-avatar' + (view.round ? '' : ' square')} aria-hidden="true">{view.mark}</span>
        <div className="catalog-text">
            <div className="catalog-title">
                <button type="button" className="catalog-open" onClick={onOpen}>{view.title}</button>
                {view.warnings.map(warning => <em className="catalog-warn" key={warning}>{warning}</em>)}
            </div>
            {view.subline && <small>{view.subline}</small>}
        </div>
        <div className="catalog-side">{view.side}</div>
        <span className="catalog-chevron"><Icon name="chevron" size={17} /></span>
    </li>;
}
