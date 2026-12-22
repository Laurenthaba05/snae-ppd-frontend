import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { platform } from '../core/policy';
import { TEMPLATE_SCOPES, describePermissions, installedCount, installedLine, type RoleTemplate } from '../core/roleTemplates';
import type { Permission } from '../core/types';
import { allPermissions } from '../pages/RolePermissions';
import { Busy, ErrorNotice, Notice, useResource } from './components';
import { Fold } from './Fold';
import { Icon } from './icons';
import { navigate } from './navigation';
import './RoleTemplates.css';

/** Un modèle de rôle : ce qu'il fait, ce qu'il contient, et soit son installation, soit l'accès au rôle déjà créé. */
function Template({ item, catalog, mayInstall, busy, onInstall }: {
    item: RoleTemplate; catalog: Permission[]; mayInstall: boolean; busy: string | null; onInstall: (item: RoleTemplate) => void;
}) {
    const blocked = item.missingPermissions.length > 0;
    return <li className="role-template">
        <div className="role-template-head">
            <strong>{item.name}</strong><span className="role-template-scope">{TEMPLATE_SCOPES[item.scope]}</span>
        </div>
        <p>{item.description}</p>
        <details className="role-template-permissions">
            <summary>{`Ce rôle contient ${item.permissions.length} permissions`}</summary>
            {describePermissions(item.permissions, catalog).map(domain => <div key={domain.label}>
                <h5>{domain.label}</h5>
                <ul>{domain.lines.map(line => <li key={line.code} title={line.code}>{line.text}</li>)}</ul>
            </div>)}
        </details>
        {blocked && <p className="role-template-blocked">
            {`Ce serveur ne connaît pas : ${item.missingPermissions.join(', ')}. Installation impossible.`}</p>}
        <div className="role-template-actions">
            {item.installed
                ? <><span className="role-template-state">Déjà installé</span>
                    {item.roleId && <button type="button" className="btn small secondary"
                        onClick={() => navigate('/app/roles/' + item.roleId)}>Ouvrir le rôle</button>}</>
                : mayInstall && <button type="button" className="btn small primary" disabled={busy !== null || blocked}
                    onClick={() => onInstall(item)}>
                    {busy === item.code ? <span className="spinner" /> : <Icon name="plus" size={16} />}Installer ce rôle</button>}
        </div>
    </li>;
}

/**
 * Les rôles types, au-dessus de la liste des rôles : un rôle par métier, prêt à installer. Installer ne donne de droit à personne
 * (le rôle reste à attribuer, depuis la fiche d'une personne). Seul l'administrateur central installe ; les autres lisent la liste.
 */
export function RoleTemplates({ onInstalled }: { onInstalled: () => void }) {
    const { api, me, epoch } = useSession();
    const q = useResource(signal => api!.roleTemplates(signal), 'role-templates:' + epoch);
    // le catalogue ne sert qu'à dire les permissions en phrases : s'il manque, les codes s'affichent
    const catalog = useResource(signal => allPermissions(api!, signal).catch(() => [] as Permission[]), 'role-template-catalog:' + epoch);
    const [open, setOpen] = useState<boolean | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [done, setDone] = useState<{ name: string; roleId: string } | null>(null);
    const keys = useRef(new Map<string, string>());
    const mayInstall = platform(me);
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    if (q.loading || !q.data) return <Busy />;
    const list = q.data;
    // aucun modèle installé : on ouvre, c'est le point de départ d'un serveur neuf
    const shown = open ?? (list.length > 0 && installedCount(list) === 0);
    const install = async (item: RoleTemplate) => {
        setBusy(item.code); setError(null); setDone(null);
        // la même clé tant que l'essai n'a pas abouti : un nouvel essai après une coupure ne crée pas de doublon
        const key = keys.current.get(item.code) ?? crypto.randomUUID();
        keys.current.set(item.code, key);
        try {
            const result = await api!.installRoleTemplate(item.code, key);
            keys.current.delete(item.code);
            setDone({ name: item.name, roleId: result.role.id });
            q.refresh(); onInstalled();
        } catch (e) { setError(e); }
        finally { setBusy(null); }
    };
    return <Fold title="Rôles types" hint={installedLine(list)} open={shown} onToggle={setOpen}>
        <section className="panel role-templates">
            <p>Un rôle prêt à l’emploi par métier, à installer en un clic au lieu de le composer permission par permission.
                Installer un rôle ne donne de droit à personne : il faut ensuite l’attribuer à une personne, depuis sa fiche.
                Les droits sensibles (administration des comptes, publication, exécution d’un sort final, contenus confidentiels)
                n’y figurent jamais : ils se donnent un à un.</p>
            {!mayInstall && <Notice>Seul l’administrateur central installe un rôle type.</Notice>}
            {Boolean(error) && <ErrorNotice error={error} />}
            {done && <Notice>{`Le rôle « ${done.name} » est installé, sans attribution.`}{' '}
                <button type="button" className="link" onClick={() => navigate('/app/roles/' + done.roleId)}>
                    Ouvrir le rôle</button></Notice>}
            <ul className="role-template-list">
                {list.map(item => <Template key={item.code} item={item} catalog={catalog.data ?? []} mayInstall={mayInstall} busy={busy}
                    onInstall={chosen => void install(chosen)} />)}
            </ul>
        </section>
    </Fold>;
}
