import React from 'react';
import { Icon } from './icons';
import './ListNextStep.css';

/** Ce qu'une ligne de liste attend ensuite et de qui : une phrase, précédée d'une flèche, sous le détail de la ligne. */
export function NextStep({ text }: { text: string }) {
    return <p className="list-next-step"><Icon name="arrow" size={14} />{text}</p>;
}
