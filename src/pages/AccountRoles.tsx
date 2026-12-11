import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { formatDay } from '../core/format';
import { can } from '../core/policy';
import type { Assignment, Delegation, User } from '../core/types';
import { Badge, Busy, ErrorNotice, useResource } from '../ui/components';
import { Fold } from '../ui/Fold';
import { DelegationDialog, mayDelegate } from '../ui/IdentityScopeActions';
import { EntityName } from '../ui/names';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import { RevokeDialog } from './Actions';
import '../ui/AccountList.css';

type Entry = Assignment | Delegation;
type Revocation = { path: string; version: number };

/** En cours : enregistré actif et pas encore arrivé à son terme. */
const running = (item: Entry) => item.status === 'ACTIF' && (!item.endsAt || Date.parse(item.endsAt) > Date.now());

/** Une ligne enregistrée active mais arrivée à son terme se lit « Expiré ». */
const endedStatus = (item: Entry) => item.status === 'ACTIF' ? 'EXPIRE' : item.status;

function Where({ item }: { item: Entry }) {
    if (!item.institutionId) return <>National</>;
    return <>
        <EntityName kind="institutions" id={item.institutionId} />
        {item.departmentId && <> / <EntityName kind="departments" id={item.departmentId} /></>}
    </>;
}

function Period({ item }: { item: Entry }) {
    if (item.endsAt) return <>du {formatDay(item.startsAt)} au {formatDay(item.endsAt)}</>;
    if (Date.parse(item.startsAt) > Date.now()) return <>à partir du {formatDay(item.startsAt)}</>;
    return <>depuis le {formatDay(item.startsAt)}</>;
}

function Entry({ title, item, detail, children }: {
    title: React.ReactNode;
    item: Entry;
    detail: 'assignment' | 'delegation';
    children?: React.ReactNode;
}) {
    return <li className="account-row">
        <div className="account-row-text">
            <strong>{title}</strong>
            <small><Where item={item} /> · <Period item={item} /></small>
        </div>
        {!running(item) && <Badge value={endedStatus(item)} />}
        <div className="account-row-actions">
            {children}
            <ResourceDetailsButton resource={detail} id={item.id} label="Détails" />
        </div>
    </li>;
}

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
    return <div className="panel-padding"><ErrorNotice error={error} onRetry={retry} /></div>;
}

const roleName = (id: string | null) => id
    ? <EntityName kind="roles" id={id} fallback="Référence indisponible" />
    : 'Référence indisponible';

/**
 * Ce qu'un compte peut faire : ses rôles en cours en premier ; ce qui est retiré ou terminé, et les délégations, restent repliés.
 * `actions` : les gestes d'attribution proposés par la fiche qui affiche la liste.
 */
export function AccountRoles({ user, title = 'Rôles', actions }: { user: User; title?: string; actions?: React.ReactNode }) {
    const { api, me, epoch } = useSession();
    const [delegating, setDelegating] = useState<Assignment | null>(null);
    const [revoking, setRevoking] = useState<Revocation | null>(null);
    const roles = useResource(signal => api!.allAssignments(user.id, signal), 'account-roles:' + user.id + epoch);
    const delegations = useResource(signal => api!.allDelegations(user.id, signal), 'account-delegations:' + user.id + epoch);
    const target = { institutionId: user.institutionId, departmentId: user.departmentId };
    const mayRevoke = can(me, 'IAM_ASSIGNMENT_MANAGE', target) && user.id !== me!.user.id;
    const current = (roles.data ?? []).filter(running);
    const ended = (roles.data ?? []).filter(item => !running(item));
    const given = delegations.data ?? [];
    const givenNow = given.filter(running).length;
    const reload = () => { roles.refresh(); delegations.refresh(); };
    const revoke = (path: string, version: number) => <button type="button" className="btn small danger-outline"
        onClick={() => setRevoking({ path, version })}>Révoquer</button>;
    return <section className="panel account-roles">
        <div className="section-heading">
            <h2>{title} {roles.data && <span className="account-count">{current.length} en cours</span>}</h2>
            <div className="account-heading-actions">{actions}</div>
        </div>
        {roles.loading ? <Busy /> : roles.error ? <LoadError error={roles.error} retry={roles.refresh} />
            : <>
                {!current.length && <p className="account-none">Aucun rôle en cours pour ce compte.</p>}
                <ul className="account-list">
                    {current.map(item => <Entry key={item.id} title={roleName(item.roleId)} item={item} detail="assignment">
                        {mayDelegate(me, item) && <button type="button" className="btn small secondary"
                            onClick={() => setDelegating(item)}>Déléguer ce rôle</button>}
                        {mayRevoke && revoke(`/role-assignments/${item.id}/revoke`, item.version)}
                    </Entry>)}
                </ul>
                {ended.length > 0 && <Fold title="Rôles retirés ou terminés" hint={ended.length}>
                    <ul className="account-list">
                        {ended.map(item => <Entry key={item.id} title={roleName(item.roleId)} item={item} detail="assignment" />)}
                    </ul>
                </Fold>}
            </>}
        <Fold title="Délégations" hint={delegations.loading ? '…' : delegations.error ? <>Liste indisponible</>
            : givenNow ? <>{givenNow} en cours</> : 'aucune en cours'}>
            {delegations.error ? <LoadError error={delegations.error} retry={delegations.refresh} />
                : !given.length ? <p className="account-none">Aucune délégation enregistrée.</p>
                    : <ul className="account-list">
                        {given.map(item => <Entry key={item.id} item={item} detail="delegation" title={<>
                            {roleName(item.roleId)}
                            {item.delegantId === user.id
                                ? <> · confié à <EntityName kind="users" id={item.delegataireId} /></>
                                : <> · reçu de <EntityName kind="users" id={item.delegantId} /></>}
                        </>}>
                            {running(item) && (mayRevoke || item.delegantId === me!.user.id)
                                && revoke(`/delegations/${item.id}/revoke`, item.version)}
                        </Entry>)}
                    </ul>}
        </Fold>
        <p className="panel-footnote">Le serveur revérifie les droits à chaque action : dates, rôle et organisation comptent aussi.</p>
        {delegating && <DelegationDialog source={delegating} onClose={() => setDelegating(null)} onDone={reload} />}
        {revoking && <RevokeDialog path={revoking.path} version={revoking.version}
            onClose={() => setRevoking(null)} onSuccess={reload} />}
    </section>;
}
