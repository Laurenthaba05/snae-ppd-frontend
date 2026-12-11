import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { label } from '../core/format';
import { can, platform } from '../core/policy';
import type { Catalog, Department, Institution, RecordEntity, Role, User } from '../core/types';
import { ActionsMenu } from '../ui/ActionsMenu';
import { Badge, Busy, Empty, ErrorNotice, useResource } from '../ui/components';
import { DepartmentSuccessionPanel } from '../ui/DepartmentSuccessionPanel';
import { FicheHead, TechnicalInfo } from '../ui/FicheHead';
import { Icon } from '../ui/icons';
import { EntityName } from '../ui/names';
import { navigate } from '../ui/navigation';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import { StatusDialog } from './Actions';
import { catalogMeta } from './Catalog';
import { EntityForm } from './EntityForm';
import { InstitutionPage } from './InstitutionPage';
import { RolePermissionsDialog } from './RolePermissions';
import { UserFiche } from './UserFiche';

function RolePermissionList({ role }: { role: Role }) {
    const { api, epoch } = useSession();
    const q = useResource(s => api!.rolePermissions(role.id, s), 'role-permissions:' + role.id + epoch);
    return <div className="panel">
        <div className="section-heading"><h2>Permissions du rôle</h2><Icon name="key" /></div>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} /> : <div className="permission-list">
            {q.data!.permissions.map(p => <div key={p.id}>
                <Icon name="check" size={16} /><div><code>{p.code}</code><small>{p.description ?? p.domain}</small></div>
            </div>)}
            {!q.data!.permissions.length && <Empty title="Aucune permission attribuée" />}
        </div>}
    </div>;
}

type Open = '' | 'edit' | 'status' | 'permissions';

/** La fiche d'un département ou d'un rôle : son identité en tête ; ce qui lui est propre (impact et succession, permissions) suit. */
function ReferenceFiche({ kind, entity, editable, central, onChanged }: {
    kind: 'departments' | 'roles';
    entity: Department | Role;
    editable: boolean;
    central: boolean;
    onChanged: () => void;
}) {
    const [open, setOpen] = useState<Open>('');
    const close = () => setOpen('');
    const role = kind === 'roles' ? entity as Role : null;
    const department = kind === 'departments' ? entity as Department : null;
    const modify = (after = () => { }) => <button type="button" className="btn secondary"
        onClick={() => { after(); setOpen('edit'); }}>Modifier</button>;
    const changeStatus = (after = () => { }) => <button type="button" className="btn secondary"
        onClick={() => { after(); setOpen('status'); }}>Changer le statut</button>;
    return <>
        <FicheHead back={{ label: department ? '← Retour aux départements' : '← Retour aux rôles', to: '/app/' + kind }}
            mark={<Icon name={department ? 'building' : 'key'} size={26} />} title={entity.nom}
            badges={<>
                <Badge value={entity.status} />
                {role && <Badge value={role.scope} />}
                {department?.typeUnite && <Badge value={department.typeUnite} label={label('unitType', department.typeUnite)} />}
            </>}
            subline={department
                ? <>Code {department.code} · <EntityName kind="institutions" id={department.institutionId} />
                    {department.parentId && <> · Rattaché à <EntityName kind="departments" id={department.parentId} /></>}</>
                : <>Code {role!.code}</>}
            actions={department ? editable && <>{modify()}{changeStatus()}</> : <>
                {central && <button type="button" className="btn secondary" onClick={() => navigate('/app/governance?role=' + entity.id)}>
                    Impact & demandes de changement
                </button>}
                {editable && <button type="button" className="btn primary" onClick={() => setOpen('permissions')}>
                    Configurer les permissions
                </button>}
                {editable && <ActionsMenu>{closeMenu => <>{modify(closeMenu)}{changeStatus(closeMenu)}</>}</ActionsMenu>}
            </>} />
        {!editable && <p className="fiche-note">Modification indisponible : droits insuffisants, ressource archivée ou protégée.</p>}
        {role?.description && <section className="panel panel-padding"><p>{role.description}</p></section>}
        {role && <RolePermissionList role={role} />}
        {department && <ResourceDetailsButton resource="departmentImpact" id={department.id}
            label="Consulter l’impact du département" />}
        {department && <DepartmentSuccessionPanel department={department} canManage={editable} onChanged={onChanged} />}
        <TechnicalInfo id={entity.id} version={entity.version} />
        {open === 'edit' && <EntityForm kind={kind} entity={entity} onClose={close} onSuccess={onChanged} />}
        {open === 'status' && <StatusDialog kind={kind} entity={entity} onClose={close} onSuccess={onChanged} />}
        {open === 'permissions' && role && <RolePermissionsDialog role={role} onClose={close} onSuccess={onChanged} />}
    </>;
}

/** La fiche d'une référence : chaque sorte (compte, institution, département, rôle) a sa page ; ce routeur lit la fiche et choisit. */
export function DetailPage({ kind, id }: {
    kind: Catalog;
    id: string;
}) {
    const { api, me, epoch } = useSession();
    const q = useResource(s => api!.get<RecordEntity>(kind, id, s), 'detail:' + kind + id + epoch);
    if (q.loading) return <Busy />;
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    const e = q.data!;
    if (kind === 'users') return <UserFiche user={e as User} onChanged={q.refresh} />;
    const central = platform(me);
    const department = kind === 'departments' ? e as Department : null;
    const editable = e.status !== 'ARCHIVE'
        && (department ? can(me, catalogMeta.departments.manage, { institutionId: department.institutionId }) : central)
        && !(kind === 'roles' && (e as Role).code === 'SNAE_PLATFORM_ADMIN');
    if (kind === 'institutions') return <InstitutionPage institution={e as Institution} editable={editable} onChanged={q.refresh} />;
    return <ReferenceFiche kind={kind} entity={e as Department | Role} editable={editable} central={central}
        onChanged={q.refresh} />;
}
