import React, { useState } from 'react';
import { useSession } from '../auth/session';
import type { Dossier } from '../core/types';
import { AddDocumentDialog } from './AddDocumentDialog';
import { DossierContents } from './DossierContents';
import { Icon } from './icons';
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
        <details className="dossier-about">
            <summary><Icon name="chevron" size={15} />À propos de ce dossier
                <small>description, classement, mots-clés, producteur</small></summary>
            {children}
            <DossierProfilePanel dossier={d} canEdit={mayEdit} onChanged={onChanged} />
        </details>
        {adding && <AddDocumentDialog into={{ dossierId: d.id, institutionId: d.institutionId, departmentId: d.departmentId }}
            onClose={() => setAdding(false)} onChanged={() => setRevision(n => n + 1)} />}
    </>;
}
