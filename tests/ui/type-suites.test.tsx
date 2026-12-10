import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { TypeFollowUps } from '../../src/core/typeFollowUps';

const ID = '12345678-1234-4234-8234-123456789012';
const NODE = '62345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    records: { typeFollowUps: vi.fn(), classifyUsualNode: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { DocumentTypeFollowUpsCard } from '../../src/ui/DocumentTypeFollowUps';

const view = (over: Partial<TypeFollowUps> = {}): TypeFollowUps => ({
    open: true, typeLabel: 'Arrêté', typeToConfirm: false,
    metadata: { fields: 2, filled: 0, missingRequired: ['Objet'] },
    classification: { current: null, usual: [{ nodeId: NODE, code: '1.2', label: 'Actes', documents: 12, outOf: 15 }], canClassify: true },
    circuit: { state: 'AVAILABLE', name: 'Validation des arrêtés', canStart: true },
    ...over,
});

const actions = { onChanged: vi.fn(), onFillMetadata: vi.fn(), onShowCircuit: vi.fn() };
const show = () => render(<DocumentTypeFollowUpsCard documentId={ID} version={7} refreshKey={0} {...actions} />);

beforeEach(() => {
    fixture.epoch += 1;
    fixture.records.typeFollowUps.mockReset().mockResolvedValue(view());
    fixture.records.classifyUsualNode.mockReset().mockResolvedValue(view());
    Object.values(actions).forEach(action => action.mockReset());
});

it('réunit les métadonnées à remplir, la rubrique habituelle et le circuit prévu, sans rien faire seule', async () => {
    show();
    await screen.findByText('Ensuite, pour ce type de document');
    expect(screen.getByText('Métadonnées obligatoires à remplir : Objet.')).toBeTruthy();
    expect(screen.getByText('1.2 — Actes')).toBeTruthy();
    expect(screen.getByText('(12 sur 15)')).toBeTruthy();
    expect(screen.getByText('Validation des arrêtés')).toBeTruthy();
    // le circuit attend les métadonnées : pas de bouton qui mènerait à un refus
    expect(screen.queryByRole('button', { name: 'Voir le circuit' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les métadonnées' }));
    expect(actions.onFillMetadata).toHaveBeenCalled();
    expect(fixture.records.classifyUsualNode).not.toHaveBeenCalled();
});

it('« Classer ici » envoie la rubrique et la version de la fiche vue, puis fait relire la fiche', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Classer ici' }));
    await waitFor(() => expect(actions.onChanged).toHaveBeenCalled());
    expect(fixture.records.classifyUsualNode).toHaveBeenCalledWith(ID, NODE, 7, expect.any(String));
});

it('un refus reste à l’écran et la fiche n’est relue qu’à la demande', async () => {
    fixture.records.classifyUsualNode.mockRejectedValue(Object.assign(new Error('Le document a changé'), { status: 409 }));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Classer ici' }));
    await screen.findByRole('alert');
    expect(actions.onChanged).not.toHaveBeenCalled();
});

it('une métadonnée remplie laisse démarrer le circuit ; sans le droit de classer, aucun bouton de classement', async () => {
    fixture.records.typeFollowUps.mockResolvedValue(view({
        metadata: { fields: 2, filled: 1, missingRequired: [] },
        classification: { current: null, usual: [{ nodeId: NODE, code: null, label: 'Actes', documents: 2, outOf: 2 }], canClassify: false },
    }));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Voir le circuit' }));
    expect(actions.onShowCircuit).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Classer ici' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voir les métadonnées' })).toBeNull();
});

it('tant qu’un type est à confirmer, seule la consigne s’affiche', async () => {
    fixture.records.typeFollowUps.mockResolvedValue(view({ typeToConfirm: true }));
    show();
    await screen.findByText(/Confirmez d’abord le type/);
    expect(screen.queryByRole('button')).toBeNull();
});

it('rien à faire : la carte ne s’affiche pas', async () => {
    fixture.records.typeFollowUps.mockResolvedValue(view({ open: false }));
    const { container } = show();
    await waitFor(() => expect(fixture.records.typeFollowUps).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toBe(''));
});
