import { afterEach, expect, it, vi } from 'vitest';
import { ScannerClient, requestPairingMail } from '../../src/api/acquisition';
const token = 'test-only-'.padEnd(43, 'x');
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
it('refuse une adresse distante, les identifiants URL et les chemins arbitraires', async () => {
    for (const url of ['https://example.com:8765', 'https://user:pass@127.0.0.1:8765', 'https://127.0.0.1:8765/path', 'https://127.0.0.1:8765/?x=1']) expect(() => new ScannerClient(url, token)).toThrow();
    const client = new ScannerClient('https://127.0.0.1:8765', token);
    await expect(client.request('/files')).rejects.toThrow('Chemin');
    expect(() => new ScannerClient('https://127.0.0.1:8765', 'JWT')).toThrow('jumelage');
});
it('envoie uniquement le code de jumelage sans cookies ni référent', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) }); vi.stubGlobal('fetch', fetcher);
    await new ScannerClient('https://127.0.0.1:8765', token).request('/scans');
    expect(fetcher).toHaveBeenCalledWith('https://127.0.0.1:8765/scans', expect.objectContaining({ credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + token } }));
});
it('traduit les erreurs de jumelage et de pilote', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'SCANNER_DRIVER_ERROR' }) }));
    await expect(new ScannerClient('https://127.0.0.1:8765', token).request('/health')).rejects.toThrow('papier');
});
it('rejette un faux PDF et accepte le contenu PDF', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['html'], { type: 'application/pdf' }) }).mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['%PDF-1.7\n'], { type: 'application/pdf' }) }); vi.stubGlobal('fetch', fetcher);
    const client = new ScannerClient('https://127.0.0.1:8765', token);
    const path = '/scans/00000000-0000-4000-8000-000000000001/content';
    await expect(client.request(path, undefined, 'GET', true)).rejects.toThrow('PDF valide');
    expect((await client.request<Blob>(path, undefined, 'GET', true)).size).toBe(9);
});
it('interrompt une requête et traduit un délai dépassé sans relancer le POST', async () => {
    vi.useFakeTimers(); const fetcher = vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => { init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))); })); vi.stubGlobal('fetch', fetcher);
    const request = new ScannerClient('https://127.0.0.1:8765', token).request('/scans', {}, 'POST');
    const assertion = expect(request).rejects.toThrow('Actualisez les scans'); await vi.advanceTimersByTimeAsync(20001); await assertion; expect(fetcher).toHaveBeenCalledTimes(1);
});
it('lit la liste des scanners vus par le connecteur, avec le seul code de jumelage, et refuse les chemins voisins', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ABSENT', items: [], checkedAt: null }) }); vi.stubGlobal('fetch', fetcher);
    const client = new ScannerClient('https://127.0.0.1:8765', token);
    expect(await client.request('/devices')).toEqual({ status: 'ABSENT', items: [], checkedAt: null });
    expect(fetcher).toHaveBeenCalledWith('https://127.0.0.1:8765/devices', expect.objectContaining({ credentials: 'omit', headers: { Authorization: 'Bearer ' + token } }));
    for (const path of ['/devices/1', '/device', '/devices?x=1', '/devices/']) await expect(client.request(path)).rejects.toThrow('Chemin');
});

it('demande le code par e-mail sans code de jumelage ni cookies, vers le seul connecteur local', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ sent: true }) }); vi.stubGlobal('fetch', fetcher);
    expect(await requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).toBe('remote');
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://127.0.0.1:8765/pairing/mail');
    expect(init).toMatchObject({ method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'agent@snae.example' }) });
    for (const base of ['https://example.com:8765', 'https://user:pass@127.0.0.1:8765', 'https://127.0.0.1:8765/path', 'https://127.0.0.1']) {
        await expect(requestPairingMail(base, 'agent@snae.example')).rejects.toThrow();
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
});
it('traduit les réponses du connecteur sur l’envoi du code, y compris un code inconnu', async () => {
    const answers: Array<[string, string]> = [['PAIRING_MAIL_DISABLED', 'pas activé'], ['PAIRING_MAIL_RATE_LIMITED', 'Patientez une minute'],
        ['TOKEN_EXPIRED', 'a expiré'], ['PAIRING_MAIL_FAILED', 'pas pu envoyer'], ['AUTRE_CODE', 'Connecteur : AUTRE_CODE']];
    for (const [error, message] of answers) {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error }) }));
        await expect(requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).rejects.toThrow(message);
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => { throw new Error('pas du json'); } }));
    await expect(requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).rejects.toThrow('Connecteur : CONNECTOR_ERROR');
});
it('un connecteur arrêté, trop lent ou une annulation de l’écran sont distingués pour l’envoi du code', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).rejects.toThrow('Connecteur inaccessible');
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })));
    const slow = expect(requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).rejects.toThrow('pas répondu à temps');
    await vi.advanceTimersByTimeAsync(25001); await slow;
    const leaving = new AbortController();
    const cancelled = expect(requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example', leaving.signal)).rejects.toThrow('aborted');
    leaving.abort(); await cancelled;
});
it('dit où est allé le courriel du code : local seulement si le connecteur le dit', async () => {
    const answer = (json: () => Promise<unknown>) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
    answer(async () => ({ sent: true, delivery: 'local' }));
    expect(await requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).toBe('local');
    for (const body of [{ sent: true, delivery: 'remote' }, { sent: true }, { sent: true, delivery: 'LOCAL' }, { sent: true, delivery: 1 }, null]) {
        answer(async () => body);
        expect(await requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).toBe('remote');
    }
    answer(async () => { throw new Error('pas du json'); });
    expect(await requestPairingMail('https://127.0.0.1:8765', 'agent@snae.example')).toBe('remote');
});
