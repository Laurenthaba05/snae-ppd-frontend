import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CorrectionSituation } from '../../src/core/documentCorrection';

const ID = '12345678-1234-4234-8234-123456789012';
const INSTITUTION = '22345678-1234-4234-8234-123456789012';
const TYPE = '32345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    api: { get: vi.fn(), list: vi.fn() },
    classification: { nodes: vi.fn() },
    records: {
        document: vi.fn(), corrections: vi.fn(), correctDocument: vi.fn(), cancelEntry: vi.fn(), documentTypes: vi.fn(),
        dossier: vi.fn(), dossiers: vi.fn()
    }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
import { DocumentCorrectionButton } from '../../src/ui/DocumentCorrection';
import { DocumentCorrectionHistory } from '../../src/ui/DocumentCorrectionHistory';
import { CancelEntryButton } from '../../src/ui/DocumentEntryCancellation';

const record = {
    id: ID, institutionId: INSTITUTION, reference: 'DOC-1', title: 'Arrêté', documentDate: '2026-03-01', typeDocumentId: TYPE,
    departmentId: null, dossierId: null, classificationNodeId: null, confidentiality: 'CONFIDENTIEL', versionLock: 4,
    businessStatus: 'BROUILLON'
};
const situation = (over: Partial<CorrectionSituation> = {}): CorrectionSituation => ({
    allowed: true, mayDeclassify: false, blockers: [], lockedFields: [], cancellationBlockers: [], history: [], ...over
});

beforeEach(() => {
    fixture.epoch += 1;
    fixture.records.document.mockResolvedValue(record);
    fixture.records.corrections.mockResolvedValue(situation());
    fixture.records.correctDocument.mockResolvedValue(record);
    fixture.records.cancelEntry.mockResolvedValue(record);
    fixture.records.documentTypes.mockResolvedValue([{ id: TYPE, code: 'ARR', label: 'Arrêté', family: null, status: 'ACTIF' }]);
    fixture.classification.nodes.mockResolvedValue([]);
    fixture.api.get.mockResolvedValue({ prenom: 'Awa', nom: 'Camara', email: 'awa@exemple.test' });
});

const open = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name }));
    await screen.findByRole('dialog');
};

it('la correction n’est enregistrable qu’avec un changement et un motif, et envoie tout l’état voulu', async () => {
    const changed = vi.fn();
    render(<DocumentCorrectionButton documentId={ID} onChanged={changed}/>);
    await open('Corriger la saisie');
    const save = await screen.findByRole('button', { name: 'Enregistrer la correction' });
    expect(screen.getByText('Rien n’est encore modifié.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: 'Décret' } });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motif de la correction'), { target: { value: 'mauvais titre' } });
    fireEvent.click(save);

    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(fixture.records.correctDocument).toHaveBeenCalledWith(ID, expect.objectContaining({
        expectedVersion: 4, title: 'Décret', reference: 'DOC-1', departmentId: null, dossierId: null,
        confidentiality: 'CONFIDENTIEL', reason: 'mauvais titre'
    }), expect.any(String));
});

it('un champ figé est désactivé avec sa raison ; sans habilitation, on ne peut pas abaisser la confidentialité', async () => {
    fixture.records.corrections.mockResolvedValue(situation({
        lockedFields: [{ field: 'TYPE', code: 'DOCUMENT_TYPE_LOCKED_BY_METADATA', message: 'Des métadonnées sont saisies.' }]
    }));
    render(<DocumentCorrectionButton documentId={ID} onChanged={vi.fn()}/>);
    await open('Corriger la saisie');
    expect(await screen.findByText('Des métadonnées sont saisies.')).toBeTruthy();
    expect((screen.getByLabelText(/Type de document/) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole('option', { name: 'Public' }) as HTMLOptionElement).disabled).toBe(true);
    expect((screen.getByRole('option', { name: 'Secret' }) as HTMLOptionElement).disabled).toBe(false);
});

it('un document sous gel dit pourquoi et n’offre aucun formulaire', async () => {
    fixture.records.corrections.mockResolvedValue(situation({
        blockers: [{ code: 'ACTIVE_LEGAL_HOLD', message: 'Un gel juridique protège ce document.' }]
    }));
    render(<DocumentCorrectionButton documentId={ID} onChanged={vi.fn()}/>);
    await open('Corriger la saisie');
    expect(await screen.findByText('Un gel juridique protège ce document.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enregistrer la correction' })).toBeNull();
});

it('annuler une saisie demande un motif et prévient que cela ne se défait pas', async () => {
    const changed = vi.fn();
    render(<CancelEntryButton documentId={ID} onChanged={changed}/>);
    await open('Annuler la saisie');
    expect(await screen.findByText(/ne se défait pas/)).toBeTruthy();
    const confirm = screen.getByRole('button', { name: 'Confirmer l’annulation' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motif de l’annulation'), { target: { value: 'doublon' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(fixture.records.cancelEntry).toHaveBeenCalledWith(ID, 4, 'doublon', expect.any(String));
});

it('l’historique nomme la personne et dit ce qui a changé ; il ne s’affiche pas quand il est vide', async () => {
    const empty = render(<DocumentCorrectionHistory documentId={ID} version={1}/>);
    await waitFor(() => expect(fixture.records.corrections).toHaveBeenCalled());
    expect(empty.container.textContent).toBe('');
    empty.unmount();

    fixture.records.corrections.mockResolvedValue(situation({
        history: [{
            id: 'h1', nature: 'CORRECTION', reason: 'mauvaise case', actorId: ID, at: '2026-12-08T10:00:00Z',
            changes: [{ field: 'CONFIDENTIALITY', before: 'INTERNE', after: 'CONFIDENTIEL' }]
        }]
    }));
    render(<DocumentCorrectionHistory documentId={ID} version={2}/>);
    const panel = await screen.findByRole('region', { name: 'Corrections de la saisie' });
    expect(panel.textContent).toContain('Confidentialité : Interne → Confidentiel');
    expect(panel.textContent).toContain('mauvaise case');
    await waitFor(() => expect(panel.textContent).toContain('Camara'));
    expect(panel.textContent).not.toContain(ID);
});
