import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/core/http';
import { LockedDocumentNotice, LockedDocumentPage, useDocumentGate } from '../../src/ui/RestrictedDocument';

const f = vi.hoisted(() => ({
    epoch: 0, me: { user: { status: 'ACTIF', accountType: 'USER' }, grants: [] as Array<{ permission: string; scope: string; institutionId: string; expiresAt: null }> },
    records: { document: vi.fn() }, rights: { documentRestrictions: vi.fn(), command: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => f }));

const restriction = { id: 'r1', documentId: 'doc', niveau: 'RESTREINT', statut: 'ACTIF', motif: 'Instruction en cours', dateDebut: '2026-01-05T09:00:00Z', dateFin: null };
const hidden = () => new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Ressource introuvable.');
const grants = (...permissions: string[]) => { f.me.grants = permissions.map(permission => ({ permission, scope: 'INSTITUTION', institutionId: 'inst', expiresAt: null })); };

function Probe({ canLift = true }: { canLift?: boolean }) {
    const { gate, refresh } = useDocumentGate('doc');
    return <><p>état {gate.state}</p><LockedDocumentNotice gate={gate} canLift={canLift} onLifted={refresh} /></>;
}

beforeEach(() => {
    vi.clearAllMocks(); f.epoch++;
    grants('DOCUMENT_READ', 'RIGHTS_READ', 'RIGHTS_RESTRICTION_MANAGE');
    f.records.document.mockRejectedValue(hidden());
    f.rights.documentRestrictions.mockResolvedValue([restriction]);
    f.rights.command.mockResolvedValue({});
});

it('dit qu’une restriction ferme le document et permet de la lever', async () => {
    render(<Probe />);
    expect(await screen.findByRole('heading', { name: 'Ce document est sous restriction d’accès' })).toBeTruthy();
    expect(screen.getByText(/motif : Instruction en cours/)).toBeTruthy();
    expect(screen.getByText(/une autre personne que celle qui a posé la restriction/)).toBeTruthy();
    f.records.document.mockResolvedValue({ id: 'doc' });
    fireEvent.click(screen.getByRole('button', { name: 'Lever la restriction' }));
    fireEvent.change(screen.getByLabelText(/Référence de levée/), { target: { value: 'DEC-2026-7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lever' }));
    expect(await screen.findByText('état open')).toBeTruthy();
    expect(f.rights.command).toHaveBeenCalledWith('/restrictions/r1/release', { releaseReference: 'DEC-2026-7' }, expect.any(String), 'POST');
});

it('ne propose pas la levée sans l’habilitation et ignore une restriction déjà levée', async () => {
    render(<Probe canLift={false} />);
    await screen.findByText(/Demandez sa levée/);
    expect(screen.queryByRole('button', { name: 'Lever la restriction' })).toBeNull();
});

it('parle d’un refus simple quand aucune restriction n’est lisible', async () => {
    f.rights.documentRestrictions.mockRejectedValue(hidden());
    render(<Probe />);
    expect(await screen.findByRole('heading', { name: 'Ce document ne s’ouvre pas avec votre compte' })).toBeTruthy();
});

it('laisse les rubriques gérer une autre panne', async () => {
    f.records.document.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'Erreur.'));
    render(<Probe />);
    expect(await screen.findByText('état open')).toBeTruthy();
    expect(f.rights.documentRestrictions).not.toHaveBeenCalled();
});

it('garde l’erreur de la fiche quand la restriction n’en est pas la cause', async () => {
    f.rights.documentRestrictions.mockResolvedValue([{ ...restriction, statut: 'LEVEE' }]);
    render(<LockedDocumentPage documentId="doc" fallback={<p>erreur d’origine</p>} onLifted={vi.fn()} />);
    expect(await screen.findByText('erreur d’origine')).toBeTruthy();
});
