import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DocumentTypeProposal } from '../../src/core/typeProposal';

const ID = '12345678-1234-4234-8234-123456789012';
const NOTE = '32345678-1234-4234-8234-123456789012';
const ARRETE = '42345678-1234-4234-8234-123456789012';
const DECRET = '52345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    records: { typeProposal: vi.fn(), decideType: vi.fn(), documentTypes: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { DocumentTypeProposalCard } from '../../src/ui/DocumentTypeProposal';

const view = (over: Partial<DocumentTypeProposal> = {}): DocumentTypeProposal => ({
    available: true,
    currentType: { id: NOTE, code: 'NOTE', label: 'Note' },
    reading: { state: 'READ', files: 1, read: 1 },
    canDecide: true,
    proposal: {
        state: 'PROPOSEE', revision: 'a'.repeat(64), suggested: { id: ARRETE, code: 'ARRETE', label: 'Arrêté' }, strength: 'FORTE', score: 90, margin: 60,
        alternatives: [{ type: { id: DECRET, code: 'DECRET', label: 'Décret' }, score: 30 }],
        evidence: [{ signal: 'Titre du document', excerpt: 'ARRÊTÉ N° A/2021/0345' }], differs: true, decidedAt: null,
    },
    ...over,
});

beforeEach(() => {
    fixture.epoch += 1;
    fixture.records.typeProposal.mockReset().mockResolvedValue(view());
    fixture.records.decideType.mockReset().mockResolvedValue(view());
    fixture.records.documentTypes.mockReset().mockResolvedValue([
        { id: NOTE, code: 'NOTE', label: 'Note', family: null, status: 'ACTIF' },
        { id: ARRETE, code: 'ARRETE', label: 'Arrêté', family: null, status: 'ACTIF' },
        { id: DECRET, code: 'DECRET', label: 'Décret', family: null, status: 'ACTIF' },
    ]);
});

it('la proposition dit le type, la fiabilité et ce qui l’a fait penser, sans rien changer', async () => {
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
    await screen.findByText(/Type de document proposé/);
    expect(screen.getByText(/ressemble à/).textContent).toContain('Arrêté');
    expect(screen.getByText(/Proposition très nette/)).toBeTruthy();
    expect(screen.getByText('ARRÊTÉ N° A/2021/0345')).toBeTruthy();
    expect(screen.getByText(/Autres types possibles/).textContent).toContain('Décret');
    expect(fixture.records.decideType).not.toHaveBeenCalled();
});

it('confirmer envoie la version de la fiche et l’empreinte du texte vu', async () => {
    const changed = vi.fn();
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: /Confirmer « Arrêté »/ }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(fixture.records.decideType).toHaveBeenCalledWith(
        ID, { decision: 'CONFIRM', typeDocumentId: null, expectedVersion: 4, revision: 'a'.repeat(64) }, expect.any(String));
});

it('garder le type actuel, ou en choisir un autre dans la liste, sont deux décisions distinctes', async () => {
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Garder « Note »/ }));
    await waitFor(() => expect(fixture.records.decideType).toHaveBeenCalledTimes(1));
    expect(fixture.records.decideType.mock.calls[0][1]).toMatchObject({ decision: 'KEEP', typeDocumentId: null });

    const save = await screen.findByRole('button', { name: 'Enregistrer ce type' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    const choice = screen.getByLabelText('Ou choisir un autre type') as HTMLSelectElement;
    expect(Array.from(choice.options).map(o => o.text)).toEqual(['Choisir un type…', 'Décret']);
    fireEvent.change(choice, { target: { value: DECRET } });
    fireEvent.click(save);
    await waitFor(() => expect(fixture.records.decideType).toHaveBeenCalledTimes(2));
    expect(fixture.records.decideType.mock.calls[1][1]).toMatchObject({ decision: 'CHOOSE', typeDocumentId: DECRET });
});

it('une décision refusée (texte changé, fiche scellée) montre le refus et relit la proposition', async () => {
    fixture.records.decideType.mockRejectedValue(Object.assign(new Error('Le texte lu a changé'), { code: 'TYPE_PROPOSAL_STALE', status: 409 }));
    const changed = vi.fn();
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: /Confirmer « Arrêté »/ }));
    await screen.findByRole('alert');
    expect(changed).not.toHaveBeenCalled();
    await waitFor(() => expect(fixture.records.typeProposal.mock.calls.length).toBeGreaterThan(1));
});

it('sans le droit de corriger, la proposition se lit mais ne se décide pas', async () => {
    fixture.records.typeProposal.mockResolvedValue(view({ canDecide: false }));
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
    await screen.findByText(/Type de document proposé/);
    expect(screen.queryByRole('button', { name: /Confirmer/ })).toBeNull();
    expect(screen.getByText(/habilitée à corriger/)).toBeTruthy();
});

it('un type proposé absent de la liste ne se confirme pas : on en choisit un', async () => {
    const base = view();
    fixture.records.typeProposal.mockResolvedValue({ ...base, proposal: { ...base.proposal!, suggested: { id: null, code: 'LETTRE', label: 'LETTRE' } } });
    render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
    await screen.findByText(/n’existe pas dans la liste/);
    expect(screen.queryByRole('button', { name: /Confirmer/ })).toBeNull();
});

it('sans proposition, la lecture du texte se dit en mots ; sans droit de lecture du texte, rien ne s’affiche', async () => {
    fixture.records.typeProposal.mockResolvedValue(view({ proposal: null, reading: { state: 'DISABLED', files: 1, read: 0 } }));
    const { container, rerender } = render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
    await screen.findByText(/pas activée/);

    fixture.epoch += 1;
    fixture.records.typeProposal.mockResolvedValue(view({ available: false, proposal: null, reading: null }));
    rerender(<DocumentTypeProposalCard documentId={ID} version={5} onChanged={vi.fn()} />);
    await waitFor(() => expect(container.textContent).toBe(''));
});

it('pendant la lecture, la fiche est relue jusqu’à l’arrivée de la proposition', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
        fixture.records.typeProposal
            .mockResolvedValueOnce(view({ proposal: null, reading: { state: 'PENDING', files: 1, read: 0 } }))
            .mockResolvedValue(view());
        render(<DocumentTypeProposalCard documentId={ID} version={4} onChanged={vi.fn()} />);
        await vi.waitFor(() => expect(screen.getByText(/Lecture du texte en cours/)).toBeTruthy());
        await vi.advanceTimersByTimeAsync(5200);
        await vi.waitFor(() => expect(screen.getByText(/Type de document proposé/)).toBeTruthy());
    } finally { vi.useRealTimers(); }
});
