/** Le mot de passe est juste mais provisoire : le fournisseur ne délivre aucun jeton tant que la personne ne l'a pas changé sur sa page. */
export class PasswordChangeRequired extends Error {
    constructor() { super('Votre mot de passe est provisoire : choisissez-en un nouveau avant de continuer.'); this.name = 'PasswordChangeRequired'; }
}
/** Never display provider internals, tokens or account-enumeration details. */
export function signInError(error: unknown): Error {
    const value = error && typeof error === 'object' ? error as { code?: unknown; status?: unknown; name?: unknown; error?: unknown; error_description?: unknown } : {};
    // Un fournisseur OIDC répond par un code OAuth (`error`) à l'échange du mot de passe contre un jeton.
    const oauth = typeof value.error === 'string' ? value.error : '';
    const code = typeof value.code === 'string' ? value.code : '';
    const status = typeof value.status === 'number' ? value.status : 0;
    // Réponse de Keycloak à un mot de passe juste quand une action est exigée du compte (changement à la première connexion).
    if (oauth === 'invalid_grant' && value.error_description === 'Account is not fully set up') return new PasswordChangeRequired();
    if (code === 'invalid_credentials' || oauth === 'invalid_grant' || status === 400 && !code) return new Error('Adresse e-mail ou mot de passe incorrect. Saisissez le mot de passe de ce compte SNAE-PPD, puis réessayez.');
    if (code === 'email_not_confirmed') return new Error('La confirmation de votre adresse e-mail est nécessaire avant la connexion.');
    if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') return new Error('Trop de tentatives de connexion. Patientez quelques minutes avant de réessayer.');
    if (status >= 500 || value.name === 'AuthRetryableFetchError' || error instanceof TypeError) return new Error('Le service d’authentification est temporairement inaccessible. Vérifiez votre connexion réseau, puis réessayez.');
    if (code === 'user_banned') return new Error('La connexion à ce compte est suspendue. Contactez votre administrateur.');
    if (status === 401 || code === 'bad_jwt' || oauth === 'invalid_client' || oauth === 'unauthorized_client') return new Error('La configuration du fournisseur d’identité a été refusée. Contactez votre administrateur.');
    return new Error('Connexion non aboutie. Réessayez ou utilisez l’assistance de connexion.');
}
export function normalizeLoginEmail(email: string): string { return email.trim().toLowerCase(); }
