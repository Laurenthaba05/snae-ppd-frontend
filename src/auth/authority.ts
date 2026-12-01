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
