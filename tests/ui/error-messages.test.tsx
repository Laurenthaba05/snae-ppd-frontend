// Ce qu'une personne lit quand quelque chose échoue : une phrase claire, quoi faire, et à part ce que l'assistance demandera.
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ApiError, HttpTransport } from '../../src/core/http';
import { describeError, errorText } from '../../src/core/errors';
import { ErrorNotice } from '../../src/ui/components';
import { UnseenErrors } from '../../src/ui/UnseenErrors';

afterEach(cleanup);

it('le message du serveur est dit tel quel ; le code et la référence restent repliés pour l’assistance', () => {
    render(<ErrorNotice error={new ApiError(422, 'IAM_ROLE_SCOPE_MISMATCH', 'Ce rôle ne convient pas à ce compte.', 'ref-42', { institutionId: 'Choisissez une institution.' })}/>);
    expect(screen.getByText('À corriger')).toBeTruthy();
    expect(screen.getByText('Ce rôle ne convient pas à ce compte.')).toBeTruthy();
    expect(screen.getByRole('listitem').textContent).toBe('Institution : Choisissez une institution.');
    const details = screen.getByText('Détails pour l’assistance').closest('details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('IAM_ROLE_SCOPE_MISMATCH');
    expect(details.textContent).toContain('ref-42');
});

it('chaque genre de refus dit quoi faire', () => {
    const of = (status: number, code = 'X') => describeError(new ApiError(status, code, 'Phrase.'));
    expect(of(403).advice).toMatch(/administrateur/);
    expect(of(404).advice).toMatch(/Actualisez/);
    expect(of(409, 'STALE_VERSION').advice).toMatch(/Actualisez/);
    expect(of(409, 'ACTIVE_LEGAL_HOLD').advice).toBeNull();
    expect(of(503).title).toBe('Service momentanément indisponible');
    expect(of(507).advice).toMatch(/serveur/);
    expect(describeError(new ApiError(500, 'INTERNAL_ERROR', 'Phrase.', null, {}, true)).advice).toMatch(/pas déjà été enregistrée/);
});

it('une faute de l’application ou un refus du navigateur ne montre jamais son texte anglais', () => {
    const broken = new TypeError("Cannot read properties of undefined (reading 'id')");
    expect(describeError(broken).message).toBe('L’application a rencontré une erreur inattendue.');
    expect(errorText(broken, 'Lecture du fichier impossible.')).toBe('Lecture du fichier impossible.');
    const denied = new DOMException('The request is not allowed', 'NotAllowedError');
    expect(describeError(denied).message).not.toMatch(/request/);
    expect(errorText(denied, 'Préparation impossible.')).toBe('Préparation impossible.');
    // une phrase écrite par l'application passe
    expect(errorText(new Error('Le fichier dépasse 500 lignes.'), 'x')).toBe('Le fichier dépasse 500 lignes.');
});

it('un service indisponible explique pourquoi ; une panne interne ne raconte rien', async () => {
    const failing = (status: number, code: string) => new HttpTransport('/api/v1', async () => 'token', () => {}, async () => new Response(JSON.stringify({ code, message: 'L’annuaire des identifiants ne répond pas.' }), { status }));
    await expect(failing(503, 'IDENTITY_PROVIDER_UNAVAILABLE').request('/x')).rejects.toMatchObject({ message: 'L’annuaire des identifiants ne répond pas.' });
    await expect(failing(500, 'INTERNAL_ERROR').request('/x')).rejects.toMatchObject({ message: 'Le service est momentanément indisponible.' });
    await expect(failing(503, 'HTTP_503').request('/x')).rejects.toMatchObject({ message: 'Le service est momentanément indisponible.' });
});

it('un échec qu’aucun écran n’a pris en charge se voit, et se ferme', () => {
    render(<UnseenErrors/>);
    const reject = (reason: unknown) => act(() => { window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason })); });
    reject(new DOMException('abandon', 'AbortError'));
    reject(new ApiError(401, 'SESSION_EXPIRED', 'Session expirée.'));
    expect(screen.queryByRole('alert')).toBeNull();
    reject(new ApiError(409, 'ACTIVE_LEGAL_HOLD', 'Un gel juridique protège cet élément.'));
    expect(screen.getByText('Un gel juridique protège cet élément.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer ce message' }));
    expect(screen.queryByText('Un gel juridique protège cet élément.')).toBeNull();
});
