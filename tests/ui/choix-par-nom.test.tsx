import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Là où l'on tapait un identifiant, on choisit maintenant par le nom : le document d'une archive physique, le document de destination
// d'un plan de numérisation et l'archive physique d'une entrée d'archive.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f', DEPT = '88888888-8888-4888-8888-888888888888';
const DOC = '22222222-2222-4222-8222-222222222222', ARCHIVE = '77777777-7777-4777-8777-777777777777';
const INTAKE = '99999999-9999-4999-8999-999999999999', ELEMENT = '55555555-5555-4555-8555-555555555555';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    digitization: { command: vi.fn() },
    physicalArchives: { command: vi.fn() },
    archivalIntake: { command: vi.fn() },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: DEPT } }) }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {}, reset: () => undefined }) }));
vi.mock('../../src/ui/PhysicalSuggestions', () => ({ Suggestions: () => null }));
vi.mock('../../src/ui/CodeField', () => ({ CodeField: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <input aria-label="Cote" value={value} onChange={e => onChange(e.target.value)} /> }));
vi.mock('../../src/ui/Origin', () => ({
    OriginFields: ({ onChange }: { onChange: (i: string, d: string) => void }) => <>
        <button type="button" onClick={() => onChange(INST, DEPT)}>Choisir l’origine</button>
        <button type="button" onClick={() => onChange(INST, '')}>Choisir une autre origine</button>
    </>,
    originPayload: (i: string, d: string) => ({ institutionId: i || null, departmentId: d || null }),
    OriginDialog: () => null, OriginText: () => null,
}));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({
    ArchiveRecordPicker: ({ label, institution, department, onChange }: { label?: string; institution: string; department: string | null; onChange: (id: string | null) => void }) =>
        <button type="button" data-institution={institution} data-department={department ?? ''} onClick={() => onChange(DOC)}>{'Choisir : ' + (label ?? 'Document lié')}</button>,
}));
vi.mock('../../src/ui/PaperOriginalPicker', () => ({
    PaperOriginalPicker: ({ label, unlinkedOnly, onChange }: { label?: string; unlinkedOnly?: boolean; onChange: (o: unknown) => void }) =>
        <button type="button" data-unlinked={String(unlinkedOnly)} onClick={() => onChange({ id: ARCHIVE, cote: 'B-12', intitule: 'Registre 1954', place: null })}>{'Choisir : ' + (label ?? '')}</button>,
}));
import { CreateArchiveDialog } from '../../src/pages/PhysicalArchives';
import { ScanPlanDialog } from '../../src/ui/Scanning';
import { LinkDialog } from '../../src/pages/ArchivalIntake';
import { TreatmentProjectScope } from '../../src/ui/TreatmentProjectScope';

beforeEach(() => {
    fixture.epoch += 1;
    for (const api of [fixture.digitization, fixture.physicalArchives, fixture.archivalIntake]) api.command.mockReset().mockResolvedValue({});
});

it('une archive physique se lie à un document choisi par son nom, dans l’origine choisie', async () => {
    render(<CreateArchiveDialog unitId="unit-1" onClose={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText('Cote'), { target: { value: 'B-12' } });
    fireEvent.click(screen.getByText('Choisir l’origine'));
    const pick = screen.getByText('Choisir : Document lié');
    expect(pick.getAttribute('data-institution')).toBe(INST);
    expect(pick.getAttribute('data-department')).toBe(DEPT);
    fireEvent.click(pick);
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalled());
    expect(fixture.physicalArchives.command.mock.calls[0]![0]).toBe('/archives');
    expect(fixture.physicalArchives.command.mock.calls[0]![1]).toMatchObject({ cote: 'B-12', documentId: DOC, institutionId: INST });
});

it('changer d’origine oublie le document choisi : il ne serait plus de cette origine', async () => {
    render(<CreateArchiveDialog unitId="unit-1" onClose={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText('Cote'), { target: { value: 'B-13' } });
    fireEvent.click(screen.getByText('Choisir l’origine'));
    fireEvent.click(screen.getByText('Choisir : Document lié'));
    fireEvent.click(screen.getByText('Choisir une autre origine'));
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.physicalArchives.command).toHaveBeenCalled());
    expect(fixture.physicalArchives.command.mock.calls[0]![1]).toMatchObject({ cote: 'B-13', documentId: null });
});

it('le plan de numérisation d’un élément sans document propose le document de destination par son nom, dans le périmètre du projet', async () => {
    const element = { id: ELEMENT, projetNumerisationId: 'p', archivePhysiqueId: null, documentId: null, ordre: 1, descriptionSource: null, statut: 'EN_COURS', dateDebut: null, dateFin: null, versionLock: 0 } as never;
    render(<TreatmentProjectScope scope={{ institutionId: INST, departmentId: DEPT }}><ScanPlanDialog element={element} lots={[]} onClose={vi.fn()} onSaved={vi.fn()} /></TreatmentProjectScope>);
    const pick = await screen.findByText('Choisir : Document de destination');
    expect(pick.getAttribute('data-institution')).toBe(INST);
    fireEvent.click(pick);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(fixture.digitization.command).toHaveBeenCalled());
    expect(fixture.digitization.command.mock.calls[0]![0]).toBe(`/elements/${ELEMENT}/scan-plan`);
    expect(fixture.digitization.command.mock.calls[0]![1]).toMatchObject({ documentId: DOC });
});

it('un élément qui a déjà son document ne le redemande pas', async () => {
    const element = { id: ELEMENT, projetNumerisationId: 'p', archivePhysiqueId: null, documentId: DOC, ordre: 1, descriptionSource: null, statut: 'EN_COURS', dateDebut: null, dateFin: null, versionLock: 0 } as never;
    render(<ScanPlanDialog element={element} lots={[]} onClose={vi.fn()} onSaved={vi.fn()} />);
    await screen.findByRole('button', { name: 'Enregistrer' });
    expect(screen.queryByText('Choisir : Document de destination')).toBeNull();
});

it('une entrée d’archive se rattache à une archive physique choisie par sa cote, même déjà liée à un document', async () => {
    render(<LinkDialog intakeId={INTAKE} kind="physical-archives" onClose={vi.fn()} onLinked={vi.fn()} />);
    const pick = await screen.findByText('Choisir : Archive physique');
    expect(pick.getAttribute('data-unlinked')).toBe('false');
    expect((screen.getByRole('button', { name: 'Rattacher' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pick);
    fireEvent.click(screen.getByRole('button', { name: 'Rattacher' }));
    await waitFor(() => expect(fixture.archivalIntake.command).toHaveBeenCalled());
    expect(fixture.archivalIntake.command.mock.calls[0]![0]).toBe(`/entries/${INTAKE}/physical-archives/${ARCHIVE}`);
});
