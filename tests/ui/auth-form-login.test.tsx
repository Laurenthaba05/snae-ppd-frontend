import { beforeEach, describe, expect, it, vi } from 'vitest';

// Champs « adresse e-mail et mot de passe » avec un fournisseur OIDC (poste de développement) : le mot de passe s'échange contre un jeton, le jeton court se renouvelle sans redemander le
// mot de passe, la déconnexion révoque le jeton de rafraîchissement. Sans le réglage, seule la redirection existe.
const settings = vi.hoisted(() => ({ authMode: 'oidc', formLogin: true, authority: 'http://127.0.0.1:8280/realms/snae', clientId: 'snae-ppd-frontend', oidcScope: 'openid' }));
const manager = vi.hoisted(() => ({
    signinRedirect: vi.fn(), signinResourceOwnerCredentials: vi.fn(), signinSilent: vi.fn(), getUser: vi.fn(), revokeTokens: vi.fn(), removeUser: vi.fn()
}));
const metadata = vi.hoisted(() => ({ getRevocationEndpoint: vi.fn() }));
vi.mock('../../src/auth/config', () => ({ configIssue: () => null, config: settings }));
vi.mock('oidc-client-ts', () => ({
    UserManager: class { constructor() { return { ...manager, metadataService: metadata }; } },
    WebStorageStateStore: class {}, InMemoryWebStorage: class {}
}));
import { createAuthDriver } from '../../src/auth/driver';

const user = (token: string, seconds: number) => ({ access_token: token, refresh_token: 'rafraichissement', expires_in: seconds, expired: seconds <= 0 });

beforeEach(() => {
    settings.formLogin = true;
    for (const mock of Object.values(manager))
        mock.mockReset().mockResolvedValue(undefined);
    metadata.getRevocationEndpoint.mockReset().mockResolvedValue('http://127.0.0.1:8280/realms/snae/protocol/openid-connect/revoke');
});

describe('connexion par les champs de la page', () => {
    it('échange l’adresse normalisée et le mot de passe exact, sans redirection', async () => {
        const driver = await createAuthDriver();
        await driver.signIn(' Agent@Exemple.Test ', ' mot de passe ');
        expect(manager.signinResourceOwnerCredentials).toHaveBeenCalledWith({ username: 'agent@exemple.test', password: ' mot de passe ', skipUserInfo: true });
        expect(manager.signinRedirect).not.toHaveBeenCalled();
    });

    it('dit « incorrect » ou « inaccessible » sans montrer le message du fournisseur', async () => {
        const driver = await createAuthDriver();
        manager.signinResourceOwnerCredentials.mockRejectedValueOnce({ error: 'invalid_grant', error_description: 'detail prive' });
        await expect(driver.signIn('a@exemple.test', 'faux')).rejects.toThrow('Adresse e-mail ou mot de passe incorrect');
        manager.signinResourceOwnerCredentials.mockRejectedValueOnce(new TypeError('detail prive'));
        await expect(driver.signIn('a@exemple.test', 'x')).rejects.toThrow('temporairement inaccessible');
        manager.signinResourceOwnerCredentials.mockRejectedValueOnce({ error: 'unauthorized_client', error_description: 'detail prive' });
        await expect(driver.signIn('a@exemple.test', 'x')).rejects.toThrow('configuration');
    });

    it('un mot de passe juste mais provisoire est dit comme tel, et le changement se fait sur la page du fournisseur', async () => {
        const driver = await createAuthDriver();
        manager.signinResourceOwnerCredentials.mockRejectedValueOnce({ error: 'invalid_grant', error_description: 'Account is not fully set up' });
        await expect(driver.signIn('a@exemple.test', 'provisoire')).rejects.toThrow('provisoire');
        manager.signinResourceOwnerCredentials.mockRejectedValueOnce({ error: 'invalid_grant', error_description: 'Invalid user credentials' });
        await expect(driver.signIn('a@exemple.test', 'faux')).rejects.toThrow('Adresse e-mail ou mot de passe incorrect');
        await driver.changeProvisionalPassword!(' Agent@Exemple.Test ', 'fr');
        expect(manager.signinRedirect).toHaveBeenCalledWith({ login_hint: 'agent@exemple.test', prompt: 'login', ui_locales: 'fr' });
    });

    it('garde un jeton encore valable sans le renouveler', async () => {
        manager.getUser.mockResolvedValue(user('actuel', 600));
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('actuel');
        expect(manager.signinSilent).not.toHaveBeenCalled();
    });

    it('renouvelle une seule fois le jeton proche de sa fin, même pour des lectures simultanées', async () => {
        let current = user('ancien', 30);
        manager.getUser.mockImplementation(async () => current);
        manager.signinSilent.mockImplementation(async () => { current = user('nouveau', 900); });
        const driver = await createAuthDriver();
        expect(await Promise.all([driver.accessToken(), driver.accessToken(), driver.accessToken()])).toEqual(['nouveau', 'nouveau', 'nouveau']);
        expect(manager.signinSilent).toHaveBeenCalledTimes(1);
    });

    it('un renouvellement refusé garde le jeton tant qu’il vaut, puis n’en rend plus', async () => {
        manager.signinSilent.mockRejectedValue(new Error('session fermée'));
        manager.getUser.mockResolvedValue(user('encore', 30));
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('encore');
        manager.getUser.mockResolvedValue(user('fini', 0));
        expect(await driver.accessToken()).toBeNull();
    });

    it('la déconnexion révoque le jeton de rafraîchissement puis oublie la session, même si la révocation échoue', async () => {
        manager.getUser.mockResolvedValue(user('actuel', 600));
        const driver = await createAuthDriver();
        await driver.signOut();
        expect(manager.revokeTokens).toHaveBeenCalledWith(['refresh_token']);
        expect(manager.removeUser).toHaveBeenCalledTimes(1);
        manager.revokeTokens.mockRejectedValueOnce(new Error('réseau'));
        await expect(driver.signOut()).rejects.toThrow('Déconnexion distante non confirmée');
        expect(manager.removeUser).toHaveBeenCalledTimes(2);
    });

    it('sans le réglage : redirection seule, aucun mot de passe transmis (le renouvellement est testé à part)', async () => {
        settings.formLogin = false;
        const driver = await createAuthDriver();
        await driver.signIn('a@exemple.test', 'secret');
        expect(manager.signinRedirect).toHaveBeenCalledWith();
        expect(manager.signinResourceOwnerCredentials).not.toHaveBeenCalled();
    });
});
