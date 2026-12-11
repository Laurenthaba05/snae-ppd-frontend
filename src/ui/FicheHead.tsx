import React from 'react';
import { CopyId } from './components';
import { Fold } from './Fold';
import { navigate } from './navigation';
import './FicheHead.css';

/** Les initiales d'un nom (deux lettres au plus) : le repère d'une personne. */
export const initials = (name: string): string =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('');

/**
 * L'en-tête commun des fiches : le retour (facultatif),
 * un repère (initiales ou icône), le nom avec ses badges, une ligne d'identité et les gestes.
 * `back.label` porte sa flèche : « ← Retour aux utilisateurs ».
 */
export function FicheHead({ back, mark, round = false, title, badges, subline, actions }: {
    back?: { label: string; to: string };
    mark: React.ReactNode;
    round?: boolean;
    title: string;
    badges?: React.ReactNode;
    subline?: React.ReactNode;
    actions?: React.ReactNode;
}) {
    return <>
        {back && <button type="button" className="back-link" onClick={() => navigate(back.to)}>{back.label}</button>}
        <div className="page-head fiche-head">
            <span className={'fiche-mark' + (round ? ' round' : '')} aria-hidden="true">{mark}</span>
            <div className="fiche-identity">
                <div className="fiche-title"><h1>{title}</h1>{badges}</div>
                {subline && <p>{subline}</p>}
            </div>
            <div className="page-actions">{actions}</div>
        </div>
    </>;
}

/** La version et l'identifiant d'une fiche, repliés : on ne les cherche que pour un échange avec l'assistance. */
export function TechnicalInfo({ id, version }: { id: string; version: number }) {
    return <Fold title="Informations techniques" hint="version, identifiant">
        <div className="panel detail-card fiche-info">
            <dl>
                <div><dt>Version de la fiche</dt><dd>{version}</dd></div>
                <div><dt>Identifiant</dt><dd><CopyId value={id} /></dd></div>
            </dl>
        </div>
    </Fold>;
}
