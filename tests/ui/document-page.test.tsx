import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { RecordDocument } from '../../src/core/types';

const DOC = '33333333-3333-4333-8333-333333333333';
const session = vi.hoisted(() => ({ epoch: 1, records: { lifecycle: vi.fn(), files: vi.fn() } }));
vi.mock('../../src/auth/session', () => ({ useSession: () => session }));
vi.mock('../../src/ui/FileContentDialog', () => ({
    FileContentBody: () => <p>contenu du fichier</p>,
    FileContentDialog: ({ preview }: { preview: boolean }) => <div role="dialog">{preview ? 'aperçu' : 'téléchargement'}</div>,
}));
vi.mock('../../src/ui/names', () => ({ EntityName: ({ kind }: { kind: string }) => <>nom de {kind}</> }));
vi.mock('../../src/ui/RecordInfo', () => ({
    DocumentTypeName: () => <>Arrêté</>, ClassificationName: () => <>Actes réglementaires</>, DossierLink: () => <>Comptes spéciaux</>,
    DocumentArchivalPanel: () => <p>archivage</p>, DocumentRelationsPanel: () => <p>relations</p>,
}));
vi.mock('../../src/ui/DocumentTypeProposal', () => ({ DocumentTypeProposalCard: () => <p>type proposé</p> }));
vi.mock('../../src/ui/DocumentTypeFollowUps', () => ({
    DocumentTypeFollowUpsCard: ({ onFillMetadata }: { onFillMetadata: () => void }) =>
        <button type="button" onClick={onFillMetadata}>remplir la fiche</button>,
}));
vi.mock('../../src/ui/ArchivalConcordancePanel', () => ({
    ArchivalConcordancePanel: ({ onStatus }: { onStatus: (valid: boolean) => void }) =>
        <button type="button" onClick={() => onStatus(false)}>état du contrôle</button>,
}));
vi.mock('../../src/pages/Metadata', () => ({ MetadataPanel: () => <p>métadonnées</p> }));
vi.mock('../../src/ui/ClassificationSuggestions', () => ({ ClassificationSuggestionsPanel: () => <p>propositions</p> }));
vi.mock('../../src/ui/DocumentCorrectionHistory', () => ({ DocumentCorrectionHistory: () => <p>corrections</p> }));
vi.mock('../../src/ui/LotCapture', () => ({ DocumentCaptureContext: () => <p>saisie</p> }));
vi.mock('../../src/ui/RecordActors', () => ({ ActorsPanel: () => <p>acteurs</p> }));
vi.mock('../../src/ui/Vocabularies', () => ({ DocumentFormPanel: () => <p>forme</p>, KeywordsPanel: () => <p>mots-clés</p> }));
import { DocumentFileCard } from '../../src/ui/DocumentFileCard';
import { DocumentOverview } from '../../src/ui/DocumentOverview';

const doc = (over: Partial<RecordDocument> = {}) => ({ id: DOC, reference: 'A/2026/0345', title: 'Arrêté', institutionId: 'i1',
    departmentId: null, typeDocumentId: 't', dossierId: null, classificationNodeId: null, destroyed: false, versionLock: 1,
    documentDate: '2026-04-02', language: null, extentQuantity: null, personalData: 'A_EVALUER', ...over }) as unknown as RecordDocument;
const file = { id: 'f1', originalFilename: 'arrete.pdf', size: 2048, mediaType: 'application/pdf', master: true,
    state: 'VALIDE', validatedAt: '2026-04-02T10:00:00Z' };
const page = (over: Partial<React.ComponentProps<typeof DocumentOverview>> = {}) =>
    <DocumentOverview document={doc()} cancelled={false} allowed={() => true} description={<p>description</p>}
        onChanged={() => {}} onShowTab={() => {}} {...over} />;

beforeEach(() => {
    session.records.lifecycle.mockReset().mockResolvedValue({ version: { id: 'v1' } });
    session.records.files.mockReset().mockResolvedValue([file]);
});

it('le fichier ne s’affiche que sur demande, puis se referme', async () => {
    render(<DocumentFileCard document={doc()} onShowFiles={() => {}} />);
    expect(await screen.findByText('arrete.pdf')).toBeTruthy();
    expect(screen.queryByText('contenu du fichier')).toBeNull();
    expect(screen.getByText('Chaque consultation du fichier est inscrite au journal.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voir le document ici' }));
    expect(screen.getByText('contenu du fichier')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer l’aperçu' }));
    expect(screen.queryByText('contenu du fichier')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Télécharger' }));
    expect(screen.getByRole('dialog').textContent).toBe('téléchargement');
});

it('sans fichier validé, la fiche le dit et mène aux fichiers', async () => {
    session.records.files.mockResolvedValue([{ ...file, validatedAt: null }]);
    const show = vi.fn();
    render(<DocumentFileCard document={doc()} onShowFiles={show} />);
    expect(await screen.findByText('Aucun fichier validé à consulter pour l’instant.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les fichiers et versions' }));
    expect(show).toHaveBeenCalled();
});

it('montre l’essentiel, replie le reste, et signale ce qui reste à faire sur l’archivage', async () => {
    const { container } = render(page());
    const essentials = screen.getByRole('region', { name: 'L’essentiel' });
    expect(within(essentials).getByText('Arrêté')).toBeTruthy();
    expect(within(essentials).getByText('Dans aucun dossier')).toBeTruthy();
    expect(within(essentials).getByText('Non classé')).toBeTruthy();
    expect(within(essentials).queryByText('Département')).toBeNull();
    const folds = [...container.querySelectorAll('details.fold')];
    expect(folds.map(f => f.querySelector('summary span')!.textContent)).toEqual(['Description, classement et mots-clés',
        'Fiche de métadonnées', 'Documents liés', 'Archivage et contrôle', 'Saisie, corrections et acteurs']);
    expect(folds.every(f => !f.hasAttribute('open'))).toBe(true);
    expect(screen.getByText('informations à compléter')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'état du contrôle' }));
    expect(screen.getByText('contrôle à faire')).toBeTruthy();
    await screen.findByText('arrete.pdf');
});

it('« remplir la fiche » ouvre la rubrique des métadonnées avant d’y descendre', async () => {
    const { container } = render(page());
    fireEvent.click(screen.getByRole('button', { name: 'remplir la fiche' }));
    expect(container.querySelector('#fiche-metadonnees')!.closest('details')!.hasAttribute('open')).toBe(true);
    await screen.findByText('arrete.pdf');
});

it('une saisie annulée ne propose ni fichier, ni suites du type, ni métadonnées', () => {
    render(page({ cancelled: true }));
    expect(screen.queryByRole('region', { name: 'Le document' })).toBeNull();
    expect(screen.queryByText('type proposé')).toBeNull();
    expect(screen.queryByText('Fiche de métadonnées')).toBeNull();
});
