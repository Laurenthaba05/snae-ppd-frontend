import type { Transport, RequestOptions } from '../core/http.js';
import { query } from '../core/http.js';
import { parseMe, parsePage } from '../core/contracts.js';
import { uuid } from '../core/validation.js';
import type { PermissionAttribution } from '../core/permissionGroups.js';
import { parseMemberPage } from '../core/userGroups.js';
import { allPages } from '../core/paging.js';
import { parseRoleTemplates } from '../core/roleTemplates.js';
import type { RoleTemplate } from '../core/roleTemplates.js';
import type { UserGroup, GroupMember } from '../core/userGroups.js';
import type { Me, Page, Catalog, RecordEntity, RolePermissions, Permission, Assignment, Delegation, Change, Impact, Summary, DepartmentImpact, DepartmentSuccession, Role, AccessMail } from '../core/types.js';
/** Le serveur refuse plus de 100 lignes par page sur les listes d'identités. */
const IAM_PAGE_SIZE = 100;

export class IamApi {
    constructor(readonly transport: Transport) { }
    async me(signal?: AbortSignal): Promise<Me> { return parseMe(await this.transport.request('/iam/me', { signal })); }
    async list<T extends RecordEntity>(catalog: Catalog, params: Record<string, string | number | null | undefined>, signal?: AbortSignal): Promise<Page<T>> { return parsePage<T>(await this.transport.request('/iam/' + catalog + query(params), { signal })); }
    userOverview(params: Record<string, string | number | null | undefined>, signal?: AbortSignal): Promise<import('../core/types').UserOverview> {
        return this.transport.request('/iam/users/overview' + query(params), { signal });
    }
    get<T>(catalog: Catalog, id: string, signal?: AbortSignal): Promise<T> { return this.transport.request('/iam/' + catalog + '/' + uuid(id), { signal }); }
    async permissions(page = 0, signal?: AbortSignal, search = ''): Promise<Page<Permission>> { return parsePage<Permission>(await this.transport.request('/iam/permissions' + query({ page, size: 100, ...(search.trim()?{q:search.trim()}:{}) }), { signal })); }
    /** L'installation permet-elle de créer l'identifiant de connexion en même temps que le compte ? */
    loginAccounts(signal?: AbortSignal): Promise<{ enabled: boolean; accessByMail?: boolean }> { return this.transport.request('/iam/login-accounts', { signal }); }
    accessMail(id: string, signal?: AbortSignal): Promise<AccessMail> { return this.transport.request(`/iam/users/${uuid(id)}/access-mail`, { signal }); }
    sendAccess(id: string, key: string): Promise<AccessMail> { return this.transport.request(`/iam/users/${uuid(id)}/access-mail`, { method: 'POST', idempotencyKey: key }); }
    /** Tous les rôles actifs, pour le choix à la création d'un compte (au-delà de 1 000 rôles, une erreur explicite plutôt qu'une liste incomplète). */
    async allActiveRoles(signal?: AbortSignal): Promise<Role[]> {
        const all: Role[] = [];
        for (let page = 0; page < 10; page++) {
            const result = await this.list<Role>('roles', { status: 'ACTIF', page, size: 100 }, signal);
            all.push(...result.items);
            if (!result.hasMore) return all;
        }
        throw new Error('Plus de 1 000 rôles actifs : chargement incomplet.');
    }
    /** Le catalogue des permissions avec, pour chacune, les rôles qui la détiennent (lecture seule, 100 par page) ; `search` filtre comme `permissions`. */
    async permissionAttributions(page = 0, signal?: AbortSignal, search = ''): Promise<Page<PermissionAttribution>> { return parsePage<PermissionAttribution>(await this.transport.request('/iam/permissions/attributions' + query({ page, size: 100, ...(search.trim() ? { q: search.trim() } : {}) }), { signal })); }
    /** Toutes les pages du catalogue avec leurs attributions (jamais un tableau sans borne : au-delà de 1 000 permissions, une erreur explicite). */
    async allPermissionAttributions(signal?: AbortSignal, search = ''): Promise<PermissionAttribution[]> {
        const all: PermissionAttribution[] = [];
        for (let page = 0; page < 10; page++) {
            const result = await this.permissionAttributions(page, signal, search);
            all.push(...result.items);
            if (!result.hasMore) return all;
        }
        throw new Error('Catalogue supérieur à 1 000 permissions : chargement incomplet.');
    }
    /** Les groupes d'utilisateurs visibles du compte ; `institutionId` restreint aux groupes de cette institution, `search` filtre par nom ou code. */
    async groups(params: { institutionId?: string | null; page?: number; size?: number; q?: string }, signal?: AbortSignal): Promise<Page<UserGroup>> { return parsePage<UserGroup>(await this.transport.request('/iam/groups' + query({ page: 0, size: 25, ...params }), { signal })); }
    /** Selectors load complete collections; large collections fail explicitly, never silently truncate. */
    private async groupPages(fetchPage: (page: number) => Promise<Page<UserGroup>>): Promise<UserGroup[]> {
        const all: UserGroup[] = [], seen = new Set<string>();
        for (let page = 0; page < 50; page++) {
            const result = await fetchPage(page);
            if (result.page !== page || (result.hasMore && result.items.length === 0)) throw new Error('Pagination des groupes incohérente.');
            for (const item of result.items) {
                if (seen.has(item.id)) throw new Error('Pagination des groupes incohérente.');
                seen.add(item.id); all.push(item);
            }
            if (!result.hasMore) return all;
        }
        throw new Error('Plus de 5 000 groupes : affinez le périmètre.');
    }
    allGroups(institutionId: string | null | undefined, signal?: AbortSignal): Promise<UserGroup[]> {
        return this.groupPages(page => this.groups({ institutionId, page, size: 100 }, signal));
    }
    allUserGroups(id: string, signal?: AbortSignal): Promise<UserGroup[]> {
        return this.groupPages(page => this.userGroups(id, signal, page));
    }
    async groupMembers(id: string, page = 0, signal?: AbortSignal): Promise<Page<GroupMember>> { return parseMemberPage(await this.transport.request(`/iam/groups/${uuid(id)}/members` + query({ page, size: 20 }), { signal })); }
    async userGroups(id: string, signal?: AbortSignal, page = 0): Promise<Page<UserGroup>> { return parsePage<UserGroup>(await this.transport.request(`/iam/users/${uuid(id)}/groups` + query({ page, size: 100 }), { signal })); }
    /** Les rôles types du serveur, avec ce qui est déjà installé. */
    async roleTemplates(signal?: AbortSignal): Promise<RoleTemplate[]> {
        return parseRoleTemplates(await this.transport.request('/iam/role-templates', { signal }));
    }
    /** Crée le rôle du modèle avec ses permissions (administrateur central) ; la clé rend l'essai rejouable. */
    installRoleTemplate(code: string, key: string): Promise<RolePermissions> {
        const path = '/iam/role-templates/' + encodeURIComponent(code) + '/install';
        return this.transport.request(path, { method: 'POST', idempotencyKey: key });
    }
    rolePermissions(id: string, signal?: AbortSignal): Promise<RolePermissions> { return this.transport.request(`/iam/roles/${uuid(id)}/permissions`, { signal }); }
    impact(id: string, signal?: AbortSignal): Promise<Impact> { return this.transport.request(`/iam/roles/${uuid(id)}/impact`, { signal }); }
    summary(id: string, signal?: AbortSignal): Promise<Summary> { return this.transport.request(`/iam/users/${uuid(id)}/access-summary`, { signal }); }
    departmentImpact(id: string, signal?: AbortSignal): Promise<DepartmentImpact> { return this.transport.request(`/iam/departments/${uuid(id)}/impact`, { signal }); }
    departmentSuccession(id: string, signal?: AbortSignal): Promise<DepartmentSuccession> {
        return this.transport.request(`/iam/departments/${uuid(id)}/succession`, { signal });
    }
    async assignments(id: string, page = 0, signal?: AbortSignal, size = 20): Promise<Page<Assignment>> {
        const path = `/iam/users/${uuid(id)}/role-assignments` + query({ page, size });
        return parsePage<Assignment>(await this.transport.request(path, { signal }));
    }
    /** Toutes les attributions d'une personne : sa fiche sépare celles en cours de celles qui ne le sont plus. */
    allAssignments(id: string, signal?: AbortSignal): Promise<Assignment[]> {
        return allPages(page => this.assignments(id, page, signal, IAM_PAGE_SIZE));
    }
    async delegations(id: string, page = 0, signal?: AbortSignal, size = 20): Promise<Page<Delegation>> {
        const path = `/iam/users/${uuid(id)}/delegations` + query({ page, size });
        return parsePage<Delegation>(await this.transport.request(path, { signal }));
    }
    allDelegations(id: string, signal?: AbortSignal): Promise<Delegation[]> {
        return allPages(page => this.delegations(id, page, signal, IAM_PAGE_SIZE));
    }
    async changes(roleId: string, page = 0, signal?: AbortSignal): Promise<Page<Change>> { return parsePage<Change>(await this.transport.request(`/iam/roles/${uuid(roleId)}/permission-changes` + query({ page, size: 20 }), { signal })); }
    change(id: string, signal?: AbortSignal): Promise<Change> { return this.transport.request(`/iam/permission-changes/${uuid(id)}`, { signal }); }
    command<T>(path: string, body: unknown, key: string, method: 'POST' | 'PUT' = 'POST'): Promise<T> { return this.transport.request('/iam' + path, { method, body, idempotencyKey: key }); }
    request<T>(path: string, options?: RequestOptions): Promise<T> { return this.transport.request('/iam' + path, options); }
}
