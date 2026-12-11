import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { can, platform } from '../core/policy';
import type { User } from '../core/types';
import { AccessMailPanel } from '../ui/AccessMailPanel';
import { ActionsMenu } from '../ui/ActionsMenu';
import { Badge, CopyId, Notice, formatDate } from '../ui/components';
import { ConservationSelfAssignmentDialog, conservationSelfOption } from '../ui/ConservationSelfAssignment';
import { ExtractionReviewSelfAssignmentDialog, extractionReviewSelfOption } from '../ui/ExtractionReviewSelfAssignment';
import { ExtractionSelfAssignmentDialog, extractionSelfOption } from '../ui/ExtractionSelfAssignment';
import { Fold } from '../ui/Fold';
import { UserScopeDialog } from '../ui/IdentityScopeActions';
import { EntityName } from '../ui/names';
import { navigate } from '../ui/navigation';
import { UserGroupsPanel } from '../ui/UserGroupsPanel';
import { AccountRoles } from './AccountRoles';
import { StatusDialog } from './Actions';
import { AssignmentDialog } from './AssignmentDialog';
import { EntityForm } from './EntityForm';
import './UserFiche.css';

type Open = '' | 'edit' | 'status' | 'tokens' | 'scope' | 'assign' | 'self-conservation' | 'self-extraction' | 'self-review';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('');

/** Les renseignements du compte, repliés : on les cherche rarement. */
function AccountInfo({ user, children }: { user: User; children?: React.ReactNode }) {
    const rows: [string, React.ReactNode][] = [
        ['Type de compte', user.accountType === 'USER' ? 'Personne' : 'Compte technique'],
        ['Institution', user.institutionId ? <EntityName kind="institutions" id={user.institutionId} /> : null],
        ['Département', user.departmentId ? <EntityName kind="departments" id={user.departmentId} /> : null],
        ['Adresse électronique', user.email],
        ['Identifiant de connexion', user.ssoId],
        ['Version de la fiche', user.version]
    ];
    if (user.authNotBefore) rows.push(['Accès coupés le', formatDate(user.authNotBefore)]);
    return <Fold title="Informations du compte" hint="type, rattachement, identifiants">
        <div className="panel detail-card user-info">
            <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
            {children}
            <details className="detail-technical"><summary>Identifiant technique</summary><CopyId value={user.id} /></details>
        </div>
    </Fold>;
}

/** La fiche d'un compte : qui c'est, ce qu'il peut faire, ses groupes ; les gestes rares derrière « Autres actions ». */
export function UserFiche({ user, onChanged }: { user: User; onChanged: () => void }) {
    const { me } = useSession();
    const [open, setOpen] = useState<Open>('');
    const close = () => setOpen('');
    const done = () => { setOpen(''); onChanged(); };
    const own = user.id === me!.user.id;
    const target = { institutionId: user.institutionId, departmentId: user.departmentId };
    const editable = user.status !== 'ARCHIVE' && !own && can(me, 'IAM_USER_MANAGE', target);
    const person = user.accountType === 'USER' && user.status === 'ACTIF';
    const mayAssign = person && !own && can(me, 'IAM_ASSIGNMENT_MANAGE', target);
    const selfConservation = conservationSelfOption(me, user.id);
    const selfExtraction = extractionSelfOption(me, user.id);
    const selfReview = extractionReviewSelfOption(me, user.id);
    const name = [user.prenom, user.nom].filter(Boolean).join(' ').trim() || 'Identité sans nom';
    const mail = person && <AccessMailPanel userId={user.id} email={user.email} canSend={editable} />;
    const choose = (next: Open, closeMenu: () => void) => () => { closeMenu(); setOpen(next); };
    return <>
        <button type="button" className="back-link" onClick={() => navigate('/app/users')}>← Retour aux utilisateurs</button>
        <div className="page-head user-head">
            <span className="user-avatar" aria-hidden="true">{initials(name)}</span>
            <div className="user-identity">
                <div className="user-title"><h1>{name}</h1><Badge value={user.status} /><Badge value={user.scope} /></div>
                <p>
                    {user.email ?? 'Adresse non renseignée'}
                    {user.institutionId && <> · <EntityName kind="institutions" id={user.institutionId} /></>}
                    {user.departmentId && <> / <EntityName kind="departments" id={user.departmentId} /></>}
                </p>
            </div>
            <div className="page-actions">
                <button type="button" className="btn secondary" onClick={() => navigate('/app/profile?user=' + user.id)}>
                    Voir ce que ce compte peut faire
                </button>
                {editable && <ActionsMenu>{closeMenu => <>
                    <button type="button" className="btn secondary" onClick={choose('edit', closeMenu)}>Modifier</button>
                    <button type="button" className="btn secondary" onClick={choose('status', closeMenu)}>Changer le statut</button>
                    {platform(me) && <button type="button" className="btn secondary" onClick={choose('scope', closeMenu)}>
                        Changer le rattachement
                    </button>}
                    <button type="button" className="btn danger-outline" onClick={choose('tokens', closeMenu)}>
                        Couper les accès en cours
                    </button>
                    {mail}
                </>}</ActionsMenu>}
            </div>
        </div>
        {own && <p className="user-own">C’est votre compte : seul un autre administrateur peut modifier son identité ou son statut.</p>}
        {!own && !editable && <Notice>Modification indisponible pour votre compte, cette ressource ou son état.</Notice>}
        <AccountRoles user={user} actions={<>
            {mayAssign && <button type="button" className="btn small primary" onClick={() => setOpen('assign')}>
                Attribuer un rôle
            </button>}
            {selfConservation && <button type="button" className="btn small primary" onClick={() => setOpen('self-conservation')}>
                M’attribuer le rôle de conservation
            </button>}
            {selfExtraction && <button type="button" className="btn small primary" onClick={() => setOpen('self-extraction')}>
                M’attribuer le rôle d’extraction
            </button>}
            {selfReview && <button type="button" className="btn small primary" onClick={() => setOpen('self-review')}>
                M’attribuer le rôle de relecture
            </button>}
        </>} />
        <UserGroupsPanel user={user} />
        <AccountInfo user={user}>{!editable && mail}</AccountInfo>
        {open === 'edit' && <EntityForm kind="users" entity={user} onClose={close} onSuccess={onChanged} />}
        {(open === 'status' || open === 'tokens') && <StatusDialog kind="users" entity={user} tokens={open === 'tokens'}
            onClose={close} onSuccess={onChanged} />}
        {open === 'scope' && <UserScopeDialog user={user} onClose={close} onDone={onChanged} />}
        {open === 'assign' && <AssignmentDialog user={user} onClose={close} onSuccess={onChanged} />}
        {open === 'self-conservation' && selfConservation && <ConservationSelfAssignmentDialog onClose={close} onSuccess={done} />}
        {open === 'self-extraction' && selfExtraction && <ExtractionSelfAssignmentDialog onClose={close} onSuccess={done} />}
        {open === 'self-review' && selfReview && <ExtractionReviewSelfAssignmentDialog onClose={close} onSuccess={done} />}
    </>;
}
