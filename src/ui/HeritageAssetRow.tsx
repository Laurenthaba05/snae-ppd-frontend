import React from 'react';
import { Badge } from './components';
import { ListRow } from './CatalogList';
import type { RowView } from './CatalogList';
import { Icon } from './icons';
import { DESCRIPTION_LABELS, ETAT_LABELS, PRISE_EN_CHARGE_LABELS, dateText, label } from '../core/heritageAssets';
import { categoryIcon, chargeWorthSaying, etatTone, originalState, worthSaying } from '../core/heritagePage';
import type { HeritageAssetSummary } from '../core/types';

/** Les morceaux de la ligne grise, séparés par un point médian ; chaque morceau reste un texte à part, pour se traduire seul. */
function Dotted({ parts }: { parts: React.ReactNode[] }) {
    return <>{parts.filter(Boolean).map((part, index) => <React.Fragment key={index}>{index > 0 && ' · '}{part}</React.Fragment>)}</>;
}

function OriginalTag({ asset }: { asset: HeritageAssetSummary }) {
    const state = originalState(asset);
    if (state.kind === 'digital') return <span className="tag">Numérique</span>;
    if (state.kind === 'linked') return <span className="tag">{state.count} {state.count > 1 ? 'reliés' : 'relié'}</span>;
    return <span className="tag asset-unplaced">Non localisé</span>;
}

/** Ce que la ligne d'un bien montre d'abord : le bien, son état de description, son état matériel et son original. */
function describe(asset: HeritageAssetSummary, categoryLabel: string): RowView {
    const blocking = asset.lacunesBloquantes;
    return {
        mark: <Icon name={categoryIcon(asset.categorie)} size={19} />, round: false, title: asset.intitule,
        warnings: blocking > 0 ? [`${blocking} ${blocking > 1 ? 'manques à combler' : 'manque à combler'}`] : [],
        subline: <Dotted parts={[asset.identifiant, asset.numeroInventaire && <>Inv. {asset.numeroInventaire}</>, categoryLabel,
            dateText(asset.precisionDate, asset.dateDebut, asset.dateFin, asset.dateTexte),
            chargeWorthSaying(asset.statutPriseEnCharge) && label(PRISE_EN_CHARGE_LABELS, asset.statutPriseEnCharge)]} />,
        side: <>
            <Badge value={asset.statutDescription} label={label(DESCRIPTION_LABELS, asset.statutDescription)} />
            {worthSaying(asset.etatMateriel) &&
                <span className={'tag ' + etatTone(asset.etatMateriel)}>{label(ETAT_LABELS, asset.etatMateriel)}</span>}
            <OriginalTag asset={asset} />
        </>
    };
}

/** Une ligne de la liste des biens : toute la ligne ouvre la fiche. */
export function AssetRow({ asset, categoryLabel, onOpen }: { asset: HeritageAssetSummary; categoryLabel: string; onOpen: () => void }) {
    return <ListRow view={describe(asset, categoryLabel)} onOpen={onOpen} />;
}
