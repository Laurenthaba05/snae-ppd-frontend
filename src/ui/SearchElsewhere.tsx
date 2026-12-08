import React, { useMemo } from 'react';
import { ArchivesApi, type AuthorityView, type DescriptionView } from '../api/archives';
import { useSession } from '../auth/session';
import { can } from '../core/policy';
import { useResource } from './components';
import { navigate } from './navigation';

const SHOWN = 5;

interface Found { id: string; reference: string; title: string; path: string }
interface Group { label: string; total: number; items: Found[]; allPath: string | null }

/** Un vrai lien, suivi sans recharger l'application. */
function open(event: React.MouseEvent, path: string) {
    event.preventDefault();
    navigate(path);
}

/**
 * Ce que les mots cherchés trouvent hors des documents, dossiers et archives physiques : inventaires, producteurs et
 * patrimoine. Chaque collection répond avec sa propre recherche et ses propres droits.
 */
export function SearchElsewhere({ query, institutionId }: { query: string; institutionId: string | null }) {
    const { records, heritage, me, epoch } = useSession();
    const archives = useMemo(() => records ? new ArchivesApi(records.transport) : null, [records]);
    const readsArchives = !!institutionId && can(me, 'ARCHIVAL_DESCRIPTION_READ', { institutionId });
    const readsHeritage = can(me, 'HERITAGE_READ', {});
    const found = useResource(async signal => {
        // une collection qui ne répond pas n'empêche pas les autres
        const quiet = (search: Promise<Group>): Promise<Group | null> => search.catch(() => null);
        const fonds = '/app/fonds?q=' + encodeURIComponent(query);
        const producers = fonds + '&notices=authorities';
        const groups = await Promise.all([
            readsArchives && archives ? quiet(archives
                .browse<DescriptionView>('descriptions', institutionId!, { q: query, size: SHOWN }, signal)
                .then(page => ({
                    label: 'Inventaires', total: page.total, allPath: fonds,
                    items: page.items.map(({ row }) => ({ id: row.id, reference: row.input.code, title: row.input.title, path: fonds }))
                }))) : null,
            readsArchives && archives ? quiet(archives
                .browse<AuthorityView>('authorities', institutionId!, { q: query, size: SHOWN }, signal)
                .then(page => ({
                    label: 'Producteurs', total: page.total, allPath: producers,
                    items: page.items.map(({ row }) => ({ id: row.id, reference: row.input.code, title: row.input.name, path: producers }))
                }))) : null,
            readsHeritage && heritage ? quiet(heritage.assets({ q: query, size: SHOWN }, signal).then(page => ({
                label: 'Patrimoine', total: page.total, allPath: null,
                items: page.items.map(asset => ({
                    id: asset.id, reference: asset.identifiant, title: asset.intitule,
                    path: '/app/patrimoine?bien=' + encodeURIComponent(asset.id)
                }))
            }))) : null
        ]);
        return groups.filter((group): group is Group => !!group && group.total > 0);
    }, JSON.stringify(['search-elsewhere', query, institutionId, readsArchives, readsHeritage, epoch]));

    if (!found.data?.length) return null;
    return <section className="panel" aria-label="Aussi trouvé ailleurs">
        <div className="panel-padding">
            <h3>Aussi trouvé ailleurs</h3>
            <p className="muted">Ces résultats ne tiennent pas compte des filtres de la recherche.</p>
            {found.data.map(group => <div key={group.label}>
                <h4><span>{group.label}</span> <span className="muted">({group.total})</span></h4>
                <ul>{group.items.map(item => <li key={item.id}>
                    <a href={item.path} onClick={event => open(event, item.path)}>
                        <code>{item.reference}</code> <span translate="no">{item.title}</span>
                    </a>
                </li>)}</ul>
                {group.allPath && group.total > group.items.length && <button type="button" className="btn small secondary"
                    onClick={() => navigate(group.allPath!)}>Voir tous les résultats</button>}
            </div>)}
        </div>
    </section>;
}
