import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ActionsMenu } from '../../src/ui/ActionsMenu';

it('les gestes rares sont rangés derrière « Autres actions » : cachés d’abord, montés dans tous les cas', () => {
    render(<ActionsMenu><button>Reclasser</button></ActionsMenu>);
    const trigger = screen.getByRole('button', { name: /Autres actions/ });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Reclasser' })).toBeNull();               // masqué : hors de l'arbre d'accessibilité
    expect(document.querySelector('.actions-menu-panel button')).toBeTruthy();               // mais monté
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Reclasser' })).toBeTruthy();
});

it('un clic ailleurs referme le menu ; un clic dedans non', () => {
    render(<div><span>ailleurs</span><ActionsMenu><button>Reclasser</button></ActionsMenu></div>);
    const trigger = screen.getByRole('button', { name: /Autres actions/ });
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Reclasser' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.mouseDown(screen.getByText('ailleurs'));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
});

it('le menu reste ouvert tant qu’une fenêtre ouverte depuis une action est affichée, et une action peut le refermer', () => {
    render(<ActionsMenu>{close => <>
        <button onClick={close}>Fermer le menu</button>
        <dialog open><button>Dans la fenêtre</button></dialog>
    </>}</ActionsMenu>);
    const trigger = screen.getByRole('button', { name: /Autres actions/ });
    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');                              // une fenêtre est ouverte dedans
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le menu' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
});
