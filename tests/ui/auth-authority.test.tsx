import { describe, expect, it } from 'vitest';
import { authorityAcceptable, formLoginAllowed, passwordRecoveryUrl } from '../../src/auth/authority';

// L’adresse du fournisseur d’identité : HTTPS, sauf HTTP vers cette machine en développement (le Keycloak local n’a pas de certificat).
describe('adresse du fournisseur d’identité', () => {
  it('accepte HTTPS sans identifiants, en développement comme en production', () => {
    expect(authorityAcceptable('https://idp.exemple.gn/realms/snae', false)).toBe(true);
    expect(authorityAcceptable('https://idp.exemple.gn/realms/snae', true)).toBe(true);
  });

  it('accepte HTTP vers 127.0.0.1, localhost ou [::1] seulement en développement', () => {
    for (const host of ['127.0.0.1:8280', 'localhost:8280', '[::1]:8280']) {
      expect(authorityAcceptable(`http://${host}/realms/snae`, true)).toBe(true);
      expect(authorityAcceptable(`http://${host}/realms/snae`, false)).toBe(false);
    }
  });

  it('refuse HTTP vers toute autre machine, même en développement', () => {
    expect(authorityAcceptable('http://idp.exemple.gn/realms/snae', true)).toBe(false);
    expect(authorityAcceptable('http://127.0.0.1.exemple.gn/realms/snae', true)).toBe(false);
    expect(authorityAcceptable('http://192.168.1.20:8280/realms/snae', true)).toBe(false);
  });

  it('refuse les identifiants dans l’adresse, une adresse vide ou un autre protocole', () => {
    expect(authorityAcceptable('https://u:p@idp.exemple.gn/', true)).toBe(false);
    expect(authorityAcceptable('http://u@127.0.0.1:8280/', true)).toBe(false);
    expect(authorityAcceptable('', true)).toBe(false);
    expect(authorityAcceptable('pas une adresse', true)).toBe(false);
    expect(authorityAcceptable('ftp://127.0.0.1/', true)).toBe(false);
  });
});

// Les champs e-mail et mot de passe sur la page d’accueil : le poste de développement seulement.
describe('champs de connexion sur la page', () => {
  const local = 'http://127.0.0.1:8280/realms/snae';
  it('admis seulement si demandé, en développement, avec un fournisseur OIDC sur cette machine', () => {
    expect(formLoginAllowed('true', 'oidc', local, true)).toBe(true);
    expect(formLoginAllowed('true', 'oidc', 'http://localhost:8280/realms/snae', true)).toBe(true);
  });

  it('refusé en production, sans le réglage, ou vers une autre machine même en HTTPS', () => {
    expect(formLoginAllowed('true', 'oidc', local, false)).toBe(false);
    expect(formLoginAllowed('true', 'oidc', 'https://127.0.0.1/realms/snae', false)).toBe(false);
    expect(formLoginAllowed(undefined, 'oidc', local, true)).toBe(false);
    expect(formLoginAllowed('1', 'oidc', local, true)).toBe(false);
    expect(formLoginAllowed('true', 'supabase', local, true)).toBe(false);
    expect(formLoginAllowed('true', 'oidc', 'https://idp.exemple.gn/realms/snae', true)).toBe(false);
    expect(formLoginAllowed('true', 'oidc', 'http://127.0.0.1.exemple.gn/', true)).toBe(false);
    expect(formLoginAllowed('true', 'oidc', '', true)).toBe(false);
  });
});

describe('page « mot de passe oublié »', () => {
  it('est celle du royaume Keycloak, et aucune adresse n’est inventée pour un autre fournisseur', () => {
    expect(passwordRecoveryUrl('http://127.0.0.1:8280/realms/snae', 'snae-ppd-frontend')).toBe('http://127.0.0.1:8280/realms/snae/login-actions/reset-credentials?client_id=snae-ppd-frontend');
    expect(passwordRecoveryUrl('http://127.0.0.1:8280/realms/snae/', 'a b')).toBe('http://127.0.0.1:8280/realms/snae/login-actions/reset-credentials?client_id=a%20b');
    expect(passwordRecoveryUrl('https://login.exemple.gn/tenant/v2.0', 'client')).toBeNull();
    expect(passwordRecoveryUrl('', 'client')).toBeNull();
    expect(passwordRecoveryUrl('http://127.0.0.1:8280/realms/snae', '')).toBeNull();
  });
});
