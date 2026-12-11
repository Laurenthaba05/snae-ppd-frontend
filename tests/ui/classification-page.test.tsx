import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ClassificationNode, Me } from '../../src/core/types';

const INSTITUTION = '42345678-1234-4234-8234-123456789012';
const fixture = vi.hoisted(() => ({
    epoch: 1,
    me: null as Me | null,
    scope: { institutionId: '42345678-1234-4234-8234-123456789012' },
    classification: { nodes: vi.fn(), command: vi.fn() }
}));
vi.mock('../../src/auth/session', () => ({ useSession: () => fixture }));
vi.mock('../../src/ui/workspace', () => ({ useWorkspace: () => ({ scope: fixture.scope }) }));
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: () => null }));
vi.mock('../../src/ui/ClassificationSuggestions', () => ({ ClassificationKeywordsButton: () => null }));
import { ClassificationPage } from '../../src/pages/Classification';

const node = (id: string, institutionId: string | null, code: string, libelle: string): ClassificationNode => ({
    id, parentId: null, institutionId, code, libelle, description: null, typeNoeud: 'SERIE', statut: 'ACTIF', ordre: null,
    dateDebutValidite: null, dateFinValidite: null, versionLock: 0
});
const manager = (permission: string): Me => ({
    user: { status: 'ACTIF', accountType: 'USER' },
    grants: [{ permission, scope: 'INSTITUTION', institutionId: INSTITUTION, expiresAt: null }]
} as unknown as Me);
const row = (libelle: string) => screen.getByText(libelle).closest('tr')!;

beforeEach(() => {
    fixture.classification.nodes.mockResolvedValue([
        node('national', null, '1', 'Plan national'), node('own', INSTITUTION, '2', 'Rubrique de l’institution')
    ]);
});

it('modifier et déplacer ne sont proposés que sur les rubriques que l’on peut gérer', async () => {
    fixture.me = manager('CLASSIFICATION_MANAGE');
    render(<ClassificationPage/>);

    await screen.findByText('Rubrique de l’institution');
    expect(within(row('Rubrique de l’institution')).getByRole('button', { name: 'Modifier' })).toBeTruthy();
    expect(within(row('Rubrique de l’institution')).getByRole('button', { name: 'Déplacer' })).toBeTruthy();
    expect(within(row('Plan national')).queryByRole('button', { name: 'Modifier' })).toBeNull();
    expect(within(row('Plan national')).queryByRole('button', { name: 'Désactiver' })).toBeNull();
    expect(within(row('Rubrique de l’institution')).getByRole('button', { name: 'Désactiver' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importer un plan' })).toBeTruthy();
});

it('sans droit de gestion, le plan se lit sans aucune action', async () => {
    fixture.me = manager('CLASSIFICATION_READ');
    render(<ClassificationPage/>);

    await screen.findByText('Plan national');
    expect(screen.queryByRole('button', { name: 'Modifier' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Importer un plan' })).toBeNull();
});
