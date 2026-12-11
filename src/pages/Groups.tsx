import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { PageHead, Badge, Busy, Empty, ErrorNotice, Pagination, useResource } from '../ui/components';
import { Icon } from '../ui/icons';
import { EntityName } from '../ui/names';
import { ListRow, type RowView } from '../ui/CatalogList';
import { ArchiveDialog, GroupDialog } from '../ui/GroupDialogs';
import { GroupFiche } from '../ui/GroupFiche';
import { can, platform } from '../core/policy';
import { groupScope, groupTotal } from '../core/userGroups';
import type { UserGroup } from '../core/userGroups';

type Dialog = '' | 'create' | 'edit' | 'archive';

/** Ce qu'une ligne dit d'un groupe : son nom, son code (et ce que fait le groupe par défaut), sa portée, ses membres et son statut. */
function describe(group: UserGroup): RowView {
    return {
        mark: <Icon name="users" size={19} />, round: false, title: group.nom, warnings: [],
        tags: group.defaultGroup ? ['Groupe par défaut'] : [],
        subline: <>{group.code}{group.defaultGroup && <> · <span>reçoit tout compte créé sans autre choix</span></>}</>,
        side: <>
            <span className="catalog-where">
                {group.institutionId ? <EntityName kind="institutions" id={group.institutionId} /> : groupScope(group)}</span>
            <span className="tag">
                {group.memberCount > 0 ? <>{group.memberCount} {group.memberCount > 1 ? 'membres' : 'membre'}</> : 'Aucun membre'}</span>
            <Badge value={group.status} />
        </>
    };
}

/** La ligne sous le titre : le nombre de groupes quand on le connaît, puis ce qu'est un groupe. */
function Subtitle({ total }: { total: number | null }) {
    return <>
        {total !== null && total > 0 && <>{total} {total > 1 ? 'groupes' : 'groupe'} · </>}
        Un groupe range des comptes ; il n’accorde aucun droit.
    </>;
}

export function GroupsPage() {
    const { api, me, epoch } = useSession();
    const [filter, setFilter] = useState('');
    const [applied, setApplied] = useState('');
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState('');
    const [dialog, setDialog] = useState<Dialog>('');
    useEffect(() => {
        const timer = window.setTimeout(() => { setApplied(filter.trim()); setPage(0); }, 300);
        return () => window.clearTimeout(timer);
    }, [filter]);
    const groups = useResource(signal => api!.groups({ page, size: 25, q: applied }, signal),
        JSON.stringify(['groups', page, applied, epoch]));
    const central = platform(me);
    const mayCreate = central || me!.grants.some(grant => grant.permission === 'IAM_USER_MANAGE');
    const mayManage = (group: UserGroup) => group.institutionId
        ? can(me, 'IAM_USER_MANAGE', { institutionId: group.institutionId }) : central;
    const items = groups.data?.items ?? [];
    const current = items.find(group => group.id === selected) ?? null;
    const total = groups.data && !applied ? groupTotal(groups.data) : null;
    const closeDialog = () => setDialog('');
    return <>
        <PageHead title="Groupes d’utilisateurs" description={<Subtitle total={total} />}>
            {mayCreate && <button type="button" className="btn primary" onClick={() => setDialog('create')}>
                <Icon name="plus" size={18} />Créer un groupe</button>}
        </PageHead>
        <section className="panel">
            <div className="catalog-bar">
                <div className="input-icon search-box catalog-search"><Icon name="search" />
                    <input aria-label="Rechercher un groupe" maxLength={100} placeholder="Nom ou code du groupe" value={filter}
                        onChange={event => setFilter(event.target.value)} /></div>
                {filter && <button type="button" className="btn small secondary"
                    onClick={() => { setFilter(''); setApplied(''); setPage(0); }}>Effacer la recherche</button>}
            </div>
            {groups.loading && !groups.data ? <Busy /> : groups.error && !groups.data
                ? <div className="panel-padding"><ErrorNotice error={groups.error} onRetry={groups.refresh} /></div>
                : !items.length
                    ? <Empty title="Aucun groupe"
                        description={applied ? 'Aucun groupe ne correspond à la recherche.' : 'Aucun groupe dans votre périmètre.'} />
                    : <>
                        <ul className="catalog-list">{items.map(group => <ListRow key={group.id} view={describe(group)}
                            expanded={group.id === selected} onOpen={() => setSelected(id => id === group.id ? '' : group.id)}>
                            {group.id === selected && current && <GroupFiche group={current} manage={mayManage(current)}
                                onEdit={() => setDialog('edit')} onArchive={() => setDialog('archive')} onChanged={groups.refresh} />}
                        </ListRow>)}</ul>
                        <div className="catalog-foot">
                            <Pagination page={page} hasMore={groups.data!.hasMore} onChange={setPage} count={items.length} />
                        </div>
                    </>}
        </section>
        {dialog === 'create' && <GroupDialog onClose={closeDialog} onSuccess={() => { closeDialog(); groups.refresh(); }} />}
        {dialog === 'edit' && current && <GroupDialog group={current} onClose={closeDialog}
            onSuccess={() => { closeDialog(); groups.refresh(); }} />}
        {dialog === 'archive' && current && <ArchiveDialog group={current} onClose={closeDialog}
            onSuccess={() => { closeDialog(); setSelected(''); groups.refresh(); }} />}
    </>;
}
