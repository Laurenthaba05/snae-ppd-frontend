import React, { useState } from 'react';
import { useSession } from '../auth/session';
import type { Dossier } from '../core/types';
import { AddDocumentDialog } from './AddDocumentDialog';
import { DossierContents } from './DossierContents';
import { Fold } from './Fold';
import { DossierProfilePanel } from './RecordInfo';

export interface DossierOverviewProps {
    dossier: Dossier;
    mayAddDocument: boolean;
    mayAddFolder: boolean;
    mayEdit: boolean;
    onCreateFolder: () => void;
    onChanged: () => void;
    /** Les blocs qui décrivent le dossier (description, classement, mots-clés) : repliés sous le contenu. */
    children: React.ReactNode;
}

/** La fiche d'un dossier : son contenu d'abord, puis, repliées, les informations qui le décrivent. */
export function DossierOverview(props: DossierOverviewProps) {
    const { dossier: d, mayAddDocument, mayAddFolder, mayEdit, onCreateFolder, onChanged, children } = props;
    const { records, epoch } = useSession();
    const [adding, setAdding] = useState(false);
    // un document ajouté depuis ici : seul le contenu se relit, la fenêtre d'ajout reste ouverte
    const [revision, setRevision] = useState(0);
    return <>
        <DossierContents key={revision} dossier={d} reader={records!} session={epoch} mayAddDocument={mayAddDocument}
            mayAddFolder={mayAddFolder} onAddDocument={() => setAdding(true)} onCreateFolder={onCreateFolder} />
        <Fold title="À propos de ce dossier" hint="description, classement, mots-clés, producteur">
            {children}
            <DossierProfilePanel dossier={d} canEdit={mayEdit} onChanged={onChanged} />
        </Fold>
        {adding && <AddDocumentDialog into={{ dossierId: d.id, institutionId: d.institutionId, departmentId: d.departmentId }}
            onClose={() => setAdding(false)} onChanged={() => setRevision(n => n + 1)} />}
    </>;
}
