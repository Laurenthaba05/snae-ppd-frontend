import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, Empty, ErrorNotice, Pagination, formatDate, useResource } from './components';
import { initials } from './FicheHead';
import { AddMemberDialog } from './GroupDialogs';
import { navigate } from './navigation';
import { RemoveFromGroupDialog } from './UserGroupsPanel';
import { memberName } from '../core/userGroups';
import type { GroupMember, UserGroup } from '../core/userGroups';
import './GroupFiche.css';

/** Un membre : ses initiales, son nom (qui ouvre la fiche du compte), son adresse et la date où il est entré. */
function MemberRow({ member, self, onRemove }: { member: GroupMember; self: boolean; onRemove?: () => void }) {
    const name = memberName(member);
    const named = [member.prenom, member.nom].some(Boolean);
    return <li className="group-member">
        <span className="catalog-avatar" aria-hidden="true">{named ? initials(name) : '?'}</span>
        <div className="group-member-text">
            <div className="catalog-title">
                <button type="button" className="group-member-name" onClick={() => navigate('/app/users/' + member.userId)}>{name}</button>
                {self && <em className="catalog-tag">Vous</em>}
            </div>
            <small>{named && member.email && <>{member.email} · </>}Ajouté le {formatDate(member.addedAt)}</small>
        </div>
        {onRemove && <button type="button" className="btn small secondary" onClick={onRemove}>Retirer</button>}
    </li>;
}

/** Les membres d'un groupe, vingt par page ; l'ajout et le retrait ne s'offrent qu'à qui gère ce groupe, tant qu'il est actif. */
function Members({ group, manage, onChanged }: { group: UserGroup; manage: boolean; onChanged: () => void }) {
    const { api, me, epoch } = useSession();
    const [page, setPage] = useState(0);
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<GroupMember | null>(null);
    const members = useResource(signal => api!.groupMembers(group.id, page, signal), 'group-members:' + group.id + page + epoch);
    useEffect(() => { setPage(0); }, [group.id]);
    const changed = () => { members.refresh(); onChanged(); };
    const editable = manage && group.status === 'ACTIF';
    const items = members.data?.items ?? [];
    return <div className="group-members">
        <div className="group-members-head">
            <h4>Membres <span className="account-count">{group.memberCount}</span></h4>
            {editable && <button type="button" className="btn small primary" onClick={() => setAdding(true)}>Ajouter un membre</button>}
        </div>
        {members.loading && !members.data ? <Busy />
            : members.error && !members.data
                ? <div className="panel-padding"><ErrorNotice error={members.error} onRetry={members.refresh} /></div>
                : !items.length ? <Empty title="Aucun membre visible" description="Ce groupe n’a aucun membre dans votre périmètre." />
                    : <>
                        <ul className="group-member-list">{items.map(member => <MemberRow key={member.userId} member={member}
                            self={member.userId === me?.user.id} onRemove={editable ? () => setRemoving(member) : undefined} />)}</ul>
                        {(page > 0 || members.data?.hasMore) && <Pagination page={page} hasMore={members.data?.hasMore ?? false}
                            onChange={setPage} count={items.length} />}
                    </>}
        {adding && <AddMemberDialog group={group} onClose={() => setAdding(false)} onSuccess={() => { setAdding(false); changed(); }} />}
        {removing && <RemoveFromGroupDialog userId={removing.userId} group={group} onClose={() => setRemoving(null)}
            onSuccess={() => { setRemoving(null); changed(); }} />}
    </div>;
}

/** La fiche d'un groupe, ouverte sous sa ligne : sa description, ses gestes (Modifier, Archiver) et ses membres. */
export function GroupFiche({ group, manage, onEdit, onArchive, onChanged }: {
    group: UserGroup; manage: boolean; onEdit: () => void; onArchive: () => void; onChanged: () => void;
}) {
    const editable = manage && group.status === 'ACTIF';
    return <section className="group-fiche" aria-label="Fiche du groupe">
        {(group.description || editable) && <div className="group-fiche-top">
            {group.description ? <p>{group.description}</p> : <span />}
            {editable && <div className="group-fiche-actions">
                <button type="button" className="btn small secondary" onClick={onEdit}>Modifier</button>
                <button type="button" className="btn small secondary" onClick={onArchive}>Archiver</button>
            </div>}
        </div>}
        <Members group={group} manage={manage} onChanged={onChanged} />
    </section>;
}
