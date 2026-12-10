import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { DocumentCommunicability, RedactionZone } from '../core/communicability';
import { inForce } from '../core/publicVisibility';
import type { AccessRestriction, LegalStatus, Publication, RecordDocument } from '../core/types';
import { DocumentCommunicabilityPanel } from './Communicability';
import { Fold } from './Fold';
import { PublicVisibility } from './PublicVisibility';
import { PublicationPanel, PublishDialog, usePublicationRights } from './RecordPublication';
import { RedactionPanel } from './Redaction';
import { AccessRestrictions, LegalStatuses } from './RightsSections';
import { useSession } from '../auth/session';
import { useWorkspace } from './workspace';
import { can } from '../core/policy';
import './DocumentAccess.css';

interface Facts {
    publications?: Publication[];
    restrictions?: AccessRestriction[];
    zones?: RedactionZone[];
    statuses?: LegalStatus[];
    communicability?: DocumentCommunicability;
}

/** Ce que chaque rubrique a lu, pour le résumer ; « changes » monte quand un geste a modifié l'une d'elles. */
function useFacts() {
    const [facts, setFacts] = useState<Facts>({});
    const [changes, setChanges] = useState(0);
    const [delays, setDelays] = useState(0);
    const seen = useRef<Partial<Record<keyof Facts, string>>>({});
    const report = useCallback(<K extends keyof Facts>(name: K, value: Facts[K]) => {
        const text = JSON.stringify(value);
        if (seen.current[name] !== undefined && seen.current[name] !== text) {
            setChanges(n => n + 1);
            // un délai appliqué ou retiré pose ou annule une restriction
            if (name === 'communicability') setDelays(n => n + 1);
        }
        seen.current[name] = text;
        setFacts(known => ({ ...known, [name]: value }));
    }, []);
    const reports = useMemo(() => ({
        publications: (list: Publication[]) => report('publications', list),
        restrictions: (list: AccessRestriction[]) => report('restrictions', list),
        zones: (list: RedactionZone[]) => report('zones', list),
        statuses: (list: LegalStatus[]) => report('statuses', list),
        communicability: (view: DocumentCommunicability) => report('communicability', view)
    }), [report]);
    return { facts, changes, delays, reports };
}

/** La ligne d'état d'une rubrique, lisible sans l'ouvrir. */
function hints(facts: Facts) {
    const published = facts.publications?.filter(p => p.statut === 'PUBLIEE').length;
    const open = facts.restrictions?.filter(r => inForce(r)).length;
    const hidden = facts.zones?.filter(z => z.status === 'ACTIVE').length;
    const statuses = facts.statuses?.length;
    return {
        publications: published === undefined ? undefined : published ? `${published} en cours` : 'aucune en cours',
        restrictions: open === undefined ? undefined : open ? `${open} en cours` : 'aucune en cours',
        communicability: !facts.communicability ? undefined
            : facts.communicability.current?.label ?? 'aucun délai appliqué',
        zones: hidden === undefined ? undefined : hidden ? `${hidden} zone${hidden > 1 ? 's' : ''}` : 'aucune zone',
        statuses: statuses === undefined ? undefined : statuses ? `${statuses} statut${statuses > 1 ? 's' : ''}` : 'aucun statut'
    };
}

export interface DocumentAccessProps {
    document: RecordDocument;
    /** L'institution qui gère aujourd'hui le document (celle des délais et des occultations). */
    institutionId?: string;
    holderInstitutionId?: string | null;
    readsRights: boolean;
    readsPublications: boolean;
    onPublished: () => void;
}

/** L'onglet « Accès & diffusion » : d'abord ce que voit le public, puis les rubriques repliées. */
export function DocumentAccess(props: DocumentAccessProps) {
    const { document, institutionId, holderInstitutionId, readsRights, readsPublications, onPublished } = props;
    const { me } = useSession();
    const { scope } = useWorkspace();
    const { facts, changes, delays, reports } = useFacts();
    const [publishing, setPublishing] = useState(false);
    const [published, setPublished] = useState(0);
    const [pageAsked, setPageAsked] = useState(false);
    const target = {
        documentVersion: document.versionLock, institutionId: document.institutionId, departmentId: document.departmentId,
        holderInstitutionId
    };
    const { canManage, canApprovePublic } = usePublicationRights(target);
    const canRestrict = can(me, 'RIGHTS_RESTRICTION_MANAGE', scope);
    const destroyed = !!document.destroyed;
    const hint = hints(facts);
    return <div className="document-access">
        <PublicVisibility documentId={document.id} document={document} facts={facts} destroyed={destroyed}
            revision={`${document.versionLock}:${changes}`}
            onPublish={readsPublications && canManage ? () => setPublishing(true) : undefined}/>
        {readsPublications && <Fold title="Publications" hint={hint.publications}>
            <div className="panel">
                <PublicationPanel key={published} embedded documentId={document.id} confidentiality={document.confidentiality} {...target}
                    onPublished={onPublished} onList={reports.publications}/>
            </div>
        </Fold>}
        {readsRights && <>
            <Fold title="Restrictions d’accès" hint={hint.restrictions}>
                <div className="panel">
                    <AccessRestrictions documentId={document.id} reload={delays} onList={reports.restrictions}/>
                </div>
            </Fold>
            {institutionId && <>
                <Fold title="Délai de communicabilité" hint={hint.communicability}>
                    <div className="panel access-titled">
                        <DocumentCommunicabilityPanel documentId={document.id} institutionId={institutionId} canManage={canRestrict}
                            destroyed={destroyed} onView={reports.communicability}/>
                    </div>
                </Fold>
                <Fold title="Occultation de zones" hint={hint.zones} onToggle={open => { if (open) setPageAsked(true); }}>
                    <div className="panel access-titled">
                        <RedactionPanel documentId={document.id} canManage={canRestrict} destroyed={destroyed} showPage={pageAsked}
                            onZones={reports.zones}/>
                    </div>
                </Fold>
            </>}
            <Fold title="Statuts juridiques et droits d’auteur" hint={hint.statuses}>
                <div className="panel">
                    <LegalStatuses documentId={document.id} onList={reports.statuses}/>
                </div>
            </Fold>
        </>}
        {publishing && <PublishDialog documentId={document.id} confidentiality={document.confidentiality}
            documentVersion={document.versionLock} canApprovePublic={canApprovePublic} onClose={() => setPublishing(false)}
            onSuccess={() => { setPublished(n => n + 1); onPublished(); }}/>}
    </div>;
}
