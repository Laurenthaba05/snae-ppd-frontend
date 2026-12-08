import { dispositionReadPermissions } from '../core/screenAccess';
import { RetentionNotificationDetail } from '../ui/RetentionNotificationDetail';
import { LegalHoldDialog } from '../ui/LegalHoldDialog';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { can } from '../core/policy';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Badge, formatDate } from '../ui/components';
import { EventDispositions, ReleaseHoldDialog } from './Records';
import { RetentionRulesPanel } from '../ui/RetentionRules';
import { RefreshDueButton } from '../ui/RetentionRefresh';
import { CertificatesPanel } from '../ui/Destruction';
import { BordereauxPanel } from '../ui/Bordereaux';
import { IntermediatePanel } from '../ui/Intermediate';
import { ArchiveTransfersPanel } from '../ui/ArchiveTransfers';
import { TriggerEventTypesPanel } from '../ui/TriggerEvents';
import { SamplingCampaignsPanel } from '../ui/SamplingCampaigns';
import { RetentionBacklogPanel } from '../ui/RetentionBacklog';
import type { RetentionEvent, LegalHold } from '../core/types';

export function RetentionNationalPage() {
    const { me, retention, epoch } = useSession();
    const { scope } = useWorkspace();
    const institutionId = scope.institutionId;
    const canReview = can(me, 'RETENTION_REVIEW', scope);
    const canManageHolds = can(me, 'LEGAL_HOLD_MANAGE', scope);
    const canManageRules = can(me, 'RETENTION_RULE_MANAGE', { institutionId });
    const canBordereaux = dispositionReadPermissions.some(code => can(me, code, { institutionId }));
    const [expanded, setExpanded] = useState<string | null>(null);
    const [openingHold, setOpeningHold] = useState(false);
    const [releasing, setReleasing] = useState<string | null>(null);
    const eventsQ = useResource<RetentionEvent[]>(s => institutionId && canReview ? retention!.events(institutionId, scope.departmentId, s) : Promise.resolve([]), 'retention-events-national:' + institutionId + ':' + scope.departmentId + ':' + epoch);
    const holdsQ = useResource<LegalHold[]>(s => institutionId && canManageHolds ? retention!.legalHolds(institutionId, scope.departmentId, s) : Promise.resolve([]), 'legal-holds-national:' + institutionId + ':' + scope.departmentId + ':' + epoch);
    const events = eventsQ.data ?? [];
    const holds = holdsQ.data ?? [];
    if (!institutionId)
        return <><RetentionNotificationDetail /><PageHead eyebrow="MODULE · RÉTENTION" title="Durées, sort final et gels légaux" description="Vue nationale des échéances de conservation et des gels légaux."/><ErrorNotice error={new Error('Choisissez une institution dans le périmètre de travail pour afficher les échéances et les gels légaux de rétention.')}/></>;
    return <><RetentionNotificationDetail /><PageHead eyebrow="MODULE · RÉTENTION" title="Durées, sort final et gels légaux" description="Vue nationale des échéances de conservation et des gels légaux, pour l’institution du périmètre de travail courant."/>
        {canManageRules && <RetentionRulesPanel />}
        {(canManageRules || can(me, 'RETENTION_REVIEW', { institutionId })) && <TriggerEventTypesPanel institutionId={institutionId}/>}
        {canReview && <div className="panel">
            <div className="section-heading"><h3>Échéances de rétention</h3></div>
            {canReview && <RefreshDueButton institutionId={institutionId} departmentId={scope.departmentId} onDone={eventsQ.refresh}/>}
            {eventsQ.loading ? <Busy /> : eventsQ.error ? <ErrorNotice error={eventsQ.error} onRetry={eventsQ.refresh}/> : events.length ? <div className="table-scroll"><table><thead><tr><th>Statut</th><th>Date de base</th><th>Échéance</th><th>Révisions</th></tr></thead><tbody>{events.map(ev => <React.Fragment key={ev.id}><tr><td><Badge value={ev.status}/><ResourceDetailsButton resource="retentionEvent" id={ev.id} /></td><td>{formatDate(ev.baseDate)}</td><td>{formatDate(ev.dueDate)}</td><td><button className="btn small secondary" onClick={() => setExpanded(x => x === ev.id ? null : ev.id)}>{ev.reviewCount} · {expanded === ev.id ? 'Masquer' : 'Dispositions'}</button></td></tr>{expanded === ev.id && <EventDispositions eventId={ev.id} eventStatus={ev.status}/>}</React.Fragment>)}</tbody></table></div> : <Empty title="Aucune échéance de rétention" description="Aucune échéance planifiée pour ce périmètre." icon="clock"/>}
        </div>}
        {canReview && <RetentionBacklogPanel institutionId={institutionId} departmentId={scope.departmentId}/>}
        {canManageHolds && <div className="panel">
            <div className="section-heading"><h3>Gels légaux</h3>{canManageHolds && <button className="btn small secondary" onClick={() => setOpeningHold(true)}>Ouvrir un gel</button>}</div>
            {holdsQ.loading ? <Busy /> : holdsQ.error ? <ErrorNotice error={holdsQ.error} onRetry={holdsQ.refresh}/> : holds.length ? <div className="table-scroll"><table><thead><tr><th>Référence</th><th>Statut</th><th>Motif</th><th>Ouvert le</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{holds.map(h => <tr key={h.id}><td><code>{h.reference}</code><ResourceDetailsButton resource="legalHold" id={h.id} title={h.reference} /></td><td><Badge value={h.status}/></td><td>{h.reason}{h.description && <small className="cell-sub">{h.description}</small>}{h.authority && <small className="cell-sub">Autorité : {h.authority}</small>}</td><td>{formatDate(h.openedAt)}</td><td>{h.status === 'ACTIF' && <button className="btn small danger-outline" onClick={() => setReleasing(h.id)}>Lever</button>}</td></tr>)}</tbody></table></div> : <Empty title="Aucun gel légal" description="Aucun gel légal actif ou passé pour ce périmètre." icon="shield"/>}
        </div>}
        {canReview && <IntermediatePanel institutionId={institutionId} departmentId={scope.departmentId}/>}
        {canBordereaux && <SamplingCampaignsPanel institutionId={institutionId} departmentId={scope.departmentId}/>}
        {canBordereaux && <BordereauxPanel institutionId={institutionId} departmentId={scope.departmentId}/>}
        {canBordereaux && <ArchiveTransfersPanel institutionId={institutionId} departmentId={scope.departmentId}/>}
        {can(me, 'RETENTION_REVIEW', { institutionId }) && <CertificatesPanel institutionId={institutionId}/>}
        {openingHold && <LegalHoldDialog institutionId={institutionId} departmentId={scope.departmentId} onClose={() => setOpeningHold(false)} onSuccess={holdsQ.refresh} />}
        {releasing && <ReleaseHoldDialog holdId={releasing} onClose={() => setReleasing(null)} onSuccess={holdsQ.refresh}/>}
        </>;
}
