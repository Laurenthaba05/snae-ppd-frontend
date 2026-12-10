import React, { useCallback, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { currentEvent } from '../core/retentionSituation';
import type { LegalHold, RecordDocument, RetentionEvent, RetentionPlanning } from '../core/types';
import { HeritagePanel } from '../pages/Heritage';
import { DocumentTransferNotice } from './ArchiveTransfers';
import { Notice, useResource } from './components';
import { ArkPanel } from './Dissemination';
import { Fold } from './Fold';
import { DocumentIntermediateNotice } from './Intermediate';
import { DocumentPremisPanel } from './PreservationPlanning';
import { LegalHoldsPanel, RetentionDetail } from './RecordRetention';
import { RetentionCard } from './RetentionCard';
import { ConfigureRetentionRuleDialog } from './RetentionRuleDialog';
import { DocumentSamplingNotice } from './SamplingCampaigns';
import './DocumentConservation.css';

/** Ce que la personne a le droit de voir et de faire dans cet onglet. */
export interface ConservationReads {
    retention: boolean;
    holds: boolean;
    heritage: boolean;
    ark: boolean;
    arkManage: boolean;
    premis: boolean;
    premisManage: boolean;
    packages: boolean;
}

export interface DocumentConservationProps {
    document: RecordDocument;
    /** L'institution et le service qui gèrent aujourd'hui le document. */
    institutionId: string;
    departmentId?: string | null;
    reads: ConservationReads;
    onDocumentChanged: () => void;
}

/** Les échéances et ce qui manque, lus une fois pour la carte et pour le détail. */
function useRetention(documentId: string, businessStatus: string, enabled: boolean) {
    const { retention, epoch } = useSession();
    const [revision, setRevision] = useState(0);
    const changed = useCallback(() => setRevision(n => n + 1), []);
    const events = useResource<RetentionEvent[]>(
        s => enabled ? retention!.documentEvents(documentId, s) : Promise.resolve([]),
        `retention-events:${documentId}:${enabled}:${revision}:${epoch}`);
    const planning = useResource<RetentionPlanning | null>(
        s => enabled ? retention!.planning(documentId, s) : Promise.resolve(null),
        `retention-planning:${documentId}:${businessStatus}:${enabled}:${revision}:${epoch}`);
    return { events, planning, revision, changed };
}

function count(n: number | undefined, none: string, one: string, many: string) {
    return n === undefined ? undefined : n === 0 ? none : `${n} ${n > 1 ? many : one}`;
}

/** L'onglet « Conservation » : jusqu'à quand garder le document et quel est le prochain geste, puis les rubriques repliées. */
export function DocumentConservation(props: DocumentConservationProps) {
    const { document, institutionId, departmentId, reads, onDocumentChanged } = props;
    const id = document.id;
    const { events, planning, revision, changed } = useRetention(id, document.businessStatus, reads.retention);
    const [holds, setHolds] = useState<LegalHold[]>();
    const [heritage, setHeritage] = useState<number>();
    const [ark, setArk] = useState<boolean>();
    const [premisAsked, setPremisAsked] = useState(false);
    const [configuring, setConfiguring] = useState(false);
    const [ruleNotice, setRuleNotice] = useState<string | null>(null);
    const seen = useRef<string | undefined>(undefined);
    const reportHolds = useCallback((list: LegalHold[]) => {
        const text = JSON.stringify(list);
        // un gel ouvert ou levé suspend ou reprend les échéances
        if (seen.current !== undefined && seen.current !== text) changed();
        seen.current = text;
        setHolds(list);
    }, [changed]);
    const active = holds?.filter(h => h.status === 'ACTIF').length;
    const noRule = !!planning.data?.blockers.some(b => b === 'NO_APPLICABLE_RULE' || b === 'RULES_AMBIGUOUS');
    const offeredAbove = noRule && !currentEvent(events.data ?? []);

    return <div className="document-conservation">
        {reads.retention && <RetentionCard documentId={id} dossierId={document.dossierId ?? null}
            businessStatus={document.businessStatus} events={events} planning={planning} held={!!active} revision={revision}
            onChanged={changed} onDocumentChanged={onDocumentChanged} onConfigureRule={() => setConfiguring(true)}>
            <DocumentIntermediateNotice documentId={id}/>
            <DocumentTransferNotice documentId={id}/>
            <DocumentSamplingNotice documentId={id}/>
        </RetentionCard>}
        {ruleNotice && <Notice>{ruleNotice}</Notice>}
        {reads.holds && <Fold title="Gels légaux"
            hint={active === undefined ? undefined : active ? `${active} en cours` : 'aucun en cours'}>
            <div className="fold-titled">
                <LegalHoldsPanel documentId={id} institutionId={institutionId} departmentId={departmentId} onList={reportHolds}/>
            </div>
        </Fold>}
        {reads.retention && <Fold title="Échéances et décisions en détail"
            hint={count(events.data?.length, 'aucune échéance', 'échéance', 'échéances')}>
            <RetentionDetail documentId={id} events={events} revision={revision} onChanged={changed}
                onConfigureRule={offeredAbove ? undefined : () => setConfiguring(true)}/>
        </Fold>}
        {reads.heritage && <Fold title="Lieux, événements, sujets et textes"
            hint={count(heritage, 'rien d’associé', 'élément', 'éléments')}>
            <div className="fold-titled"><HeritagePanel documentId={id} onCount={setHeritage}/></div>
        </Fold>}
        {reads.ark && <Fold title="Identifiant pérenne (ARK)" hint={ark === undefined ? undefined : ark ? 'attribué' : 'non attribué'}>
            <div className="fold-titled">
                <ArkPanel objectType="DOCUMENT" objectId={id} institutionId={institutionId} canManage={reads.arkManage} onValue={setArk}/>
            </div>
        </Fold>}
        {reads.premis && <Fold title="Description technique (PREMIS)" hint="formats, droits, paquets"
            onToggle={open => { if (open) setPremisAsked(true); }}>
            {premisAsked && <div className="fold-titled"><DocumentPremisPanel documentId={id} reference={document.reference}
                canManage={reads.premisManage} canExport={reads.packages}/></div>}
        </Fold>}
        {configuring && <ConfigureRetentionRuleDialog onClose={() => setConfiguring(false)} onSuccess={code => {
            setRuleNotice(`La règle ${code} est active. Elle s’applique aux documents qui correspondent à ses types et rubriques ; \
la situation de ce document est mise à jour ci-dessus.`);
            changed();
        }}/>}
    </div>;
}
