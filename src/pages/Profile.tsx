import { AccountRoles } from './AccountRoles';
import React, { useState } from 'react';
import { useSession } from '../auth/session';
import type { Me, Summary } from '../core/types';
import { PageHead, Busy, ErrorNotice, Badge, useResource, formatDate, Notice, CopyId, Pagination } from '../ui/components';
import { Icon } from '../ui/icons';
import { useTechnicalDetails } from '../ui/useTechnicalDetails';

/** Les compteurs du serveur : ils servent à un administrateur ou à l'assistance, pas à l'agent. */
function SummaryFigures({ summary }: { summary: Summary }) {
    const figures: Array<[string, number, string]> = [
        ['Permissions distinctes', summary.distinctPermissions, 'Permissions effectivement disponibles'],
        ['Attributions à venir', summary.scheduledAssignments, 'Leur période n’a pas encore commencé'],
        ['Droits directs effectifs', summary.effectiveDirectGrants, 'Valeur fournie par le serveur'],
        ['Droits délégués effectifs', summary.effectiveDelegatedGrants, 'Source et révision contrôlées'],
        ['Délégations à réinstruire', summary.delegationsWithChangedRole, 'Permissions du rôle modifiées']
    ];
    return <>
        <div className="stat-grid">
            {figures.map(([label, value, note]) => <div className="stat-card" key={label}>
                <span>{label}</span><strong>{value}</strong><small>{note}</small>
            </div>)}
        </div>
        <Notice>Observation : {formatDate(summary.observedAt)}. Ces compteurs ne constituent pas un droit d’accès national.</Notice>
    </>;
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

export function ProfilePage({ userId }: {
    userId?: string;
}) {
    const { api, me, epoch, logout, refresh } = useSession();
    const id = userId ?? me!.user.id;
    const own = id === me!.user.id;
    const [showAssignments, setShowAssignments] = useState(false);
    // compteurs et codes de droits : repliés pour la personne elle-même ;
    // la synthèse d'une autre personne s'adresse à un administrateur
    const [details, setDetails] = useTechnicalDetails();
    const technical = !own || details;
    const roles = Array.from(new Set(me!.grants.map(g => g.roleCode))).sort();
    const q = useResource(s => api!.summary(id, s), 'summary:' + id + epoch);
    const reverify = own && <button className="btn secondary" onClick={() => void refresh()}>
        <Icon name="refresh" size={17} />Revérifier les droits
    </button>;
    return <>
        <PageHead eyebrow="IDENTITÉ & ACCÈS" title={own ? 'Mon profil et mes habilitations' : 'Synthèse des accès'}
            description="Votre identité est gérée par le service de connexion ; vos droits sont gérés dans SNAE-PPD.">{reverify}</PageHead>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} /> : q.data && <>
            <div className="profile-card panel">
                <span className="profile-avatar"><Icon name="users" size={37} /></span>
                <div>
                    <h2>{q.data.user.prenom} {q.data.user.nom ?? 'Compte sans nom'}</h2>
                    <p>{q.data.user.email ?? 'Adresse non renseignée'}</p>
                    <div className="profile-badges">
                        <Badge value={q.data.user.status} /><Badge value={q.data.user.scope} />{technical && <CopyId value={id} />}
                    </div>
                    {own && roles.length > 0 && <p>Vos rôles : {roles.join(', ')}.</p>}
                </div>
            </div>
            {technical && <SummaryFigures summary={q.data} />}
        </>}
        {own && <p><button type="button" className="btn small secondary" aria-pressed={details} onClick={() => setDetails(!details)}>
            {details ? 'Masquer les détails techniques' : 'Afficher les détails techniques'}
        </button></p>}
        {own && <>
            <button type="button" className="btn secondary" onClick={() => setShowAssignments(value => !value)}>
                Mes attributions et délégations
            </button>
            {showAssignments && <AccountRoles user={me!.user} />}
        </>}
        {own && details && <GrantsTable me={me!} />}
        {own && <div className="session-note"><Icon name="lock" /><div>
            <h3>Votre session reste dans cet onglet</h3>
            <p>
                Aucun mot de passe ni code d’accès n’est enregistré par le navigateur. Fermer l’onglet efface la session de l’application ;
                le service de connexion peut conserver la sienne.
            </p>
            <button className="btn danger-outline" onClick={() => void logout()}>Fermer ma session</button>
        </div></div>}
    </>;
}
