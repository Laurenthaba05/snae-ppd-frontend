import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { domainCounts } from '../core/permissionGroups';
import { can } from '../core/policy';
import type { Me, Summary } from '../core/types';
import { Badge, Busy, CopyId, ErrorNotice, Notice, Pagination, formatDate, useResource } from '../ui/components';
import { FicheHead, initials } from '../ui/FicheHead';
import { Fold } from '../ui/Fold';
import { Icon } from '../ui/icons';
import { EntityName } from '../ui/names';
import { useTechnicalDetails } from '../ui/useTechnicalDetails';
import { AccountRoles } from './AccountRoles';
import { allPermissions } from './RolePermissions';
import './Profile.css';

/** L'identifiant du compte et les compteurs du serveur : ils servent à un administrateur ou à l'assistance, pas à l'agent. */
function SummaryFigures({ summary, id }: { summary: Summary; id: string }) {
    const figures: Array<[string, number, string]> = [
        ['Permissions distinctes', summary.distinctPermissions, 'Permissions effectivement disponibles'],
        ['Attributions à venir', summary.scheduledAssignments, 'Leur période n’a pas encore commencé'],
        ['Droits directs effectifs', summary.effectiveDirectGrants, 'Valeur fournie par le serveur'],
        ['Droits délégués effectifs', summary.effectiveDelegatedGrants, 'Source et révision contrôlées'],
        ['Délégations à réinstruire', summary.delegationsWithChangedRole, 'Permissions du rôle modifiées']
    ];
    return <section className="panel profile-technical">
        <p className="profile-id">Identifiant du compte : <CopyId value={id} /></p>
        <div className="stat-grid">
            {figures.map(([label, value, note]) => <div className="stat-card" key={label}>
                <span>{label}</span><strong>{value}</strong><small>{note}</small>
            </div>)}
        </div>
        <Notice>Observation : {formatDate(summary.observedAt)}. Ces compteurs ne constituent pas un droit d’accès national.</Notice>
    </section>;
}

/** Les droits un par un, avec leur code, leur origine et leur échéance : replié par défaut. */
function GrantsTable({ me }: { me: Me }) {
    const [filter, setFilter] = useState('');
    const [page, setPage] = useState(0);
    const matching = me.grants.filter(g => (g.permission + ' ' + g.roleCode).toLowerCase().includes(filter.toLowerCase()));
    const currentPage = Math.min(page, Math.max(0, Math.ceil(matching.length / 100) - 1));
    const shown = matching.slice(currentPage * 100, (currentPage + 1) * 100);
    return <section className="panel">
        <div className="table-toolbar">
            <h3>Mes droits, un par un</h3>
            <input aria-label="Filtrer mes permissions" placeholder="Filtrer par permission ou rôle" value={filter}
                onChange={e => { setFilter(e.target.value); setPage(0); }} />
        </div>
        {me.truncated && <Notice tone="warning">
            Le serveur a transmis une liste incomplète de droits. Une mise à jour du serveur est nécessaire.
        </Notice>}
        <div className="table-scroll"><table>
            <thead><tr><th>Permission</th><th>Rôle</th><th>Portée</th><th>Origine</th><th>Fin</th></tr></thead>
            <tbody>{shown.map((g, i) => <tr key={i}>
                <td><code>{g.permission}</code></td><td>{g.roleCode}</td><td><Badge value={g.scope} /></td>
                <td>{g.delegationId ? 'Délégation' : 'Attribution directe'}</td>
                <td>{g.expiresAt ? formatDate(g.expiresAt) : 'Sans échéance'}</td>
            </tr>)}</tbody>
        </table></div>
        <p className="panel-padding">{matching.length} droit(s) correspondant à la recherche, sur toutes les pages.</p>
        <Pagination page={currentPage} hasMore={(currentPage + 1) * 100 < matching.length} count={shown.length} onChange={setPage} />
    </section>;
}

const VISIBLE_DOMAINS = 8;

/**
 * Mes droits rangés par domaine, avec leur nombre : ce que je peux faire, sans codes.
 * Le domaine d'un droit ne vient que du catalogue des permissions, que le serveur ne montre qu'à qui peut lire les rôles :
 * sans ce droit, le bloc n'apparaît pas et rien n'est demandé.
 */
function GrantsByDomain({ me }: { me: Me }) {
    const { api, epoch } = useSession();
    const [all, setAll] = useState(false);
    const readable = can(me, 'IAM_ROLE_READ', { institutionId: me.user.institutionId, departmentId: me.user.departmentId });
    const catalog = useResource(signal => readable ? allPermissions(api!, signal) : Promise.resolve(null),
        'my-domains:' + me.user.id + epoch);
    if (!readable || !me.grants.length) return null;
    const domains = catalog.data ? domainCounts(me.grants.map(grant => grant.permission), catalog.data) : [];
    const rights = domains.reduce((sum, domain) => sum + domain.count, 0);
    const shown = all ? domains : domains.slice(0, VISIBLE_DOMAINS);
    const rest = domains.length - shown.length;
    return <section className="panel profile-domains" aria-label="Mes droits par domaine">
        <div className="section-heading">
            <div>
                <h2>Mes droits par domaine</h2>
                {catalog.data && <p>
                    {rights} {rights > 1 ? 'droits' : 'droit'} dans {domains.length} {domains.length > 1 ? 'domaines' : 'domaine'}
                </p>}
            </div>
        </div>
        {catalog.loading ? <Busy /> : catalog.error
            ? <div className="panel-padding"><ErrorNotice error={catalog.error} onRetry={catalog.refresh} /></div>
            : <div className="domain-list">
                {shown.map(domain => <span className="domain-chip" key={domain.domain}>{domain.label} <b>{domain.count}</b></span>)}
                {rest > 0 && <button type="button" className="domain-chip domain-more"
                    onClick={() => setAll(true)}>+ {rest} autres domaines</button>}
                {all && domains.length > VISIBLE_DOMAINS && <button type="button" className="domain-chip domain-more"
                    onClick={() => setAll(false)}>Voir moins</button>}
            </div>}
        {me.truncated && <Notice tone="warning">
            Le serveur a transmis une liste incomplète de droits. Une mise à jour du serveur est nécessaire.
        </Notice>}
    </section>;
}

/** Mon profil (sans `userId`), ou la synthèse des accès d'une autre personne, à l'intention d'un administrateur. */
export function ProfilePage({ userId }: {
    userId?: string;
}) {
    const { api, me, epoch, logout, refresh } = useSession();
    const id = userId ?? me!.user.id;
    const own = id === me!.user.id;
    // compteurs et codes de droits : repliés pour la personne elle-même ;
    // la synthèse d'une autre personne s'adresse à un administrateur
    const [details, setDetails] = useTechnicalDetails();
    const q = useResource(s => api!.summary(id, s), 'summary:' + id + epoch);
    if (q.loading) return <Busy />;
    if (q.error || !q.data) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    const summary = q.data, user = summary.user;
    const name = [user.prenom, user.nom].filter(Boolean).join(' ').trim() || 'Compte sans nom';
    return <>
        <FicheHead back={own ? undefined : { label: '← Retour à la fiche du compte', to: '/app/users/' + id }}
            round mark={initials(name)} title={name}
            badges={<><Badge value={user.status} /><Badge value={user.scope} /></>}
            subline={<>
                {own ? 'Mon profil' : 'Synthèse des accès'} · {user.email ?? 'Adresse non renseignée'}
                {user.institutionId && <> · <EntityName kind="institutions" id={user.institutionId} /></>}
            </>}
            actions={own && <button type="button" className="btn secondary" onClick={() => void refresh()}>
                <Icon name="refresh" size={17} />Revérifier mes droits
            </button>} />
        {own && <p className="fiche-note">
            Votre identité est gérée par le service de connexion ; vos droits sont gérés dans SNAE-PPD.
        </p>}
        <AccountRoles user={user} title={own ? 'Mes rôles' : 'Rôles'} />
        {own && <GrantsByDomain me={me!} />}
        {own ? <Fold title="Détails techniques" hint="compteurs du serveur, un droit par ligne avec son code"
            open={details} onToggle={setDetails}>
            {details && <>
                <SummaryFigures summary={summary} id={id} />
                <GrantsTable me={me!} />
            </>}
        </Fold> : <SummaryFigures summary={summary} id={id} />}
        {own && <div className="profile-session"><Icon name="lock" /><div>
            <strong>Votre session reste dans cet onglet</strong>
            <p>
                Aucun mot de passe ni code d’accès n’est enregistré par le navigateur.
                Fermer l’onglet efface la session de l’application ; le service de connexion peut conserver la sienne.
            </p>
        </div><button type="button" className="btn danger-outline" onClick={() => void logout()}>Fermer ma session</button></div>}
    </>;
}
