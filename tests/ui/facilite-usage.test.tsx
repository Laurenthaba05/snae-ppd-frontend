import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// Les gestes courants en un minimum de clics : l'accueil ouvre directement le formulaire, et le formulaire commence par le fichier.
const INST = '97571d20-3f49-497e-a185-dac22208eb3f';
const fixture = vi.hoisted(() => ({
    epoch: 1, me: { user: { institutionId: '97571d20-3f49-497e-a185-dac22208eb3f' } } as unknown, allowed: true, path: '/app/documents', codification: null,
    classification: { nodes: vi.fn() }, records: { documents: vi.fn(), dossiers: vi.fn(), documentTypes: vi.fn(), command: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/core/policy', () => ({ can: () => fixture.allowed, canAnywhere: () => false, platform: () => false }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: { institutionId: INST, departmentId: null } }) }));
vi.mock('../../src/ui/navigation', () => ({ navigate: vi.fn(), usePath: () => fixture.path }));
vi.mock('../../src/ui/names', () => ({ EntityName: () => null, DocumentName: () => null }));
vi.mock('../../src/ui/ArchiveRecordPicker', () => ({ ArchiveRecordPicker: () => null }));
vi.mock('../../src/ui/ReferencePicker', () => ({ ReferencePicker: () => null }));
vi.mock('../../src/ui/InstitutionChoice', () => ({ InstitutionChoice: () => null }));
import { navigate } from '../../src/ui/navigation';
import { HomeView } from '../../src/pages/Dashboard';
import { RecordForm, titleFromFile } from '../../src/pages/RecordForm';
import { RecordCatalogPage } from '../../src/pages/Records';

const empty = { items: [], page: 0, size: 20, hasMore: false };
beforeEach(() => {
    fixture.epoch += 1; fixture.allowed = true; fixture.path = '/app/documents';
    fixture.classification.nodes.mockResolvedValue([]);
    fixture.records.documents.mockResolvedValue(empty); fixture.records.dossiers.mockResolvedValue(empty); fixture.records.documentTypes.mockResolvedValue([]);
    vi.mocked(navigate).mockReset();
});

it('depuis l’accueil, « Ajouter un document » et « Créer un dossier » ouvrent directement le formulaire', () => {
    render(<HomeView data={null} loading={false} name="Mariama" canGo={() => true} />);
    const quick = screen.getByRole('region', { name: 'Actions rapides' });
    // le raccourci dit aussi ce qu’on peut y déposer
    fireEvent.click(within(quick).getByRole('button', { name: /^Ajouter un document.*Texte, image, son, vidéo$/ }));
    expect(navigate).toHaveBeenLastCalledWith('/app/documents?nouveau=1');
    fireEvent.click(within(quick).getByRole('button', { name: 'Créer un dossier' }));
    expect(navigate).toHaveBeenLastCalledWith('/app/dossiers?nouveau=1');
    fireEvent.click(within(quick).getByRole('button', { name: 'Recherche avancée' }));
    expect(navigate).toHaveBeenLastCalledWith('/app/recherche');
});

it('l’accueil ne propose que les gestes permis, et les place avant les chiffres', () => {
    const view = render(<HomeView data={null} loading={false} name="Mariama" canGo={() => true} canCreate={() => false} />);
    const quick = screen.getByRole('region', { name: 'Actions rapides' });
    expect(within(quick).queryByRole('button', { name: /^Ajouter un document/ })).toBeNull();
    expect(within(quick).queryByRole('button', { name: 'Créer un dossier' })).toBeNull();
    expect(within(quick).getByRole('button', { name: 'Recherche avancée' })).toBeTruthy();
    const indicators = screen.getByRole('region', { name: 'Indicateurs clés' });
    expect(quick.compareDocumentPosition(indicators) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    view.unmount();
    render(<HomeView data={null} loading={false} name="Mariama" canGo={() => false} />);
    expect(screen.queryByRole('region', { name: 'Actions rapides' })).toBeNull();
});

it('l’adresse « ?nouveau=1 » ouvre le formulaire puis se nettoie', async () => {
    fixture.path = '/app/documents?nouveau=1';
    render(<RecordCatalogPage kind="documents" />);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(navigate).toHaveBeenCalledWith('/app/documents', { replace: true });
});

it('sans le droit de créer, « ?nouveau=1 » n’ouvre rien', async () => {
    fixture.path = '/app/dossiers?nouveau=1'; fixture.allowed = false;
    render(<RecordCatalogPage kind="dossiers" />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/app/dossiers', { replace: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('le titre proposé vient du nom du fichier, sans extension ni tirets bas', () => {
    expect(titleFromFile('Rapport_annuel__2025.pdf')).toBe('Rapport annuel 2025');
    expect(titleFromFile('Décision du conseil.docx')).toBe('Décision du conseil');
    expect(titleFromFile('sans-extension')).toBe('sans-extension');
});

it('choisir un fichier remplit le titre, sans jamais remplacer un titre saisi', async () => {
    render(<RecordForm kind="documents" onClose={() => {}} onCreated={() => {}} />);
    const dialog = await screen.findByRole('dialog');
    const file = within(dialog).getByLabelText(/^Fichier/) as HTMLInputElement;
    const title = within(dialog).getByLabelText(/^Titre/) as HTMLInputElement;
    const pick = (name: string) => fireEvent.change(file, { target: { files: [new File(['x'], name)] } });
    pick('Note_de_service.pdf');
    expect(title.value).toBe('Note de service');
    pick('Autre_note.pdf');                                   // le titre était proposé : il suit le nouveau fichier
    expect(title.value).toBe('Autre note');
    fireEvent.change(title, { target: { value: 'Mon titre' } });
    pick('Troisieme.pdf');                                    // le titre a été saisi : on le garde
    expect(title.value).toBe('Mon titre');
});

it('le formulaire montre d’abord l’essentiel : le fichier en tête, le reste dans « Informations complémentaires »', async () => {
    render(<RecordForm kind="documents" onClose={() => {}} onCreated={() => {}} />);
    const dialog = await screen.findByRole('dialog');
    const more = within(dialog).getByText('Informations complémentaires').closest('details') as HTMLDetailsElement;
    expect(more.open).toBe(false);
    for (const label of [/^Origine/, /^Date du document/, /^Description/, /^Rubrique du plan de classement/]) expect(more.contains(within(dialog).getByLabelText(label, { selector: 'input,select,textarea' }))).toBe(true);
    for (const label of [/^Titre/, /^Confidentialité/]) expect(more.contains(within(dialog).getByLabelText(label, { selector: 'input,select' }))).toBe(false);
    const inputs = Array.from(dialog.querySelectorAll('form input, form select'));
    expect((inputs[0] as HTMLInputElement).type).toBe('file');
    expect(dialog.textContent).toContain('Texte, image, son ou vidéo : tous les formats sont acceptés.');
});

it('« Voir mes tâches » mène à la boîte des tâches, et aucun lien ne promet ce qui n’existe pas', () => {
    const view = render(<HomeView data={null} loading={false} name="Mariama" canGo={() => true} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes tâches' }));
    expect(navigate).toHaveBeenLastCalledWith('/app/taches');
    expect(screen.queryByText('Foire aux questions')).toBeNull();
    view.unmount();
    render(<HomeView data={null} loading={false} name="Mariama" canGo={route => route !== 'taches'} />);
    expect(screen.queryByRole('button', { name: 'Voir mes tâches' })).toBeNull();
});
