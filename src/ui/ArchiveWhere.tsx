import React, { useState } from 'react';
import { RelocateDialog, VerifyDialog } from './HeritagePlacement';
import { GAP_NEXT_STEPS, PRESENCE_SHORT, dayText, gapLabel, gapTone, placementSummary, worstGap } from '../core/placement';
import type { ArchivePlacement, StoragePlace } from '../core/types';

/**
 * « Où est-elle ? », en tête de la fiche d'une archive : ce qui cloche, sa place, l'endroit où on l'a vue,
 * ce qu'il reste à faire et le bouton pour le faire.
 * Quand tout va bien, l'encadré tient en quelques mots.
 */
export function ArchiveWhere({ placement, canVerify, canRelocate, onChanged }: {
    placement: ArchivePlacement;
    canVerify: boolean;
    canRelocate: boolean;
    onChanged: () => void;
}) {
    const [dialog, setDialog] = useState<'verify' | 'relocate' | null>(null);
    const worst = worstGap(placement.ecarts);
    const source = placement.actuel.source;
    const out = source === 'EN_SORTIE';
    const elsewhere = source === 'CONSTATE_AILLEURS';
    const tone = worst ? gapTone(worst) || 'wait' : out ? 'wait' : 'ok';
    const check = placement.derniereVerification;
    // rien ne cloche et la présence est constatée : le titre dit tout, avec le chemin en dessous
    const calm = tone === 'ok' && Boolean(check);
    const title = worst ? gapLabel(worst) : out ? 'Sortie de réserve' : 'À sa place';
    const outHint = out ? 'Archive sortie : enregistrez son retour d’abord' : undefined;
    return <section className={'fiche-where ' + tone} aria-label={'Emplacement de ' + placement.cote}>
        <h4>{title}{calm && check
            && <span>, vérifiée le {dayText(check.verifieLe)}{check.verifiePar && ' par ' + check.verifiePar}</span>}</h4>
        {/* trouvée ailleurs : les deux emplacements ci-dessous le disent mieux qu'une phrase */}
        {!elsewhere && !calm && <p className="fiche-sentence">{placementSummary(placement)}</p>}
        <dl className="fiche-places">
            <div><dt className={calm ? 'sr-only' : undefined}>Sa place</dt>
                <dd><Place place={placement.habituel} />{!placement.habituel.actif && <small>Unité inactive</small>}</dd></div>
            {elsewhere && placement.actuel.unite && <div><dt>Vue dans</dt><dd><Place place={placement.actuel.unite} /></dd></div>}
        </dl>
        {placement.ecarts.length > 0
            && <ul className="fiche-steps">{placement.ecarts.map(gap => <li key={gap}>{GAP_NEXT_STEPS[gap]}</li>)}</ul>}
        {calm ? check?.note && <p className="fiche-check">{check.note}</p> : <p className="fiche-check">
            {check ? <>
                <span>Dernier constat : </span><span>{PRESENCE_SHORT[check.resultat]}</span>
                <span> le {dayText(check.verifieLe)}</span>
                {check.verifiePar && <span> par {check.verifiePar}</span>}
                {!check.valide && <span> · ne vaut plus : l’archive a été déplacée depuis</span>}
                {check.note && <span> · {check.note}</span>}
            </> : 'Présence jamais vérifiée'}
        </p>}
        {(canVerify || canRelocate) && <div className="table-actions fiche-actions">
            {canVerify && <button type="button" className={'btn small ' + (worst ? 'primary' : 'secondary')} disabled={out} title={outHint}
                onClick={() => setDialog('verify')}>Vérifier la présence</button>}
            {canRelocate && <button type="button" className="btn small secondary" disabled={out} title={outHint}
                onClick={() => setDialog('relocate')}>Changer l’emplacement</button>}
        </div>}
        {dialog === 'verify' && <VerifyDialog placement={placement} onClose={() => setDialog(null)} onDone={onChanged} />}
        {dialog === 'relocate'
            && <RelocateDialog placement={placement} canVerify={canVerify} onClose={() => setDialog(null)} onDone={onChanged} />}
    </section>;
}

function Place({ place }: { place: StoragePlace }) {
    return <>{place.localisation.length > 0 && <span>{place.localisation.join(' › ')}</span>}<code>{place.cote}</code></>;
}
