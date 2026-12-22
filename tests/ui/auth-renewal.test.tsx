import { beforeEach, describe, expect, it, vi } from 'vitest';

// Connexion par redirection (fournisseur institutionnel) : le jeton d'accès est court. Quand le fournisseur a délivré un jeton de rafraîchissement, il est renouvelé avant sa fin, sans
// que la personne se reconnecte ; sans jeton de rafraîchissement, rien n'est tenté et l'expiration reste une expiration.
const settings = vi.hoisted(() => ({ authMode: 'oidc', formLogin: false, authority: 'https://identite.exemple.test/realm', clientId: 'snae-ppd-frontend', oidcScope: 'openid' }));
const manager = vi.hoisted(() => ({
    signinRedirect: vi.fn(), signinSilent: vi.fn(), getUser: vi.fn(), revokeTokens: vi.fn(), removeUser: vi.fn()
}));
const metadata = vi.hoisted(() => ({ getRevocationEndpoint: vi.fn() }));
vi.mock('../../src/auth/config', () => ({ configIssue: () => null, config: settings }));
vi.mock('oidc-client-ts', () => ({
    UserManager: class { constructor() { return { ...manager, metadataService: metadata }; } },
    WebStorageStateStore: class {}, InMemoryWebStorage: class {}
}));
import { createAuthDriver, RENEW_MARGIN_SECONDS } from '../../src/auth/driver';

const user = (token: string, seconds: number, refresh: string | null = 'rafraichissement') =>
    ({ access_token: token, refresh_token: refresh, expires_in: seconds, expired: seconds <= 0 });

beforeEach(() => {
    settings.formLogin = false;
    for (const mock of Object.values(manager))
        mock.mockReset().mockResolvedValue(undefined);
    metadata.getRevocationEndpoint.mockReset().mockResolvedValue('https://identite.exemple.test/realm/revoke');
});

describe('renouvellement de la session avec la connexion par redirection', () => {
    it('renouvelle avec le jeton de rafraîchissement dès que la fin approche, une seule fois pour des lectures simultanées', async () => {
        let current = user('ancien', RENEW_MARGIN_SECONDS - 1);
        manager.getUser.mockImplementation(async () => current);
        manager.signinSilent.mockImplementation(async () => { current = user('nouveau', 900); });
        const driver = await createAuthDriver();
        expect(await Promise.all([driver.accessToken(), driver.accessToken(), driver.accessToken()])).toEqual(['nouveau', 'nouveau', 'nouveau']);
        expect(manager.signinSilent).toHaveBeenCalledTimes(1);
    });

    it('un jeton déjà expiré (poste resté en veille) est renouvelé tant que le fournisseur accepte le jeton de rafraîchissement', async () => {
        let current = user('expire', -120);
        manager.getUser.mockImplementation(async () => current);
        manager.signinSilent.mockImplementation(async () => { current = user('nouveau', 900); });
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('nouveau');
    });

    it('garde un jeton encore valable sans le renouveler', async () => {
        manager.getUser.mockResolvedValue(user('actuel', RENEW_MARGIN_SECONDS + 240));
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('actuel');
        expect(manager.signinSilent).not.toHaveBeenCalled();
    });

    it('sans jeton de rafraîchissement : aucune tentative, le jeton sert jusqu’à sa fin puis la session est dite expirée', async () => {
        manager.getUser.mockResolvedValue(user('court', 30, null));
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('court');
        manager.getUser.mockResolvedValue(user('fini', 0, null));
        expect(await driver.accessToken()).toBeNull();
        expect(manager.signinSilent).not.toHaveBeenCalled();
    });

    it('un renouvellement refusé (session fermée chez le fournisseur) rend « expirée », jamais un ancien jeton', async () => {
        manager.signinSilent.mockRejectedValue(new Error('invalid_grant'));
        manager.getUser.mockResolvedValue(user('expire', -5));
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBeNull();
        expect(manager.signinSilent).toHaveBeenCalledTimes(1);
    });

    it('après un refus, la lecture suivante peut retenter (réseau revenu)', async () => {
        let current = user('proche', 20);
        manager.getUser.mockImplementation(async () => current);
        manager.signinSilent.mockImplementationOnce(async () => { throw new TypeError('réseau'); });
        const driver = await createAuthDriver();
        expect(await driver.accessToken()).toBe('proche');
        manager.signinSilent.mockImplementation(async () => { current = user('nouveau', 900); });
        expect(await driver.accessToken()).toBe('nouveau');
    });
});

describe('déconnexion avec la connexion par redirection', () => {
    it('révoque le jeton de rafraîchissement quand le fournisseur sait le faire, puis oublie la session', async () => {
        manager.getUser.mockResolvedValue(user('actuel', 600));
        const driver = await createAuthDriver();
        await driver.signOut();
        expect(manager.revokeTokens).toHaveBeenCalledWith(['refresh_token']);
        expect(manager.removeUser).toHaveBeenCalledTimes(1);
    });

    it('un fournisseur sans point de révocation : rien n’est tenté, pas de message d’échec, la session locale est oubliée', async () => {
        metadata.getRevocationEndpoint.mockResolvedValue(undefined);
        manager.getUser.mockResolvedValue(user('actuel', 600));
        const driver = await createAuthDriver();
        await driver.signOut();
        expect(manager.revokeTokens).not.toHaveBeenCalled();
        expect(manager.removeUser).toHaveBeenCalledTimes(1);
    });

    it('sans jeton de rafraîchissement : rien à révoquer', async () => {
        manager.getUser.mockResolvedValue(user('actuel', 600, null));
        const driver = await createAuthDriver();
        await driver.signOut();
        expect(manager.revokeTokens).not.toHaveBeenCalled();
        expect(metadata.getRevocationEndpoint).not.toHaveBeenCalled();
        expect(manager.removeUser).toHaveBeenCalledTimes(1);
    });

    it('une révocation qui échoue est dite, et la session locale est quand même oubliée', async () => {
        manager.getUser.mockResolvedValue(user('actuel', 600));
        manager.revokeTokens.mockRejectedValueOnce(new Error('réseau'));
        const driver = await createAuthDriver();
        await expect(driver.signOut()).rejects.toThrow('Déconnexion distante non confirmée');
        expect(manager.removeUser).toHaveBeenCalledTimes(1);
    });
});
