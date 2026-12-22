import { normalizeLoginEmail, signInError } from '../core/authErrors';
import { config, configIssue } from './config';
export interface AuthDriver {
    initialize(): Promise<boolean>;
    signIn(email?: string, password?: string): Promise<void>;
    /** Mot de passe provisoire : la page du fournisseur le redemande puis fait choisir le nouveau. */
    changeProvisionalPassword?(email: string, locale: string): Promise<void>;
    signOut(): Promise<void>;
    accessToken(): Promise<string | null>;
    subscribe(listener: () => void): () => void;
}
/** Secondes avant la fin du jeton d'accès à partir desquelles on le renouvelle. */
export const RENEW_MARGIN_SECONDS = 60;
export async function createAuthDriver(): Promise<AuthDriver> {
    const issue = configIssue();
    if (issue)
        throw new Error(issue);
    if (config.authMode === 'supabase') {
        const { createClient } = await import('@supabase/supabase-js');
        const client = createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' } });
        return {
            async initialize() { return !!(await client.auth.getSession()).data.session; },
            async signIn(email, password) {
                const { error } = await client.auth.signInWithPassword({ email: normalizeLoginEmail(email ?? ''), password: password ?? '' });
                if (error)
                    throw signInError(error);
            },
            async signOut() {
                const { error } = await client.auth.signOut({ scope: 'local' });
                if (error)
                    throw new Error('Déconnexion distante non confirmée. Fermez cet onglet.');
            },
            async accessToken() {
                const { data, error } = await client.auth.getSession();
                if (error || !data.session || (data.session.expires_at ?? 0) * 1000 <= Date.now())
                    return null;
                return data.session.access_token;
            },
            subscribe(listener) { const { data } = client.auth.onAuthStateChange(() => { setTimeout(listener, 0); }); return () => data.subscription.unsubscribe(); }
        };
    }
    if (config.authMode === 'oidc') {
        const { UserManager, WebStorageStateStore, InMemoryWebStorage } = await import('oidc-client-ts');
        const manager = new UserManager({ authority: config.authority, client_id: config.clientId, redirect_uri: location.origin + '/auth/callback', post_logout_redirect_uri: location.origin + '/connexion', response_type: 'code', scope: config.oidcScope, loadUserInfo: false, automaticSilentRenew: false,
            userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }), stateStore: new WebStorageStateStore({ store: sessionStorage, prefix: 'snae.oidc.transaction.' }), staleStateAgeInSeconds: 600 });
        // Le jeton d'accès est court (quelques minutes) : si le fournisseur a délivré un jeton de rafraîchissement, on le renouvelle avant
        // sa fin sans rien redemander à la personne. Sans jeton de rafraîchissement, on ne tente rien : à l'expiration, il faut se
        // reconnecter. Le renouvellement est à la demande (à chaque lecture du jeton), un seul à la fois.
        let renewal: Promise<unknown> | null = null;
        const currentUser = async () => {
            const user = await manager.getUser();
            if (!user?.refresh_token || (user.expires_in ?? 0) > RENEW_MARGIN_SECONDS)
                return user;
            renewal ??= manager.signinSilent().catch(() => null).finally(() => { renewal = null; });
            await renewal;
            return manager.getUser();
        };
        return {
            async initialize() {
                await manager.clearStaleState();
                if (location.pathname === '/auth/callback') {
                    const callback = location.href;
                    try {
                        await manager.signinRedirectCallback(callback);
                    }
                    finally {
                        history.replaceState(null, '', '/connexion');
                    }
                }
                const user = await manager.getUser();
                return !!user && !user.expired;
            },
            async signIn(email, password) {
                if (!config.formLogin) {
                    await manager.signinRedirect();
                    return;
                }
                try {
                    await manager.signinResourceOwnerCredentials({ username: normalizeLoginEmail(email ?? ''), password: password ?? '', skipUserInfo: true });
                }
                catch (e) {
                    throw signInError(e);
                }
            },
            async changeProvisionalPassword(email, locale) {
                // « prompt: login » : jamais de reprise silencieuse d'une session déjà ouverte pour un autre compte dans ce navigateur.
                await manager.signinRedirect({ login_hint: normalizeLoginEmail(email), prompt: 'login', ui_locales: locale });
            },
            async signOut() {
                try {
                    // Un jeton de rafraîchissement vit plus longtemps que l'onglet : on le révoque si le fournisseur sait le faire.
                    const held = (await manager.getUser())?.refresh_token;
                    if (held && await manager.metadataService.getRevocationEndpoint())
                        await manager.revokeTokens(['refresh_token']);
                }
                catch {
                    throw new Error('Déconnexion distante non confirmée. Fermez cet onglet.');
                }
                finally {
                    await manager.removeUser();
                }
            },
            async accessToken() { const user = await currentUser(); return user && !user.expired ? user.access_token : null; },
            subscribe(listener) { manager.events.addUserLoaded(listener); manager.events.addUserUnloaded(listener); manager.events.addAccessTokenExpired(listener); return () => { manager.events.removeUserLoaded(listener); manager.events.removeUserUnloaded(listener); manager.events.removeAccessTokenExpired(listener); }; }
        };
    }
    throw new Error('Authentification non configurée.');
}
