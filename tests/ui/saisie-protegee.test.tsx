import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Modal } from '../../src/ui/components';

// Échap et la croix ne jettent pas une saisie sans le dire ; sans saisie, la fenêtre se ferme aussitôt.
function Dialog({ onClose, saved, submit = true }: { onClose: () => void; saved?: boolean; submit?: boolean }) {
    const [title, setTitle] = useState('');
    return <Modal title="Essai" onClose={onClose} saved={saved}><form onSubmit={e => e.preventDefault()}>
        <input aria-label="Titre" value={title} onChange={e => setTitle(e.target.value)} />
        <input aria-label="Filtrer" type="search" />
        {submit && <button type="submit">Enregistrer</button>}
        <button type="button" onClick={onClose}>Annuler</button>
    </form></Modal>;
}
const cross = () => screen.getByRole('button', { name: 'Fermer' });
const type = (text: string) => fireEvent.change(screen.getByLabelText('Titre'), { target: { value: text } });
const escape = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

it('le curseur est sur le premier champ, pas sur la croix', () => {
    render(<Dialog onClose={() => {}} />);
    expect(document.activeElement).toBe(screen.getByLabelText('Titre'));
});

it('sans saisie, la croix et Échap ferment tout de suite ; une recherche n’est pas une saisie', () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Filtrer'), { target: { value: 'ab' } });
    fireEvent.click(cross());
    escape();
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('après une saisie, la fenêtre demande avant de fermer ; on peut continuer ou jeter', () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    type('Décision');
    fireEvent.click(cross());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer la saisie' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect((screen.getByLabelText('Titre') as HTMLInputElement).value).toBe('Décision');
    escape();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    escape();                                             // second Échap : on revient à la saisie, on ne la jette pas
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer sans enregistrer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
});

it('le bouton « Annuler » du formulaire reste un choix immédiat', () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    type('x');
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onClose).toHaveBeenCalledTimes(1);
});

it('une fois enregistré, ou sans bouton d’envoi, rien à demander', () => {
    const saved = vi.fn();
    const first = render(<Dialog onClose={saved} saved />);
    type('x'); fireEvent.click(cross());
    expect(saved).toHaveBeenCalledTimes(1);
    first.unmount();
    const consult = vi.fn();
    render(<Dialog onClose={consult} submit={false} />);
    type('x'); fireEvent.click(cross());
    expect(consult).toHaveBeenCalledTimes(1);
});

it('si le navigateur ferme la fenêtre de lui-même (second Échap d’affilée), elle se rouvre avec la saisie', () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    type('Décision');
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    dialog.removeAttribute('open');                      // ce que fait le navigateur, sans demander
    fireEvent(dialog, new Event('close'));
    expect(dialog.hasAttribute('open')).toBe(true);
    expect((screen.getByLabelText('Titre') as HTMLInputElement).value).toBe('Décision');
    expect(onClose).not.toHaveBeenCalled();
});
