import React, { useEffect, useMemo } from 'react';
import { useSession } from '../auth/session';
import { Busy, ErrorNotice, Field, Notice, useResource } from './components';
import { can, platform } from '../core/policy';
import type { Role } from '../core/types';

/**
 * Le rôle d'un compte de personne, choisi dès sa création : c'est lui qui donne les permissions, sur le périmètre même du compte. Seuls les rôles actifs de cette portée sont
 * proposés, et les permissions du rôle choisi sont montrées avant de confirmer. Le serveur décide : il refuse un rôle que la personne qui crée le compte n'a pas le droit de donner.
 */
export function RoleChoice({ scope, institutionId, departmentId, value, onChange }: {
    scope: Role['scope'];
    institutionId: string | null;
    departmentId: string | null;
    value: string;
    onChange: (roleId: string) => void;
}) {
    const { api, epoch, me } = useSession();
    const central = platform(me);
    const roles = useResource(signal => api!.allActiveRoles(signal), JSON.stringify(['new-account-roles', epoch]));
    const options = useMemo(() => (roles.data ?? []).filter(r => r.scope === scope && (central || r.code !== 'SNAE_PLATFORM_ADMIN')), [roles.data, scope, central]);
    // le choix suit la portée : un rôle qui n'est plus proposé est retiré, jamais envoyé
    useEffect(() => { if (value && roles.data && !options.some(r => r.id === value)) onChange(''); }, [value, roles.data, options, onChange]);
    const chosen = options.some(r => r.id === value) ? value : '';
    const granted = useResource(signal => chosen ? api!.rolePermissions(chosen, signal) : Promise.resolve(null), JSON.stringify(['new-account-role', chosen, epoch]));
    const permissions = chosen ? granted.data?.permissions : undefined;
    const mayAssign = can(me, 'IAM_ASSIGNMENT_MANAGE', { institutionId, departmentId });
    return <div className="span2 role-choice">
        {!mayAssign && <Notice tone="warning">Votre compte n’attribue pas de rôle sur ce périmètre : la création d’un compte de personne sera refusée.</Notice>}
        <Field label="Rôle *" hint="Le rôle donne ses permissions au compte, sur son propre périmètre, dès la création.">
            <select aria-label="Rôle du compte" required value={chosen} disabled={roles.loading} onChange={ev => onChange(ev.target.value)}>
                <option value="">Choisir un rôle</option>
                {options.map(r => <option key={r.id} value={r.id}>{r.nom} ({r.code})</option>)}
            </select>
        </Field>
        {!!roles.error && <ErrorNotice error={roles.error} onRetry={roles.refresh}/>}
        {roles.data && !options.length && <Notice>Aucun rôle actif de cette portée : créez-le d’abord dans « Rôles ».</Notice>}
        {chosen && granted.loading && <Busy label="Chargement des permissions du rôle…"/>}
        {chosen && !!granted.error && <ErrorNotice error={granted.error} onRetry={granted.refresh}/>}
        {permissions && !permissions.length && <Notice tone="warning">Ce rôle ne contient aucune permission : il ne peut pas être donné à la création.</Notice>}
        {permissions && !central && permissions.some(p => p.code.startsWith('IAM_')) && <Notice tone="warning">Ce rôle d’administration ne peut être donné que par l’administration centrale.</Notice>}
        {!!permissions?.length && <div className="role-grants">
            <strong>Permissions données par ce rôle<span className="role-count">{permissions.length}</span></strong>
            <ul aria-label="Permissions du rôle choisi">{permissions.map(p => <li key={p.id}><code>{p.code}</code><small>{p.description ?? p.domain}</small></li>)}</ul>
        </div>}
    </div>;
}
