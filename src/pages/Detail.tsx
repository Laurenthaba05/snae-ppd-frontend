import { ResourceDetailsButton } from '../ui/ResourceDetails';
import { DepartmentSuccessionPanel } from '../ui/DepartmentSuccessionPanel';
import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { navigate } from '../ui/navigation';
import { EntityName } from '../ui/names';
import { PageHead, Badge, Busy, ErrorNotice, Empty, useResource, CopyId, Notice } from '../ui/components';
import { Icon } from '../ui/icons';
import { EntityForm } from './EntityForm';
import { StatusDialog } from './Actions';
import { RolePermissionsDialog } from './RolePermissions';
import { InstitutionFichePanel } from '../ui/InstitutionFiche';
import { catalogMeta } from './Catalog';
import { UserFiche } from './UserFiche';
import { can, platform } from '../core/policy';
import type { Catalog, RecordEntity, User, Role, Department } from '../core/types';
function RolePermissionList({ role }: {
    role: Role;
}) { const { api, epoch } = useSession(); const q = useResource(s => api!.rolePermissions(role.id, s), 'role-permissions:' + role.id + epoch); return <div className="panel"><div className="section-heading"><h3>Permissions du rôle</h3><Icon name="key"/></div>{q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error}/> : <div className="permission-list">{q.data!.permissions.map(p => <div key={p.id}><Icon name="check" size={16}/><div><code>{p.code}</code><small>{p.description ?? p.domain}</small></div></div>)}{!q.data!.permissions.length && <Empty title="Aucune permission attribuée"/>}</div>}</div>; }
export function DetailPage({ kind, id }: {
    kind: Catalog;
    id: string;
}) {
    const { api, me, epoch } = useSession();
    const q = useResource(s => api!.get<RecordEntity>(kind, id, s), 'detail:' + kind + id + epoch);
    const [dialog, setDialog] = useState('');
    if (q.loading)
        return <Busy />;
    if (q.error)
        return <ErrorNotice error={q.error} onRetry={q.refresh}/>;
    const e = q.data!;
    if (kind === 'users') return <UserFiche user={e as User} onChanged={q.refresh} />;
    const v = e as any;
    const target = { institutionId: kind === 'institutions' ? e.id : v.institutionId, departmentId: kind === 'departments' ? undefined : v.departmentId };
    const central = platform(me);
    const editable = e.status !== 'ARCHIVE' && (kind === 'roles' || kind === 'institutions' ? central : can(me, catalogMeta[kind].manage, target)) && !(kind === 'roles' && v.code === 'SNAE_PLATFORM_ADMIN');
    const fields: [
        string,
        unknown
    ][] = [['Version courante', e.version], ...('code' in e ? [['Code', e.code] as [
                string,
                unknown
            ]] : []), ...('institutionId' in e ? [['Institution', e.institutionId ? <EntityName kind="institutions" id={e.institutionId}/> : null], ['Département', 'departmentId' in e && e.departmentId ? <EntityName kind="departments" id={e.departmentId}/> : null]] as [
            string,
            unknown
        ][] : []), ...('parentId' in e ? [['Département parent', e.parentId ? <EntityName kind="departments" id={e.parentId}/> : null]] as [
            string,
            unknown
        ][] : []), ...('description' in e ? [['Description', e.description]] as [
            string,
            unknown
        ][] : [])];
    return <><button className="back-link" onClick={() => navigate('/app/' + kind)}>← Retour à {catalogMeta[kind].name.toLowerCase()}</button><PageHead eyebrow="FICHE DE RÉFÉRENCE" title={e.nom ?? 'Identité sans nom'} description="État actuel de la fiche. Chaque nouvelle décision est contrôlée.">{editable && <><button className="btn secondary" onClick={() => setDialog('edit')}>Modifier</button><button className="btn secondary" onClick={() => setDialog('status')}>Changer le statut</button></>}</PageHead>
 <div className="detail-grid"><section className="panel detail-card"><div className="section-heading"><h3>Informations</h3><Badge value={e.status}/></div><dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === null || value === undefined || value === '' ? '—' : React.isValidElement(value) ? value : String(value)}</dd></div>)}</dl><details className="detail-technical"><summary>Identifiant technique</summary><CopyId value={e.id}/></details></section><section className="panel detail-card"><span className="feature-icon"><Icon name="shield" size={25}/></span><h3>Contrôle & responsabilité</h3><p>Le compte, le périmètre et les permissions sont contrôlés au moment de chaque action.</p>{'scope' in e && <Badge value={e.scope}/>}
 {kind === 'roles' && central && <><button className="btn secondary full" onClick={() => navigate('/app/governance?role=' + id)}>Impact & demandes de changement</button>{editable && <button className="btn primary full" onClick={() => setDialog('permissions')}>Configurer les permissions</button>}</>}
 {!editable && <Notice>Modification indisponible pour votre compte, cette ressource ou son état.</Notice>}</section></div>
 {kind === 'departments' && <ResourceDetailsButton resource="departmentImpact" id={id} label="Consulter l’impact du département" />}{kind === 'institutions' && <InstitutionFichePanel institutionId={e.id}/>} {kind === 'roles' && <RolePermissionList role={e as Role}/>}
 {kind === 'departments' && <DepartmentSuccessionPanel department={e as Department} canManage={editable} onChanged={q.refresh}/>}
 {dialog === 'edit' && <EntityForm kind={kind} entity={e} onClose={() => setDialog('')} onSuccess={q.refresh}/>} {dialog === 'status' && <StatusDialog kind={kind} entity={e} onClose={() => setDialog('')} onSuccess={q.refresh}/>} {dialog === 'permissions' && <RolePermissionsDialog role={e as Role} onClose={() => setDialog('')} onSuccess={q.refresh}/>}</>;
}
