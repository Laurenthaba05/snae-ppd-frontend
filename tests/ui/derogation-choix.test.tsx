import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Enregistrer une communication : la dérogation se choisit parmi les demandes autorisées du bénéficiaire, jamais par un identifiant recopié.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const DOC = '22222222-2222-4222-8222-222222222222', OTHER_DOC = '23232323-2323-4232-8232-232323232323';
const USER = '33333333-3333-4333-8333-333333333333', OTHER_USER = '34343434-3434-4343-8343-343434343434';
const WAIVER = '44444444-4444-4444-8444-444444444444';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    consultation: { requestsByInstitution: vi.fn(), myRequests: vi.fn(), createCommunication: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }) }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    ArchiveRecordPicker: ({ onChange }: { onChange: (id: string | null) => void }) => <>
        <button onClick={() => onChange(DOC)}>Choisir le document</button>
        <button onClick={() => onChange(OTHER_DOC)}>Choisir un autre document</button>
    </>,
}));
vi.mock('../../src/ui/ReferencePicker', () => ({
    ReferencePicker: ({ label, onChange }: { label: string; onChange: (id: string) => void }) => <>
        <button onClick={() => onChange(USER)}>{label} : Aminata Camara</button>
        <button onClick={() => onChange(OTHER_USER)}>{label} : Ibrahima Sow</button>
    </>,
}));
import { CreateCommunicationDialog } from '../../src/pages/Consultations';

const request = (id: string, over: Record<string, unknown> = {}) => ({
    id, documentId: DOC, dossierId: null, demandeurId: USER, institutionId: INST, motif: 'Étude généalogique', statut: 'AUTORISEE',
    instructeurId: null, decisionMotif: null, dateDepot: '2026-11-10T09:00:00Z', dateDecision: '2026-11-12T09:00:00Z', versionLock: 0, ...over,
});
const waiverSelect = () => screen.getByLabelText('Dérogation associée') as HTMLSelectElement;
const open = () => render(<CreateCommunicationDialog onClose={vi.fn()} onSuccess={vi.fn()} />);

beforeEach(() => {
    fixture.epoch += 1;
    fixture.consultation.requestsByInstitution.mockReset().mockResolvedValue([
        request(WAIVER),
        request('r-attente', { statut: 'DEPOSEE', motif: 'En attente' }),
        request('r-autre-doc', { documentId: OTHER_DOC, motif: 'Autre document' }),
        request('r-autre-personne', { demandeurId: OTHER_USER, motif: 'Autre personne' }),
    ]);
    fixture.consultation.createCommunication.mockReset().mockResolvedValue({});
});

it('tant que le document et le bénéficiaire manquent, la liste est fermée et le dit', async () => {
    open();
    await waitFor(() => expect(waiverSelect().disabled).toBe(true));
    expect(screen.getByText('Choisissez d’abord le document et le bénéficiaire.')).toBeTruthy();
});

it('ne propose que les demandes autorisées de ce bénéficiaire pour ce document, nommées par leur motif', async () => {
    const view = open();
    fireEvent.click(await screen.findByText('Choisir le document'));
    fireEvent.click(screen.getByText(/Aminata Camara/));
    expect(await screen.findByRole('option', { name: /^Étude généalogique · autorisée le / })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /En attente|Autre document|Autre personne/ })).toBeNull();
    expect(view.container.textContent).not.toContain(WAIVER);
    expect(waiverSelect().disabled).toBe(false);
});

it('la dérogation choisie part avec la communication', async () => {
    open();
    fireEvent.click(await screen.findByText('Choisir le document'));
    fireEvent.click(screen.getByText(/Aminata Camara/));
    await screen.findByRole('option', { name: /^Étude généalogique/ });
    fireEvent.change(waiverSelect(), { target: { value: WAIVER } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(fixture.consultation.createCommunication).toHaveBeenCalled());
    expect(fixture.consultation.createCommunication.mock.calls[0]!.slice(0, 4)).toEqual([DOC, null, USER, WAIVER]);
});

it('changer de bénéficiaire ou de document oublie la dérogation choisie : elle ne vaudrait plus', async () => {
    open();
    fireEvent.click(await screen.findByText('Choisir le document'));
    fireEvent.click(screen.getByText(/Aminata Camara/));
    await screen.findByRole('option', { name: /^Étude généalogique/ });
    fireEvent.change(waiverSelect(), { target: { value: WAIVER } });
    fireEvent.click(screen.getByText(/Ibrahima Sow/));
    await screen.findByRole('option', { name: 'Autre personne · autorisée le 12 nov. 2026' });
    expect(screen.queryByRole('option', { name: /^Étude généalogique/ })).toBeNull();
    expect(waiverSelect().value).toBe('');
});

it('sans dérogation, la communication part sans demande associée', async () => {
    open();
    fireEvent.click(await screen.findByText('Choisir le document'));
    fireEvent.click(screen.getByText(/Aminata Camara/));
    await screen.findByRole('option', { name: /^Étude généalogique/ });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(fixture.consultation.createCommunication).toHaveBeenCalled());
    expect(fixture.consultation.createCommunication.mock.calls[0]![3]).toBeNull();
});
