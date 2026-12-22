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
