import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { formatDay } from '../../src/core/format';

// Les référentiels du patrimoine : une liste à la fois, choisie par une pastille, avec sa recherche, ses lignes, ses pages et sa fenêtre.
// Sans le droit de gérer les référentiels, aucune création n'est proposée et la fenêtre d'une valeur se lit seulement.
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { id: 'u1' } } as unknown, allowed: new Set<string>(),
    heritage: { places: vi.fn(), historicalEvents: vi.fn(), subjects: vi.fn(), references: vi.fn(), command: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: (_me: unknown, code: string) => fixture.allowed.has(code) }));
vi.mock('../../src/ui/OptionalFields', () => ({ OptionalFields: () => null, useOptionalFields: () => ({ payload: () => ({}), values: {} }) }));
vi.mock('../../src/ui/ResourceDetails', () => ({
    ResourceDetailsDialog: ({ resource, id, title, onClose }: { resource: string; id?: string; title?: string; onClose: () => void }) =>
        <div role="dialog" aria-label={'Fiche de ' + title} data-resource={resource} data-id={id}><button type="button" onClick={onClose}>Fermer la fiche</button></div>
}));
import { ReferentialsPanel } from '../../src/ui/HeritageReferentials';

const place = (id: string, nom: string, over: Record<string, unknown> = {}) =>
    ({ id, nom, typeLieu: 'Ville', latitude: null, longitude: null, description: null, ...over });
const event = (id: string, titre: string, over: Record<string, unknown> = {}) =>
    ({ id, titre, dateDebut: '1958-10-02', dateFin: null, description: null, precisionDate: null, ...over });
const subject = (id: string, terme: string, over: Record<string, unknown> = {}) =>
    ({ id, terme, vocabulaire: null, identifiant: null, definition: null, ...over });
const value = (code: string, over: Record<string, unknown> = {}) =>
    ({ domaine: 'MOTIF_SORTIE', code, libelle: 'Libellé ' + code, description: null, ordre: 1, actif: true, ...over });

beforeEach(() => {
    fixture.allowed = new Set(); fixture.epoch += 1;
    const h = fixture.heritage;
    h.places.mockReset().mockResolvedValue([place('p1', 'Conakry', { latitude: '9.64', longitude: '-13.57', description: 'Capitale de la Guinée.' }),
        place('p2', 'Kankan', { typeLieu: null })]);
    h.historicalEvents.mockReset().mockResolvedValue([event('e1', 'Indépendance'),
        event('e2', 'Période coloniale', { dateDebut: '1891-01-01', dateFin: '1958-10-02' })]);
    h.subjects.mockReset().mockResolvedValue([subject('s1', 'Administration coloniale', { vocabulaire: 'Rameau', identifiant: 'R-12' })]);
    h.references.mockReset().mockResolvedValue([value('RESTITUTION', { ordre: 1, description: 'Retour au déposant.' }), value('VENTE', { ordre: 3, actif: false })]);
    h.command.mockReset().mockResolvedValue({});
});

const rows = () => screen.getAllByRole('listitem').filter(li => li.classList.contains('catalog-item'));
const pills = () => within(screen.getByRole('group', { name: 'Liste' }));
const open = async (name: string) => { fireEvent.click(pills().getByRole('button', { name })); };

it('huit pastilles, une par liste, et la page s’ouvre sur les lieux', async () => {
    render(<ReferentialsPanel />);
    await screen.findByRole('button', { name: 'Conakry' });
    expect(pills().getAllByRole('button').map(b => b.textContent)).toEqual(['Lieux', 'Événements historiques', 'Sujets', 'Catégories de biens',
        'Critères de valeur', 'Altérations', 'Catégories de lecteurs', 'Motifs de sortie']);
    expect(pills().getByRole('button', { name: 'Lieux' }).getAttribute('aria-pressed')).toBe('true');
    expect(fixture.heritage.historicalEvents).not.toHaveBeenCalled();
    expect(fixture.heritage.references).not.toHaveBeenCalled();
});

it('un lieu montre son type, ses coordonnées et sa description, et le total dit « 2 lieux »', async () => {
    render(<ReferentialsPanel />);
    await screen.findByRole('button', { name: 'Conakry' });
    const [conakry, kankan] = rows().map(li => within(li));
    expect(conakry!.getByText('Ville · 9,64 / −13,57')).toBeTruthy();
    expect(conakry!.getByText('Capitale de la Guinée.')).toBeTruthy();
    expect(kankan!.getByText('Kankan', { selector: 'button' })).toBeTruthy();
    expect(screen.getByText('2 lieux')).toBeTruthy();
});

it('un événement montre une date seule ou une période en toutes lettres', async () => {
    render(<ReferentialsPanel />);
    await open('Événements historiques');
    await screen.findByRole('button', { name: 'Indépendance' });
    const [single, range] = rows().map(li => within(li));
    expect(single!.getByText(formatDay('1958-10-02'))).toBeTruthy();
    expect(range!.getByText(`Du ${formatDay('1891-01-01')} au ${formatDay('1958-10-02')}`)).toBeTruthy();
});

it('un sujet montre son vocabulaire et son identifiant', async () => {
    render(<ReferentialsPanel />);
    await open('Sujets');
    await screen.findByRole('button', { name: 'Administration coloniale' });
    expect(within(rows()[0]!).getByText('Vocabulaire : Rameau · R-12')).toBeTruthy();
});

it('une liste de valeurs demande son domaine, montre le code et l’ordre, et marque les valeurs retirées', async () => {
    render(<ReferentialsPanel />);
    await open('Motifs de sortie');
    await screen.findByRole('button', { name: 'Libellé RESTITUTION' });
    expect(fixture.heritage.references).toHaveBeenLastCalledWith('MOTIF_SORTIE', expect.anything());
    const [active, retired] = rows().map(li => within(li));
    expect(active!.getByText('RESTITUTION')).toBeTruthy();
    expect(active!.getByText(/Ordre 1/)).toBeTruthy();
    expect(active!.getByText('Active')).toBeTruthy();
    expect(active!.getByText('Retour au déposant.')).toBeTruthy();
    expect(retired!.getAllByText('Retirée')).toHaveLength(1);
    expect(active!.queryByText('Retirée')).toBeNull();
    expect(screen.getByText('2 valeurs')).toBeTruthy();
});

it('la recherche filtre la liste affichée, sans accents, et dit quand rien ne correspond', async () => {
    render(<ReferentialsPanel />);
    await screen.findByRole('button', { name: 'Conakry' });
    fireEvent.change(screen.getByLabelText('Chercher un lieu'), { target: { value: 'KANK' } });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByText('1 lieu')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Chercher un lieu'), { target: { value: 'zzz' } });
    expect(await screen.findByText('Aucun résultat pour cette recherche.')).toBeTruthy();
    await open('Événements historiques');
    await screen.findByRole('button', { name: 'Indépendance' });
    fireEvent.change(screen.getByLabelText('Chercher un événement'), { target: { value: 'periode' } });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(within(rows()[0]!).getByText('Période coloniale', { selector: 'button' })).toBeTruthy();
});

it('une longue liste se découpe en pages de 25, avec le total en tête', async () => {
    fixture.heritage.places.mockResolvedValue(Array.from({ length: 30 }, (_, i) => place('p' + i, 'Lieu ' + String(i).padStart(2, '0'))));
    render(<ReferentialsPanel />);
    await screen.findByRole('button', { name: 'Lieu 00' });
    expect(rows()).toHaveLength(25);
    expect(screen.getByText('30 lieux')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Suivante' }));
    await screen.findByRole('button', { name: 'Lieu 25' });
    expect(rows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Lieu 00' })).toBeNull();
});

it('une liste vide ou en erreur le dit, sans toucher aux autres listes', async () => {
    fixture.heritage.places.mockResolvedValue([]);
    fixture.heritage.historicalEvents.mockRejectedValue(new Error('Événements indisponibles'));
    render(<ReferentialsPanel />);
    expect(await screen.findByText('Aucun lieu')).toBeTruthy();
    expect(screen.getByText('Créez le premier lieu du référentiel.')).toBeTruthy();
    await open('Événements historiques');
    expect(await screen.findByText('Événements indisponibles')).toBeTruthy();
    await open('Sujets');
    expect(await screen.findByRole('button', { name: 'Administration coloniale' })).toBeTruthy();
});

it('toute la ligne d’un lieu, d’un événement ou d’un sujet ouvre sa fiche complète', async () => {
    render(<ReferentialsPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conakry' }));
    let sheet = await screen.findByRole('dialog', { name: 'Fiche de Conakry' });
    expect(sheet.getAttribute('data-resource')).toBe('heritagePlace');
    expect(sheet.getAttribute('data-id')).toBe('p1');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fermer la fiche' }));
    await open('Événements historiques');
    fireEvent.click(await screen.findByRole('button', { name: 'Indépendance' }));
    sheet = await screen.findByRole('dialog', { name: 'Fiche de Indépendance' });
    expect(sheet.getAttribute('data-resource')).toBe('heritageEvent');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fermer la fiche' }));
    await open('Sujets');
    fireEvent.click(await screen.findByRole('button', { name: 'Administration coloniale' }));
    expect((await screen.findByRole('dialog', { name: 'Fiche de Administration coloniale' })).getAttribute('data-resource')).toBe('heritageSubject');
});

it('sans le droit de gérer les référentiels, aucune création n’est proposée et une valeur se lit seulement', async () => {
    render(<ReferentialsPanel />);
    await screen.findByRole('button', { name: 'Conakry' });
    expect(screen.queryByRole('button', { name: 'Créer un lieu' })).toBeNull();
    await open('Événements historiques');
    await screen.findByRole('button', { name: 'Indépendance' });
    expect(screen.queryByRole('button', { name: 'Créer un événement' })).toBeNull();
    await open('Sujets');
    await screen.findByRole('button', { name: 'Administration coloniale' });
    expect(screen.queryByRole('button', { name: 'Créer un sujet' })).toBeNull();
    await open('Motifs de sortie');
    fireEvent.click(await screen.findByRole('button', { name: 'Libellé RESTITUTION' }));
    const dialog = await screen.findByRole('dialog', { name: 'Une référence' });
    expect(within(dialog).queryByRole('button', { name: 'Enregistrer la référence' })).toBeNull();
    expect((within(dialog).getByLabelText('Libellé') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Fermer' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fixture.heritage.command).not.toHaveBeenCalled();
});

it('créer un lieu envoie les champs nettoyés avec une clé, relit la liste et referme la fenêtre', async () => {
    fixture.allowed = new Set(['HERITAGE_CATALOG_MANAGE']);
    render(<ReferentialsPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Créer un lieu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Créer un lieu' });
    fireEvent.change(within(dialog).getByLabelText(/^Nom/), { target: { value: '  Labé  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.heritage.command).toHaveBeenCalledWith('/places', { nom: 'Labé', typeLieu: null, description: null },
        expect.stringMatching(/^[0-9a-f-]{36}$/), 'POST'));
    await waitFor(() => expect(fixture.heritage.places).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('créer un événement et un sujet passent par leurs propres commandes', async () => {
    fixture.allowed = new Set(['HERITAGE_CATALOG_MANAGE']);
    render(<ReferentialsPanel />);
    await open('Événements historiques');
    fireEvent.click(await screen.findByRole('button', { name: 'Créer un événement' }));
    let dialog = await screen.findByRole('dialog', { name: 'Créer un événement historique' });
    fireEvent.change(within(dialog).getByLabelText(/^Titre/), { target: { value: ' Accords de Kaporo ' } });
    fireEvent.change(within(dialog).getByLabelText(/^Date de début/), { target: { value: '1960-05-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.heritage.command).toHaveBeenCalledWith('/historical-events',
        { titre: 'Accords de Kaporo', dateDebut: '1960-05-01', dateFin: null, description: null }, expect.any(String), 'POST'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open('Sujets');
    fireEvent.click(await screen.findByRole('button', { name: 'Créer un sujet' }));
    dialog = await screen.findByRole('dialog', { name: 'Créer un sujet' });
    fireEvent.change(within(dialog).getByLabelText(/^Terme/), { target: { value: 'Mines' } });
    fireEvent.change(within(dialog).getByLabelText(/^Vocabulaire/), { target: { value: ' Rameau ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    await waitFor(() => expect(fixture.heritage.command).toHaveBeenCalledWith('/subjects',
        { terme: 'Mines', vocabulaire: 'Rameau', definition: null }, expect.any(String), 'POST'));
});

it('un refus du serveur à la création est dit dans la fenêtre, qui reste ouverte avec la saisie', async () => {
    fixture.allowed = new Set(['HERITAGE_CATALOG_MANAGE']);
    fixture.heritage.command.mockRejectedValue(new Error('Ce lieu existe déjà'));
    render(<ReferentialsPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Créer un lieu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Créer un lieu' });
    fireEvent.change(within(dialog).getByLabelText(/^Nom/), { target: { value: 'Conakry' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Créer' }));
    expect(await within(dialog).findByText('Ce lieu existe déjà')).toBeTruthy();
    expect((within(dialog).getByLabelText(/^Nom/) as HTMLInputElement).value).toBe('Conakry');
    expect(fixture.heritage.places).toHaveBeenCalledTimes(1);
});

it('avec le droit de gérer, la ligne d’une valeur ouvre sa modification ; l’enregistrement relit la liste', async () => {
    fixture.allowed = new Set(['HERITAGE_CATALOG_MANAGE']);
    render(<ReferentialsPanel />);
    await open('Motifs de sortie');
    expect(screen.queryByRole('button', { name: 'Créer un lieu' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Libellé RESTITUTION' }));
    const dialog = await screen.findByRole('dialog', { name: 'Modifier une référence' });
    fireEvent.change(within(dialog).getByLabelText('Libellé'), { target: { value: 'Restitution au déposant' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la référence' }));
    await waitFor(() => expect(fixture.heritage.command).toHaveBeenCalledWith('/references/MOTIF_SORTIE/RESTITUTION',
        { libelle: 'Restitution au déposant' }, expect.any(String), 'PUT'));
    await waitFor(() => expect(fixture.heritage.references).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
