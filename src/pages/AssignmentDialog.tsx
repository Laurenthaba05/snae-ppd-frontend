import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Field, ErrorNotice, Notice, useResource } from '../ui/components';
import { CommandDialog } from '../ui/CommandDialog';
import { ReferencePicker } from '../ui/ReferencePicker';
import { assignmentCommand, type Draft } from '../core/commands';
import { platform } from '../core/policy';
import type { Role, User } from '../core/types';

// ce que le rattachement du compte permet de lui attribuer (la même règle que le serveur)
const accepted: Record<User['scope'], Role['scope'][]> = { NATIONAL: ['NATIONAL', 'INSTITUTION', 'DEPARTEMENT'], INSTITUTION: ['INSTITUTION', 'DEPARTEMENT'], DEPARTEMENT: ['DEPARTEMENT'], SERVICE: [] };
const groups: [Role['scope'], string][] = [['NATIONAL', 'Rôles pour tout le pays'], ['INSTITUTION', 'Rôles dans une institution'], ['DEPARTEMENT', 'Rôles dans une direction']];
const explanations: Record<Role['scope'], string> = { NATIONAL: 'Ce rôle s’exerce sur tout le pays.', INSTITUTION: 'Ce rôle s’exerce dans une institution : indiquez laquelle.', DEPARTEMENT: 'Ce rôle s’exerce dans une direction : indiquez l’institution puis la direction.' };

/** Attribuer un rôle : la portée vient du rôle choisi, on ne demande que l'endroit où il s'exerce. */
export function AssignmentDialog({ user, onClose, onSuccess }: {
    user: User;
    onClose: () => void;
    onSuccess: () => void;
}) {
    const { api, epoch, me } = useSession();
    const [d, setD] = useState<Draft>({ roleId: '', scope: '', institutionId: user.institutionId ?? '', departmentId: user.departmentId ?? '', dateDebut: '', dateFin: '', motif: '' });
    const upd = (k: string, v: string) => setD(x => ({ ...x, [k]: v }));
    const roles = useResource(signal => api!.allActiveRoles(signal), JSON.stringify(['assignable-roles', epoch]));
    const central = platform(me);
    const options = (roles.data ?? []).filter(r => accepted[user.scope].includes(r.scope) && (central || r.code !== 'SNAE_PLATFORM_ADMIN'));
    const scope = options.find(r => r.id === d.roleId)?.scope;
    const build = () => {
        if (!scope) throw new Error('Choisissez un rôle.');
        if (d.dateDebut && new Date(d.dateDebut).getTime() < Date.now() - 60_000) throw new Error('Le début ne peut pas être passé : laissez-le vide pour commencer maintenant.');
        return assignmentCommand(user.id, { ...d, scope, institutionId: scope === 'NATIONAL' ? '' : d.institutionId!, departmentId: scope === 'DEPARTEMENT' ? d.departmentId! : '' });
    };
    return <CommandDialog title="Attribuer un rôle" description="Le serveur vérifie le périmètre, les périodes, les doublons et l’absence d’élévation de privilèges." path="/role-assignments" build={build} onClose={onClose} onSuccess={() => { onSuccess(); onClose(); }}>
        <Field label="Rôle *" wide hint={scope ? explanations[scope] : undefined}>
            <select aria-label="Rôle à attribuer" required value={scope ? d.roleId : ''} disabled={roles.loading} onChange={e => upd('roleId', e.target.value)}>
                <option value="">{roles.loading ? 'Chargement des rôles…' : 'Choisir un rôle'}</option>
                {groups.map(([group, label]) => {
                    const items = options.filter(r => r.scope === group);
                    return items.length ? <optgroup key={group} label={label}>{items.map(r => <option key={r.id} value={r.id}>{r.nom} ({r.code})</option>)}</optgroup> : null;
                })}
            </select>
        </Field>
        {!!roles.error && <ErrorNotice error={roles.error} onRetry={roles.refresh}/>}
        {roles.data && !options.length && <Notice>Aucun rôle actif ne convient au rattachement de ce compte.</Notice>}
        {scope && scope !== 'NATIONAL' && <Field label="Institution *"><ReferencePicker kind="institutions" label="Sélectionner une institution" value={d.institutionId!} scope={user.institutionId ? { institutionId: user.institutionId } : {}} onChange={v => setD(x => ({ ...x, institutionId: v, departmentId: '' }))}/></Field>}
        {scope === 'DEPARTEMENT' && <Field label="Département *"><ReferencePicker kind="departments" label="Sélectionner un département" value={d.departmentId!} scope={{ institutionId: d.institutionId, departmentId: user.departmentId }} onChange={v => upd('departmentId', v)}/></Field>}
        <Field label="Début" hint="Vide : heure du serveur. Saisie dans votre fuseau, envoyée en UTC."><input type="datetime-local" value={d.dateDebut} onChange={e => upd('dateDebut', e.target.value)}/></Field>
        <Field label="Fin" hint="Vide : attribution permanente, si votre autorité le permet."><input type="datetime-local" value={d.dateFin} onChange={e => upd('dateFin', e.target.value)}/></Field>
        <Field label="Motif *" wide><textarea value={d.motif} onChange={e => upd('motif', e.target.value)} required maxLength={2000}/></Field>
    </CommandDialog>;
}
