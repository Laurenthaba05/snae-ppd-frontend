import { domainLabel } from './permissionGroups.js';
import type { Permission } from './types.js';

/** Un rôle type du serveur : un métier, sa portée, ses permissions, et s'il existe déjà comme rôle. */
export interface RoleTemplate {
    code: string;
    name: string;
    description: string;
    scope: 'NATIONAL' | 'INSTITUTION' | 'DEPARTEMENT';
    permissions: string[];
    installed: boolean;
    roleId: string | null;
    /** Permissions du modèle que ce serveur ne connaît pas : l'installation y serait refusée. */
    missingPermissions: string[];
}

export const TEMPLATE_SCOPES: Record<string, string> = {
    NATIONAL: 'Portée nationale', INSTITUTION: 'Portée institution', DEPARTEMENT: 'Portée département'
};

const SCOPES = Object.keys(TEMPLATE_SCOPES);

function texts(value: unknown, what: string): string[] {
    if (!Array.isArray(value) || value.some(item => typeof item !== 'string'))
        throw new Error(`Réponse des rôles types invalide : ${what}.`);
    return value as string[];
}

/** Relit la réponse du serveur : une forme inattendue est une erreur dite, pas un écran à moitié vide. */
export function parseRoleTemplates(data: unknown): RoleTemplate[] {
    if (!Array.isArray(data)) throw new Error('Réponse des rôles types invalide.');
    return data.map((raw: Record<string, unknown>) => {
        if (typeof raw?.code !== 'string' || typeof raw.name !== 'string' || typeof raw.description !== 'string'
            || typeof raw.scope !== 'string' || !SCOPES.includes(raw.scope) || typeof raw.installed !== 'boolean')
            throw new Error(`Réponse des rôles types invalide : ${String(raw?.code)}.`);
        return {
            code: raw.code, name: raw.name, description: raw.description, scope: raw.scope as RoleTemplate['scope'],
            permissions: texts(raw.permissions, 'permissions'), installed: raw.installed,
            roleId: typeof raw.roleId === 'string' ? raw.roleId : null,
            missingPermissions: texts(raw.missingPermissions ?? [], 'manquantes')
        };
    });
}

export function installedCount(list: RoleTemplate[]): number { return list.filter(item => item.installed).length; }

/** Le résumé du repli : combien de modèles sont déjà des rôles. */
export function installedLine(list: RoleTemplate[]): string {
    return list.length === 0 ? '' : `${installedCount(list)} sur ${list.length} installés`;
}

/** Une permission d'un rôle type, dite en une phrase (le code ne sert que si le catalogue ne la décrit pas). */
export interface PermissionLine { code: string; text: string }
export interface PermissionDomain { label: string; lines: PermissionLine[] }

const byFrench = (a: string, b: string): number => a.localeCompare(b, 'fr');

/**
 * Les permissions d'un rôle type rangées par domaine, chacune avec sa description du catalogue ; un droit que le catalogue
 * ne connaît pas (ou ne décrit pas) garde son code, et va avec les « Autres droits », en dernier.
 */
export function describePermissions(
    codes: readonly string[], catalog: ReadonlyArray<Pick<Permission, 'code' | 'description' | 'domain'>>
): PermissionDomain[] {
    const known = new Map(catalog.map(permission => [permission.code, permission]));
    const groups = new Map<string, PermissionLine[]>();
    for (const code of codes) {
        const permission = known.get(code);
        const label = permission ? domainLabel(permission.domain) : 'Autres droits';
        const lines = groups.get(label) ?? [];
        lines.push({ code, text: permission?.description?.trim() || code });
        groups.set(label, lines);
    }
    const last = (label: string) => label === 'Autres droits' ? 1 : 0;
    return [...groups].map(([label, lines]) => ({ label, lines: [...lines].sort((a, b) => byFrench(a.text, b.text)) }))
        .sort((a, b) => last(a.label) - last(b.label) || byFrench(a.label, b.label));
}
