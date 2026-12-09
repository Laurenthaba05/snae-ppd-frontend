import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './icons';
import './DocumentPage.css';

/**
 * « Autres actions » : les gestes rares d'une page rangés derrière un seul bouton, pour que le geste principal se voie.
 * Les actions restent montées même menu fermé : celles qui ouvrent une fenêtre la gardent.
 * Le menu ne se referme pas tant qu'une fenêtre est ouverte.
 * Les actions reçoivent `close` pour refermer le menu avant d'ouvrir une fenêtre qui n'est pas la leur.
 */
export function ActionsMenu({ label = 'Autres actions', children }: {
    label?: string;
    children: React.ReactNode | ((close: () => void) => React.ReactNode);
}) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const panel = useId();
    useEffect(() => {
        if (!open) return;
        const away = (event: MouseEvent) => {
            const inside = root.current?.contains(event.target as Node);
            if (!inside && !root.current?.querySelector('dialog[open]')) setOpen(false);
        };
        document.addEventListener('mousedown', away);
        return () => document.removeEventListener('mousedown', away);
    }, [open]);
    return <div className="actions-menu" ref={root}>
        <button type="button" className="btn secondary" aria-haspopup="true" aria-expanded={open} aria-controls={panel}
            onClick={() => setOpen(value => !value)}>
            {label} <Icon name={open ? 'chevronUp' : 'chevronDown'} size={15} />
        </button>
        <div id={panel} className="actions-menu-panel" hidden={!open}>
            {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
    </div>;
}
