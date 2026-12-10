import React, { useState } from 'react';
import { MetadataPanel } from '../pages/Metadata';
import { infoGaps } from '../core/recordInfo';
import type { RecordDocument } from '../core/types';
import { ArchivalConcordancePanel } from './ArchivalConcordancePanel';
import { ClassificationSuggestionsPanel } from './ClassificationSuggestions';
import { DocumentCorrectionHistory } from './DocumentCorrectionHistory';
import { DocumentEssentials } from './DocumentEssentials';
import { DocumentFileCard } from './DocumentFileCard';
import { DocumentTypeFollowUpsCard } from './DocumentTypeFollowUps';
import { DocumentTypeProposalCard } from './DocumentTypeProposal';
import { Fold } from './Fold';
import { DocumentCaptureContext } from './LotCapture';
import { ActorsPanel } from './RecordActors';
import { DocumentArchivalPanel, DocumentRelationsPanel } from './RecordInfo';
import { DocumentFormPanel, KeywordsPanel } from './Vocabularies';
import './DocumentOverview.css';

const METADATA_ANCHOR = 'fiche-metadonnees';
/** La fiche de métadonnées est dans une rubrique repliée : on l'ouvre avant d'y descendre. */
function showMetadata() {
    const anchor = window.document.getElementById(METADATA_ANCHOR);
    anchor?.closest('details')?.setAttribute('open', '');
    anchor?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

export interface DocumentOverviewProps {
    document: RecordDocument;
    /** Saisie annulée : tout se lit, rien ne s'écrit. */
    cancelled: boolean;
    allowed: (permission: string) => boolean;
    /** « Description et contexte », construite par la fiche. */
    description: React.ReactNode;
    onChanged: () => void;
    onShowTab: (tab: string) => void;
}

/** La fiche d'un document : ce qu'il reste à faire, le fichier et l'essentiel ; le reste se déplie à la demande. */
export function DocumentOverview({ document: d, cancelled, allowed, description, onChanged, onShowTab }: DocumentOverviewProps) {
    const [metadataSaves, setMetadataSaves] = useState(0);
    const [concordanceValid, setConcordanceValid] = useState<boolean | null>(null);
    const read = allowed('DOCUMENT_READ');
    const describe = allowed('DOCUMENT_DESCRIPTION_UPDATE') && !d.destroyed;
    const gaps = d.destroyed ? [] : infoGaps({ language: d.language, extentQuantity: d.extentQuantity, personalData: d.personalData });
    const toDo = [gaps.length ? 'informations à compléter' : '', concordanceValid === false ? 'contrôle à faire' : ''].filter(Boolean);
    return <>
        {!cancelled && read && <>
            <DocumentTypeProposalCard documentId={d.id} version={d.versionLock} onChanged={onChanged} />
            <DocumentTypeFollowUpsCard documentId={d.id} version={d.versionLock} refreshKey={metadataSaves}
                onChanged={onChanged} onFillMetadata={showMetadata} onShowCircuit={() => onShowTab('workflow')} />
        </>}
        <div className="document-overview">
            {!cancelled && read && allowed('FILE_CONTENT_DOWNLOAD')
                && <DocumentFileCard document={d} onShowFiles={() => onShowTab('files')} />}
            <DocumentEssentials document={d} />
        </div>
        <Fold title="Description, classement et mots-clés">
            {description}
            {!cancelled && allowed('CLASSIFICATION_READ') && <ClassificationSuggestionsPanel kind="documents" id={d.id}
                canAccept={allowed('DOCUMENT_CLASSIFY')} onChanged={onChanged} />}
            {read && <DocumentFormPanel documentId={d.id} canEdit={describe} />}
            {read && <KeywordsPanel kind="DOCUMENT" objectId={d.id} institutionId={d.institutionId} canEdit={describe} />}
        </Fold>
        {!cancelled && allowed('DOCUMENT_METADATA_READ') && <Fold title="Fiche de métadonnées">
            <div id={METADATA_ANCHOR}><MetadataPanel documentId={d.id} onSaved={() => setMetadataSaves(n => n + 1)} /></div>
        </Fold>}
        <Fold title="Documents liés">
            <DocumentRelationsPanel document={d} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')} />
        </Fold>
        <Fold title="Archivage et contrôle" status={toDo}>
            <DocumentArchivalPanel document={d} canEdit={allowed('DOCUMENT_DESCRIPTION_UPDATE')} onChanged={onChanged} />
            <ArchivalConcordancePanel documentId={d.id} onStatus={setConcordanceValid} />
        </Fold>
        <Fold title="Saisie, corrections et acteurs">
            <DocumentCaptureContext documentId={d.id} />
            {read && <DocumentCorrectionHistory documentId={d.id} version={d.versionLock} />}
            {!cancelled && read && <details className="f3-contract-details"><summary>Acteurs du document</summary>
                <ActorsPanel documentId={d.id} document={d} /></details>}
        </Fold>
    </>;
}
