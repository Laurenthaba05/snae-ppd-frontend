/**
 * La page « Mot de passe oublié » d'un royaume Keycloak (adresse de la forme …/realms/nom), ou `null` pour un autre fournisseur : il n'existe pas d'adresse standard.
 */
export function passwordRecoveryUrl(authority: string, clientId: string): string | null {
    if (!clientId || !/\/realms\/[^/?#]+\/?$/.test(authority))
        return null;
    return authority.replace(/\/$/, '') + '/login-actions/reset-credentials?client_id=' + encodeURIComponent(clientId);
}
/**
 * Les champs « adresse e-mail et mot de passe » sur la page d’accueil, avec un fournisseur OIDC (échange du mot de passe contre un jeton) : l’application voit alors le mot de passe, ce que
 * la norme OAuth déconseille et qui exclut la double authentification. Admis seulement sur le poste de développement : réglage demandé (`VITE_OIDC_FORM_LOGIN=true`), serveur de
 * développement ET fournisseur sur cette machine. Une construction de production ignore le réglage et garde la redirection.
 */
export function formLoginAllowed(flag: string | undefined, authMode: string | undefined, authority: string, development: boolean): boolean {
    if (flag !== 'true' || authMode !== 'oidc' || !development || !authorityAcceptable(authority, development))
        return false;
    return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(authority).hostname);
}
/**
 * Une adresse de fournisseur d’identité acceptable : HTTPS sans identifiants. HTTP n’est admis que vers cette machine (127.0.0.1, localhost) ET en développement : c’est le fournisseur
 * local de développement (Keycloak du docker-compose), qui n’a pas de certificat. Une construction de production le refuse toujours.
 */
export function authorityAcceptable(value: string, development: boolean): boolean {
    try {
        const u = new URL(value);
        if (u.username || u.password)
            return false;
        if (u.protocol === 'https:')
            return true;
        return development && u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
    }
    catch {
        return false;
    }
}
