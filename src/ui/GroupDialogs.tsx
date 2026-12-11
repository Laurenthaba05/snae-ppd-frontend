import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Field } from './components';
import { CommandDialog } from './CommandDialog';
import { InstitutionChoice } from './InstitutionChoice';
import { ReferencePicker } from './ReferencePicker';
import { platform } from '../core/policy';
import { addMemberCommand, archiveGroupCommand, createGroupCommand, updateGroupCommand } from '../core/userGroups';
import type { UserGroup } from '../core/userGroups';

interface DialogProps { onClose: () => void; onSuccess: () => void }
const DEFAULT_GROUP_HINT =
    'Les comptes créés sans choix de groupe y entrent. Il remplace l’éventuel groupe par défaut actuel de la même portée.';
type Draft = Record<string, string>;

/** Créer (sans groupe) ou modifier (avec groupe) : le code et la portée ne changent plus une fois le groupe créé. */
export function GroupDialog({ group, onClose, onSuccess }: DialogProps & { group?: UserGroup }) {
    const [d, setD] = useState<Draft>({
        institutionId: group?.institutionId ?? '', code: group?.code ?? '', nom: group?.nom ?? '', description: group?.description ?? '',
        defaultGroup: group?.defaultGroup ? 'true' : 'false', reason: ''
    });
    const set = (key: string, value: string) => setD(old => ({ ...old, [key]: value }));
    const central = platform(useSession().me);
    const editing = group !== undefined;
    return <CommandDialog title={editing ? 'Modifier le groupe' : 'Créer un groupe'}
        description={editing ? 'Modifiez le nom, la description ou le statut de groupe par défaut, et indiquez le motif.'
            : 'Un groupe range des comptes ; il n’accorde aucun droit.'}
        path={editing ? '/groups/' + group.id : '/groups'} method={editing ? 'PUT' : 'POST'}
        build={() => editing ? updateGroupCommand(group, d) : createGroupCommand(d, d.institutionId || null)}
        onClose={onClose} onSuccess={onSuccess}>
        {!editing && <Field label="Institution" wide
            hint={central ? 'Laissez vide pour un groupe national (réservé à l’administration de la plateforme).' : undefined}>
            <InstitutionChoice value={d.institutionId ?? ''} onChange={value => set('institutionId', value)} nullable={central} /></Field>}
        {!editing && <Field label="Code *">
            <input value={d.code} onChange={ev => set('code', ev.target.value)} required maxLength={50} /></Field>}
        <Field label="Intitulé *"><input value={d.nom} onChange={ev => set('nom', ev.target.value)} required maxLength={150} /></Field>
        <Field label="Description" wide>
            <textarea value={d.description} maxLength={5000} onChange={ev => set('description', ev.target.value)} /></Field>
        <Field label="Groupe par défaut"
            hint={DEFAULT_GROUP_HINT}>
            <label className="perm-filter"><input type="checkbox" checked={d.defaultGroup === 'true'}
                onChange={ev => set('defaultGroup', ev.target.checked ? 'true' : 'false')} /> Groupe par défaut</label></Field>
        {editing && <Field label="Motif de modification *" wide>
            <textarea required maxLength={2000} value={d.reason} onChange={ev => set('reason', ev.target.value)} /></Field>}
    </CommandDialog>;
}

export function ArchiveDialog({ group, onClose, onSuccess }: DialogProps & { group: UserGroup }) {
    const [reason, setReason] = useState('');
    return <CommandDialog title="Archiver le groupe" path={'/groups/' + group.id + '/archive'}
        description="L’archivage est définitif. Il n’est possible que pour un groupe vide qui n’est pas le groupe par défaut."
        build={() => archiveGroupCommand(group, { reason })} onClose={onClose} onSuccess={onSuccess} label="Archiver" danger>
        <Field label="Groupe" wide><input value={group.nom} readOnly disabled /></Field>
        <Field label="Motif *" wide>
            <textarea required maxLength={2000} value={reason} onChange={ev => setReason(ev.target.value)} /></Field>
    </CommandDialog>;
}

export function AddMemberDialog({ group, onClose, onSuccess }: DialogProps & { group: UserGroup }) {
    const [userId, setUserId] = useState('');
    const [motif, setMotif] = useState('');
    return <CommandDialog title="Ajouter un membre" path={'/groups/' + group.id + '/members'}
        description={group.institutionId ? 'Seuls les comptes de l’institution du groupe peuvent y entrer.'
            : 'Groupe national : tout compte humain actif peut y entrer.'}
        build={() => { if (!userId) throw new Error('Choisissez un compte.'); return addMemberCommand(userId, { motif }); }}
        onClose={onClose} onSuccess={onSuccess}>
        <Field label="Groupe" wide><input value={group.nom} readOnly disabled /></Field>
        <Field label="Compte *" wide><ReferencePicker kind="users" label="Sélectionner un compte" value={userId} onChange={setUserId}
            scope={group.institutionId ? { institutionId: group.institutionId } : {}} /></Field>
        <Field label="Motif *" wide><textarea required maxLength={2000} value={motif} onChange={ev => setMotif(ev.target.value)} /></Field>
    </CommandDialog>;
}
