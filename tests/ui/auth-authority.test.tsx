import { describe, expect, it } from 'vitest';
import { authorityAcceptable } from '../../src/auth/authority';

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
