import React, { useState } from 'react';
import { label } from '../core/format';
import type { Institution } from '../core/types';
import { Badge } from '../ui/components';
import { FicheHead, TechnicalInfo } from '../ui/FicheHead';
import { Icon } from '../ui/icons';
import { InstitutionFichePanel, useInstitutionFiche } from '../ui/InstitutionFiche';
import { StatusDialog } from './Actions';
import { EntityForm } from './EntityForm';

/** La fiche d'une institution : son identité en tête, puis sa fiche de service d'archives ; version et identifiant restent repliés. */
export function InstitutionPage({ institution, editable, onChanged }: {
    institution: Institution;
    editable: boolean;
    onChanged: () => void;
}) {
    const [open, setOpen] = useState<'' | 'edit' | 'status'>('');
    const fiche = useInstitutionFiche(institution.id);
    const tutelle = fiche.data ? (fiche.data.tutelleNom ? <>Tutelle : {fiche.data.tutelleNom}</> : 'Tutelle non renseignée') : null;
    const close = () => setOpen('');
    return <>
        <FicheHead back={{ label: '← Retour aux institutions', to: '/app/institutions' }} mark={<Icon name="building" size={26} />}
            title={institution.nom}
            badges={<><Badge value={institution.status} /><Badge value={institution.typeInstitution}
                label={label('institutionType', institution.typeInstitution)} /></>}
            subline={<>Code {institution.code}{institution.sigle && <> · {institution.sigle}</>}{tutelle && <> · {tutelle}</>}</>}
            actions={editable && <>
                <button type="button" className="btn secondary" onClick={() => setOpen('edit')}>Modifier</button>
                <button type="button" className="btn secondary" onClick={() => setOpen('status')}>Changer le statut</button>
            </>} />
        {!editable && <p className="fiche-note">Modification indisponible : droits insuffisants ou institution archivée.</p>}
        <InstitutionFichePanel institutionId={institution.id} fiche={fiche} />
        <TechnicalInfo id={institution.id} version={institution.version} />
        {open === 'edit' && <EntityForm kind="institutions" entity={institution} onClose={close} onSuccess={onChanged} />}
        {open === 'status' && <StatusDialog kind="institutions" entity={institution} onClose={close} onSuccess={onChanged} />}
    </>;
}
