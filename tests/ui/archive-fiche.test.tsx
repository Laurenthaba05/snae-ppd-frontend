import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// La fiche d'une archive : l'encadré dit où elle est et quoi faire ; les rubriques disent leur état et s'ouvrent seules quand quelque chose attend.
const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: { user: { id: 'u1' } } as unknown,
    physicalArchives: {
        placement: vi.fn(), movementsByArchive: vi.fn(), exitRequestsByArchive: vi.fn(), restorationsByArchive: vi.fn(), placementHistory: vi.fn(),
        command: vi.fn(),
    },
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => true, canAnywhere: () => true }));
vi.mock('../../src/ui/names', () => ({ DocumentName: () => <span>Registre des naissances</span>, EntityName: () => <span>Institution</span> }));
vi.mock('../../src/ui/Origin', () => ({ OriginText: () => <span>Ministère</span>, OriginDialog: () => null }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
vi.mock('../../src/ui/PhysicalDossierLink', () => ({ ArchiveDossierField: () => <span>—</span> }));
import { ArchiveFiche } from '../../src/ui/ArchiveFiche';
import type { PhysicalArchive } from '../../src/core/types';

const place = (cote: string, ...localisation: string[]) => ({ unitId: cote, cote, typeUnite: 'BOITE', localisation, actif: true });
const home = place('BOITE-01', 'Magasin A', 'Rayon 1');
const check = (resultat: string) => ({ id: 'v1', resultat, verifieLe: '2026-12-11T12:40:00Z', verifiePar: 'A. Camara', valide: true, note: null });
const placement = (over: Record<string, unknown> = {}) => ({
    archiveId: 'a1', cote: 'ARCH-001', support: 'PAPIER', etatPhysique: null, habituel: home, ecarts: [],
    actuel: { source: 'HABITUEL', unite: home, destination: null, sortiLe: null, retourPrevu: null },
    derniereVerification: check('PRESENTE'), ageVerificationJours: 3, ...over,
});
const archive = {
    id: 'a1', cote: 'ARCH-001', intitule: 'Registre des naissances 1950', support: 'PAPIER', etatPhysique: 'BON', description: null,
    documentId: null, dossierId: null, uniteStockageId: 'u1', dateExtremeDebut: '1950-01-01', dateExtremeFin: null, quantite: '12.000',
    uniteQuantite: 'feuillets', versionLock: 0, institutionId: 'inst-a',
} as unknown as PhysicalArchive;

beforeEach(() => {
    fixture.epoch += 1;
    const api = fixture.physicalArchives;
    api.placement.mockReset().mockResolvedValue(placement());
    api.movementsByArchive.mockReset().mockResolvedValue([]);
    api.exitRequestsByArchive.mockReset().mockResolvedValue([]);
    api.restorationsByArchive.mockReset().mockResolvedValue([]);
    api.placementHistory.mockReset().mockResolvedValue([]);
    api.command.mockReset().mockResolvedValue({});
});
afterEach(() => cleanup());

const open = () => render(<ArchiveFiche archive={archive} onClose={() => {}} onChanged={() => {}} />);
const fold = (title: string) => screen.getByText(title, { selector: 'summary>span' }).closest('details') as HTMLDetailsElement;

it('porte le nom de l’archive, avec la cote en dessous, et dit en tête qu’elle est à sa place', async () => {
    open();
    const dialog = await screen.findByRole('dialog', { name: 'Registre des naissances 1950' });
    expect(within(dialog).getByText('ARCH-001 · Papier')).toBeTruthy();
    const where = await within(dialog).findByRole('region', { name: 'Emplacement de ARCH-001' });
    expect(within(where).getByRole('heading', { name: 'À sa place, vérifiée le 11 décembre 2026 par A. Camara' })).toBeTruthy();
    expect(within(where).queryByText(/Dernier constat/)).toBeNull();
    expect(within(where).getByText('Magasin A › Rayon 1')).toBeTruthy();
    expect(within(where).getByRole('button', { name: 'Vérifier la présence' }).className).toContain('secondary');
    expect(within(dialog).getByText('à partir du 1 janvier 1950')).toBeTruthy();
    expect(within(dialog).getByText('12 feuillets')).toBeTruthy();
});

it('trouvée ailleurs : sa place, où on l’a vue, quoi faire, et le constat devient le geste principal', async () => {
    fixture.physicalArchives.placement.mockResolvedValue(placement({
        ecarts: ['AUTRE_EMPLACEMENT'], derniereVerification: check('AUTRE_EMPLACEMENT'), ageVerificationJours: 0,
        actuel: { source: 'CONSTATE_AILLEURS', unite: place('BOITE-05', 'Salle de recette'), destination: null, sortiLe: null, retourPrevu: null },
    }));
    open();
    const where = await screen.findByRole('region', { name: 'Emplacement de ARCH-001' });
    expect(within(where).getByRole('heading', { name: 'Trouvée ailleurs' })).toBeTruthy();
    expect(within(where).getByText('Sa place')).toBeTruthy();
    expect(within(where).getByText('Vue dans')).toBeTruthy();
    expect(within(where).getByText('BOITE-05')).toBeTruthy();
    expect(within(where).getByText(/La ranger à son emplacement habituel/)).toBeTruthy();
    expect(within(where).getByRole('button', { name: 'Vérifier la présence' }).className).toContain('primary');
});

it('les rubriques calmes restent repliées et disent leur état', async () => {
    open();
    await screen.findByText('Aucune sortie en cours');
    expect(fold('Description').open).toBe(true);
    for (const title of ['Copie numérique', 'Sorties et mouvements', 'Restauration', 'Historique des constats et mouvements']) {
        expect(fold(title).open).toBe(false);
    }
    expect(within(fold('Restauration')).getByText('Aucune intervention')).toBeTruthy();
    // l'historique n'est lu que si on l'ouvre
    expect(fixture.physicalArchives.placementHistory).not.toHaveBeenCalled();
});

it('une sortie ou une restauration en cours ouvre sa rubrique', async () => {
    fixture.physicalArchives.movementsByArchive.mockResolvedValue([
        { id: 'm1', typeMouvement: 'CONSULTATION', motif: 'Prêt', statut: 'EN_COURS', dateSortie: '2026-12-01T09:00:00Z' }]);
    fixture.physicalArchives.restorationsByArchive.mockResolvedValue([
        { id: 'r1', intitule: 'Désacidification', statut: 'DIAGNOSTIC', dateDiagnostic: '2026-12-11T12:36:00Z' }]);
    open();
    await waitFor(() => expect(fold('Restauration').open).toBe(true));
    await waitFor(() => expect(fold('Sorties et mouvements').open).toBe(true));
    expect(within(fold('Restauration')).getByText('1 en cours')).toBeTruthy();
    fireEvent.click(within(fold('Restauration')).getByRole('button', { name: 'Étape suivante' }));
    await waitFor(() => expect(fixture.physicalArchives.command)
        .toHaveBeenCalledWith('/restorations/r1/advance', {}, expect.any(String), 'POST'));
});

it('n’a aucune violation d’accessibilité', async () => {
    const { container } = open();
    await screen.findByRole('region', { name: 'Emplacement de ARCH-001' });
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map(v => v.id + ': ' + v.nodes.map(n => n.html).join(' | '))).toEqual([]);
});
