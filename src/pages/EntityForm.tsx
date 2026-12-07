import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { CommandDialog } from '../ui/CommandDialog';
import { Busy, ErrorNotice, Field, useResource } from '../ui/components';
import { IssuedLogin } from '../ui/IssuedLogin';
import { ReferencePicker } from '../ui/ReferencePicker';
import { InstitutionChoice } from '../ui/InstitutionChoice';
import { GroupChoice } from '../ui/GroupChoice';
import { RoleChoice } from '../ui/RoleChoice';
import { entityCommand, type Draft } from '../core/commands';
import { platform } from '../core/policy';
import type { Catalog, CreatedLoginAccount, RecordEntity, Role } from '../core/types';
export function EntityForm({ kind, entity, onClose, onSuccess }: {
    kind: Catalog;
    entity?: RecordEntity;
    onClose: () => void;
    onSuccess: () => void;
}) {
    const { me, api, epoch } = useSession();
    const { scope } = useWorkspace();
    const e = (entity ?? {}) as Record<string, any>;
    const central = platform(me);
    const [d, setD] = useState<Draft>({ code: e.code ?? '', nom: e.nom ?? '', prenom: e.prenom ?? '', sigle: e.sigle ?? '', typeInstitution: e.typeInstitution ?? 'MINISTERE', typeUnite: e.typeUnite ?? 'DIRECTION', description: e.description ?? '', email: e.email ?? '', ssoId: e.ssoId ?? '', scope: e.scope ?? (scope.departmentId ? 'DEPARTEMENT' : scope.institutionId ? 'INSTITUTION' : 'NATIONAL'), typeCompte: e.accountType ?? 'USER', institutionId: e.institutionId ?? scope.institutionId ?? '', departmentId: e.departmentId ?? scope.departmentId ?? '', parentId: e.parentId ?? '', reason: '' });
    const update = (k: string, v: string) => setD(old => ({ ...old, [k]: v, ...(k === 'institutionId' ? { departmentId: '', parentId: '' } : {}), ...(k === 'scope' && v === 'NATIONAL' ? { institutionId: '', departmentId: '' } : {}), ...(k === 'scope' && v === 'INSTITUTION' ? { departmentId: '' } : {}) }));
    // l'identifiant de connexion se crée avec le compte quand l'installation le permet ; sinon, ou au choix, on rattache un sub existant
    const newUser = kind === 'users' && !entity;
    const loginSupport = useResource(signal => newUser ? api!.loginAccounts(signal) : Promise.resolve({ enabled: false, accessByMail: false }), JSON.stringify(['login-accounts', newUser, epoch]));
    const person = newUser && d.typeCompte !== 'SERVICE';
    const offersLogin = person && !!loginSupport.data?.enabled;
    const createsLogin = offersLogin && d.login !== 'ATTACH';
    const [issued, setIssued] = useState<CreatedLoginAccount | null>(null);
    const input = (k: string, label: string, max: number, required = true, type = 'text') => <Field label={label}><input type={type} value={d[k] ?? ''} onChange={ev => update(k, ev.target.value)} required={required} maxLength={max}/></Field>;
    const title = ({ institutions: 'une institution', departments: 'un département', users: 'une identité', roles: 'un rôle' })[kind];
    if (issued)
        return <IssuedLogin account={issued} onClose={onClose}/>;
    // le formulaire reste ouvert après la création d'un identifiant : le mot de passe provisoire se montre avant de fermer
    const done = (data: unknown) => { onSuccess(); if (createsLogin) setIssued(data as CreatedLoginAccount); else onClose(); };
    return <CommandDialog title={(entity ? 'Modifier ' : 'Créer ') + title} description={entity ? 'Modifiez les informations et indiquez le motif du changement.' : 'Renseignez les informations ci-dessous.'} path={'/' + kind + (entity ? '/' + entity.id : '') + (createsLogin ? '/with-login' : '')} method={entity ? 'PUT' : 'POST'} build={() => entityCommand(kind, { ...d, login: createsLogin ? 'CREATE' : '' }, entity?.version)} onClose={onClose} onSuccess={done} reviewNote={createsLogin ? (loginSupport.data?.accessByMail ? 'Un identifiant de connexion sera créé avec ce compte : la personne recevra par courriel son identifiant et un mot de passe provisoire.' : 'Un identifiant de connexion sera créé avec ce compte : la personne se connectera avec son adresse professionnelle et un mot de passe provisoire.') : undefined}>
 {(kind !== 'users' && !entity) && input('code', 'Code *', kind === 'roles' ? 80 : 50)}
 {input('nom', kind === 'users' ? (createsLogin ? 'Nom *' : 'Nom') : 'Intitulé *', kind === 'roles' || kind === 'users' ? 150 : 255, kind !== 'users' || createsLogin)}
 {kind === 'institutions' && <>{input('sigle', 'Sigle', 50, false)}{!entity && <Field label="Type d’institution *"><select value={d.typeInstitution} onChange={ev => update('typeInstitution', ev.target.value)}><option>MINISTERE</option><option>DIRECTION_GENERALE</option><option>ETABLISSEMENT_PUBLIC</option><option>COLLECTIVITE</option><option>AUTRE</option></select></Field>}</>}
 {kind === 'departments' && <>{!entity && <Field label="Institution *"><InstitutionChoice value={d.institutionId!} onChange={v => update('institutionId', v)}/></Field>}<Field label="Département parent" hint="Le serveur interdit les cycles et les rattachements incompatibles."><ReferencePicker kind="departments" label="Sélectionner un parent" value={d.parentId!} scope={{ institutionId: d.institutionId }} onChange={v => update('parentId', v)} excludeId={entity?.id} nullable/></Field>{input('typeUnite', 'Type d’unité', 50, false)}</>}
 {kind === 'roles' && <>{!entity && <Field label="Portée *"><select value={d.scope === 'SERVICE' ? 'NATIONAL' : d.scope} onChange={ev => update('scope', ev.target.value)}><option>NATIONAL</option><option>INSTITUTION</option><option>DEPARTEMENT</option></select></Field>}<Field label="Description" wide><textarea value={d.description} onChange={ev => update('description', ev.target.value)} maxLength={5000}/></Field></>}
 {kind === 'users' && <>{input('prenom', createsLogin ? 'Prénom *' : 'Prénom', 150, createsLogin)}{input('email', createsLogin ? 'Adresse professionnelle *' : 'Adresse professionnelle', 320, createsLogin, 'email')}{!entity && <>{offersLogin && <Field label="Identifiant de connexion" hint={createsLogin ? (loginSupport.data?.accessByMail ? 'La personne reçoit à son adresse professionnelle son identifiant et un mot de passe provisoire, à changer à la première connexion.' : 'La personne se connectera avec son adresse professionnelle. Un mot de passe provisoire, à changer à la première connexion, vous sera montré une seule fois.') : undefined} wide><select aria-label="Identifiant de connexion" value={createsLogin ? 'CREATE' : 'ATTACH'} onChange={ev => update('login', ev.target.value)}><option value="CREATE">Le créer maintenant, avec le compte</option><option value="ATTACH">Rattacher un identifiant existant (sub SSO)</option></select></Field>}{person && loginSupport.loading && <div className="span2"><Busy label="Vérification de la création des identifiants…"/></div>}{person && !!loginSupport.error && <div className="span2"><ErrorNotice error={loginSupport.error} onRetry={loginSupport.refresh}/></div>}{!createsLogin && !(person && loginSupport.loading) && <Field label="Identifiant SSO (sub) *" hint="Identité vérifiée auprès du fournisseur. Aucun compte SSO ni mot de passe n’est créé par cette action." wide><input value={d.ssoId} onChange={ev => update('ssoId', ev.target.value)} maxLength={255} required autoComplete="off"/></Field>}<Field label="Type de compte"><select value={d.typeCompte} onChange={ev => {
                    update('typeCompte', ev.target.value);
                    if (ev.target.value === 'SERVICE')
                        update('scope', 'SERVICE');
                    else
                        update('scope', 'NATIONAL');
                }} disabled={!central}><option value="USER">Utilisateur humain</option><option value="SERVICE">Compte technique</option></select></Field><Field label="Portée *"><select value={d.scope} onChange={ev => update('scope', ev.target.value)}>{d.typeCompte === 'SERVICE' ? <option>SERVICE</option> : <>{central && <option>NATIONAL</option>}{me!.user.scope !== 'DEPARTEMENT' && <option>INSTITUTION</option>}<option>DEPARTEMENT</option></>}</select></Field>{d.scope !== 'NATIONAL' && <Field label="Institution"><InstitutionChoice value={d.institutionId!} onChange={v => update('institutionId', v)} nullable={d.scope === 'SERVICE'}/></Field>}{['DEPARTEMENT', 'SERVICE'].includes(d.scope!) && <Field label="Département"><ReferencePicker kind="departments" label="Sélectionner un département" value={d.departmentId!} onChange={v => update('departmentId', v)} scope={{ institutionId: d.institutionId, departmentId: !central ? me!.user.departmentId : undefined }} nullable={d.scope === 'SERVICE'}/></Field>}</>}</>}
 {kind === 'users' && !entity && d.typeCompte !== 'SERVICE' && <GroupChoice institutionId={d.scope === 'NATIONAL' ? null : d.institutionId || null} value={d.groupId ?? ''} onChange={v => update('groupId', v)}/>}
 {kind === 'users' && !entity && d.typeCompte !== 'SERVICE' && <RoleChoice scope={d.scope as Role['scope']} institutionId={d.scope === 'NATIONAL' ? null : d.institutionId || null} departmentId={d.scope === 'DEPARTEMENT' ? d.departmentId || null : null} value={d.roleId ?? ''} onChange={v => update('roleId', v)}/>}
 {entity && <Field label="Motif de modification *" wide><textarea required maxLength={2000} value={d.reason} onChange={ev => update('reason', ev.target.value)}/></Field>}
 </CommandDialog>;
}
