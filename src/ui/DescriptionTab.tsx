import React from 'react';
import { DossierOverview, type DossierOverviewProps } from './DossierOverview';

type Props = Omit<DossierOverviewProps, 'dossier'> & { dossier: DossierOverviewProps['dossier'] | null };

/** Le premier onglet d'une fiche : un document montre ses blocs tels quels ; un dossier montre d'abord ce qu'il contient. */
export function DescriptionTab({ dossier, children, ...actions }: Props) {
    return dossier ? <DossierOverview dossier={dossier} {...actions}>{children}</DossierOverview> : <>{children}</>;
}
