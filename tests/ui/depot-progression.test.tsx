import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Un gros fichier audio ou vidéo peut mettre des heures : on voit la part envoyée, on peut interrompre, puis on sait que le serveur contrôle.
const session = vi.hoisted(() => ({ records: { uploadContent: vi.fn(), ingestion: vi.fn() } }));
vi.mock('../../src/auth/session', () => ({ useSession: () => session }));
import { UploadDialog } from '../../src/ui/RecordFiles';

const file = new File(['0123456789'], 'entretien.mp4', { type: 'video/mp4' });
beforeEach(() => vi.resetAllMocks());

function start() {
    let progress!: (sent: number, total: number) => void, finish!: (value: unknown) => void, signal!: AbortSignal;
    session.records.uploadContent.mockImplementation((_v, _f, _r, _k, s: AbortSignal, p: typeof progress) => {
        signal = s; progress = p;
        return new Promise((resolve, reject) => { finish = resolve; s.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))); });
    });
    render(<UploadDialog versionId="v1" initialFile={file} onClose={() => {}} onSuccess={() => {}}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Téléverser' }));
    return { progress: (sent: number) => act(() => progress(sent, file.size)), finish: (v: unknown) => act(async () => finish(v)), signal: () => signal };
}
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

it('montre la part envoyée, puis le contrôle par le serveur, et prévient avant de quitter la page', async () => {
    const upload = start();
    upload.progress(4);
    expect((screen.getByRole('progressbar', { name: 'Envoi du fichier' }) as HTMLProgressElement).value).toBe(4);
    expect(screen.getByText('40 %')).toBeTruthy();
    expect(leaving()).toBe(true);
    upload.progress(10);
    expect(screen.getByRole('status').textContent).toContain('Contrôle antivirus et enregistrement en cours');
    expect(screen.queryByRole('button', { name: 'Interrompre l’envoi' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Annuler' }) as HTMLButtonElement).disabled).toBe(true);
    await upload.finish({ id: 'r1', status: 'COMPLETED', filename: file.name, size: file.size });
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(leaving()).toBe(false);
});

it('interrompre arrête l’envoi, le dit, et permet de recommencer avec la même clé', async () => {
    const upload = start();
    upload.progress(4);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Interrompre l’envoi' })); });
    expect(upload.signal().aborted).toBe(true);
    expect(screen.getByText('Envoi interrompu : le fichier n’a pas été enregistré.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Téléverser' }));
    expect(session.records.uploadContent.mock.calls[1]!.slice(0, 4)).toEqual(session.records.uploadContent.mock.calls[0]!.slice(0, 4));
});
