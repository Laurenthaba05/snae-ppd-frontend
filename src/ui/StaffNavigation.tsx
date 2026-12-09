import { staffHref } from '../core/staffRoutes';
import React, { useRef, useState } from 'react';
import { navigationSections, navIcons, shortMenuOf, type NavigationItem } from '../design/navigation';
import { Icon } from './icons';
import { useLocale } from './i18n';

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
type Props = { items: readonly NavigationItem[]; section: string; demo: boolean; onGo: (path: string) => void };
type Follow = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => void;

/** La clé de route réinitialise le filtre et ouvre la rubrique de la page sélectionnée. */
export function StaffNavigation(props: Props) {
    return <Navigation key={props.section} {...props} />;
}

/** Un écran du menu court : lien direct, sans rubrique à déplier. */
function ShortItem({ item, section, follow }: { item: NavigationItem; section: string; follow: Follow }) {
    const { tr } = useLocale();
    const current = section === item.path;
    return <a href={staffHref(item.path)} className={'nx-item ' + (current ? 'active' : '')} aria-current={current ? 'page' : undefined}
        onClick={event => follow(event, item.path)}>
        <Icon name={navIcons[item.path] ?? 'document'} size={19} /><span>{tr(item.label)}</span>
    </a>;
}

function Navigation({ items, section, demo, onGo }: Props) {
    const { tr } = useLocale();
    const short = shortMenuOf(items);
    const shortPaths = new Set([...short.daily, ...short.sections.flatMap(part => part.items)].map(item => item.path));
    // chaque écran n'apparaît qu'une fois : ce qui est dans le menu court n'est pas répété sous « Tous les écrans »
    const groups = navigationSections(items.filter(item => !shortPaths.has(item.path)));
    const compact = shortPaths.size > 0;
    const activeGroup = groups.find(group => group.items.some(item => item.path === section))?.id;
    const [everything, setEverything] = useState(() => !compact || activeGroup !== undefined);
    const [opened, setOpened] = useState<string | null>(() => activeGroup ?? groups[0]?.id ?? null);
    const [query, setQuery] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    const found = groups.map(group => ({...group, items: group.items.filter(item =>
        terms.every(term => normalize(tr(group.label) + ' ' + tr(item.label) + ' ' + item.path).includes(term))
    )})).filter(group => group.items.length > 0);
    const openGroup = opened !== null && !groups.some(group => group.id === opened) ? groups[0]?.id : opened;
    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    const follow: Follow = (event, path) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onGo(path);
    };
    const everyScreen = <>
        <div className="nx-nav-filter">
            <Icon name="search" size={18} />
            <input ref={input} type="search" maxLength={100} aria-label={tr('Filtrer le menu')} value={query}
                placeholder={tr('Rechercher un écran…')} onChange={event => setQuery(event.target.value)} />
            {query && <button type="button" aria-label={tr('Effacer le filtre du menu')}
                onClick={() => { setQuery(''); input.current?.focus(); }}><Icon name="close" size={16} /></button>}
        </div>
        {searching && <p className="nx-nav-status" role="status">
            {tr('Écrans trouvés :')} {found.reduce((sum, group) => sum + group.items.length, 0)}
        </p>}
        {!found.length && <p className="nx-nav-empty">{tr('Aucun écran accessible ne correspond à ce filtre.')}</p>}
        {found.map(group => {
            const expanded = searching || group.id === openGroup;
            const current = group.id === activeGroup;
            if (group.id === 'access' && group.items.length === 1 && group.items[0]?.path === 'espace-lecteurs')
                return <a key={group.id} href={staffHref('espace-lecteurs')} className="nx-section-head nx-reader-link"
                    onClick={event => follow(event, 'espace-lecteurs')}>
                    <Icon name="eye" size={18} /><span>{tr('Consultation & diffusion')}</span><Icon name="arrow" size={16} />
                </a>;
            return <section className="nx-section" key={group.id}>
                <button type="button" className={'nx-section-head ' + (current ? 'current' : '')} aria-expanded={expanded}
                    aria-controls={'nav-' + group.id} disabled={searching} onClick={() => setOpened(expanded ? null : group.id)}>
                    <Icon name={group.icon} size={18} /><span>{tr(group.label)}</span>
                    <small className="nx-nav-count" aria-hidden="true">{group.items.length}</small>
                    <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={15} />
                </button>
                <div id={'nav-' + group.id} hidden={!expanded} className="nx-items">{group.items.map(item =>
                    <a href={staffHref(item.path)} key={item.path} className={'nx-item ' + (section === item.path ? 'active' : '')}
                        aria-current={section === item.path ? 'page' : undefined} onClick={event => follow(event, item.path)}>
                        <Icon name={navIcons[item.path] ?? 'document'} size={17} /><span>{tr(item.label)}</span>
                        {item.path === 'statistiques' && <em className="nx-beta">{tr('Bêta')}</em>}
                        {!demo && item.demo && <span className="tag">{tr('Maquette')}</span>}
                    </a>
                )}</div>
            </section>;
        })}
    </>;
    return <nav aria-label={tr('Navigation principale')}>
        <a href="/app" className={'nx-dashboard ' + (!section ? 'active' : '')} aria-current={!section ? 'page' : undefined}
            onClick={event => follow(event, '')}>
            <Icon name="home" size={20} /><span>{tr('Mon travail')}</span>
        </a>
        {compact && <div className="nx-short">
            {short.daily.map(item => <ShortItem key={item.path} item={item} section={section} follow={follow} />)}
            {short.sections.map(part => <section key={part.id} className="nx-short-part" aria-label={tr(part.label)}>
                <p className="nx-short-title" aria-hidden="true">{tr(part.label)}</p>
                {part.items.map(item => <ShortItem key={item.path} item={item} section={section} follow={follow} />)}
            </section>)}
        </div>}
        {compact && total > 0 && <section className="nx-all">
            <button type="button" className="nx-section-head" aria-expanded={everything} aria-controls="nav-everything"
                onClick={() => setEverything(open => !open)}>
                <Icon name="grid" size={18} /><span>{tr('Tous les écrans')}</span>
                <small className="nx-nav-count" aria-hidden="true">{total}</small>
                <Icon name={everything ? 'chevronUp' : 'chevronDown'} size={15} />
            </button>
            <div id="nav-everything" hidden={!everything}>{everyScreen}</div>
        </section>}
        {!compact && everyScreen}
    </nav>;
}
