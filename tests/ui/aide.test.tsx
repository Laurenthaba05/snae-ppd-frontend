import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

// La page d'aide : des fiches « Comment faire » qui se déplient, un bouton pour commencer (selon les droits), les mots courants,
// et ce qui sert à l'assistance technique replié.
const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock('../../src/ui/navigation', () => nav);
vi.mock('../../src/ui/ResourceDetails', () => ({ ResourceDetailsButton: ({ label }: { label: string }) => <button>{label}</button> }));
import { HelpPage } from '../../src/pages/Help';

beforeEach(() => nav.navigate.mockReset());

it('les sept fiches sont là et la première est ouverte', () => {
    render(<HelpPage />);
    const fiches = Array.from(document.querySelectorAll('details.howto'));
    expect(fiches).toHaveLength(7);
    expect((fiches[0] as HTMLDetailsElement).open).toBe(true);
    expect((fiches[1] as HTMLDetailsElement).open).toBe(false);
    expect(fiches.map(f => f.querySelector('summary strong')!.textContent)).toEqual([
        'Ajouter un document', 'Numériser un document papier', 'Créer un dossier', 'Retrouver un document', 'Valider une tâche', 'Faire un versement', 'Mot de passe oublié'
    ]);
});

it('le bouton d’une fiche ouvre l’écran où commencer, formulaire ouvert quand il y en a un', () => {
    render(<HelpPage />);
    const first = document.querySelector('details.howto') as HTMLElement;
    fireEvent.click(within(first).getByRole('button', { name: 'Ajouter un document' }));
    expect(nav.navigate).toHaveBeenCalledWith('/app/documents?nouveau=1');
});

it('sans droit sur l’écran visé, la fiche reste lisible mais n’offre pas de bouton', () => {
    render(<HelpPage canGo={route => route !== 'documents'} />);
    const first = document.querySelector('details.howto') as HTMLElement;
    expect(within(first).getByText(/Choisissez le fichier sur votre poste/)).toBeTruthy();
    expect(within(first).queryByRole('button')).toBeNull();
});

it('la fiche du mot de passe oublié n’a pas de bouton : elle se lit depuis la page de connexion', () => {
    render(<HelpPage />);
    const fiches = Array.from(document.querySelectorAll('details.howto')) as HTMLElement[];
    expect(within(fiches[6]!).queryByRole('button')).toBeNull();
});

it('les mots courants donnent le terme français puis le sigle', () => {
    render(<HelpPage />);
    expect(screen.getByRole('heading', { name: 'Les mots courants' })).toBeTruthy();
    expect(screen.getByText('Empreinte numérique (SHA-256)')).toBeTruthy();
    expect(screen.getByText(/Si le fichier change, le code change/)).toBeTruthy();
    expect(screen.getByText('Lecture du texte (OCR)')).toBeTruthy();
});

it('l’assistance technique et la mention de version sont repliées, sans jargon de conception dans la partie visible', () => {
    render(<HelpPage />);
    const more = Array.from(document.querySelectorAll('details.help-more')) as HTMLDetailsElement[];
    expect(more).toHaveLength(2);
    expect(more.every(d => !d.open)).toBe(true);
    expect(within(more[0]!).getByText('Conflit (409)')).toBeTruthy();
    expect(within(more[0]!).getByRole('button', { name: 'Consulter l’état du service' })).toBeTruthy();
    const visible = document.querySelector('.howto-list')!.textContent! + document.querySelector('.glossary')!.textContent!;
    expect(visible).not.toMatch(/\/me\b|token|localStorage|F3|Recette/);
});
