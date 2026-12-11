import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { dispositionReadPermissions } from '../core/screenAccess';
import { can } from '../core/policy';
import { RETENTION_TABS, activeHolds, initialTab, reachedDeadlines, rulesInForce, visibleTabs } from '../core/retentionPage';
import type { RetentionTab } from '../core/retentionPage';
import type { LegalHold, RetentionEvent, RetentionRuleListItem } from '../core/types';
import { ArchiveTransfersPanel } from '../ui/ArchiveTransfers';
import { BordereauxPanel } from '../ui/Bordereaux';
import { ErrorNotice, PageHead, useResource } from '../ui/components';
import { CertificatesPanel } from '../ui/Destruction';
import { IntermediatePanel } from '../ui/Intermediate';
import { LegalHoldDialog } from '../ui/LegalHoldDialog';
import { HoldsPanel } from '../ui/LegalHolds';
import { usePath } from '../ui/navigation';
import { DuePanel } from '../ui/RetentionDue';
import { RetentionFigures } from '../ui/RetentionFigures';
import type { Figure } from '../ui/RetentionFigures';
import { RetentionBacklogPanel } from '../ui/RetentionBacklog';
import { RetentionNotificationDetail } from '../ui/RetentionNotificationDetail';
import { RetentionRulesPanel } from '../ui/RetentionRules';
import { SamplingCampaignsPanel } from '../ui/SamplingCampaigns';
import { TriggerEventTypesPanel } from '../ui/TriggerEvents';
import { useWorkspace } from '../ui/workspace';
import { ReleaseHoldDialog } from './Records';
import '../ui/RetentionRules.css';

const TITLE = 'Durées, sort final et gels légaux';
const SUBTITLE = 'Règles de conservation, échéances et gels légaux de votre institution.';
const NO_INSTITUTION =
    'Choisissez une institution dans le périmètre de travail pour afficher les échéances et les gels légaux de rétention.';

export function RetentionNationalPage() {
    const { me, retention, epoch } = useSession();
    const { scope } = useWorkspace();
    const path = usePath();
    const institutionId = scope.institutionId;
    const canReview = can(me, 'RETENTION_REVIEW', scope);
    const canManageHolds = can(me, 'LEGAL_HOLD_MANAGE', scope);
    const canManageRules = can(me, 'RETENTION_RULE_MANAGE', { institutionId });
    const canBordereaux = dispositionReadPermissions.some(code => can(me, code, { institutionId }));
    const [choice, setChoice] = useState<{ path: string; tab: RetentionTab } | null>(null);
    const [openingHold, setOpeningHold] = useState(false);
    const [releasing, setReleasing] = useState<string | null>(null);
    const key = institutionId + ':' + scope.departmentId + ':' + epoch;
    const dept = scope.departmentId ?? null;
    const eventsQ = useResource<RetentionEvent[]>(
        s => institutionId && canReview ? retention!.events(institutionId, scope.departmentId, s) : Promise.resolve([]),
        'retention-events-national:' + key);
    const holdsQ = useResource<LegalHold[]>(
        s => institutionId && canManageHolds ? retention!.legalHolds(institutionId, scope.departmentId, s) : Promise.resolve([]),
        'legal-holds-national:' + key);
    const rulesQ = useResource<RetentionRuleListItem[]>(
        s => institutionId && canManageRules ? retention!.rules(institutionId, s) : Promise.resolve([]), 'retention-rules-figure:' + key);
    if (!institutionId) {
        return <><RetentionNotificationDetail /><PageHead title={TITLE} description={SUBTITLE} />
            <ErrorNotice error={new Error(NO_INSTITUTION)} /></>;
    }
    const access = { rules: canManageRules, due: canReview, holds: canManageHolds, disposal: canReview || canBordereaux };
    const tabs = visibleTabs(access);
    const tab = choice?.path === path && tabs.includes(choice.tab) ? choice.tab : initialTab(path, tabs);
    const counts: Record<RetentionTab, number | null> = {
        rules: rulesQ.data ? rulesQ.data.length : null, due: eventsQ.data ? eventsQ.data.length : null,
        holds: holdsQ.data ? holdsQ.data.length : null, disposal: null
    };
    const figures: Figure[] = [
        ...canManageRules ? [{ tab: 'rules' as const, label: 'Règles en vigueur',
            value: rulesQ.data ? rulesInForce(rulesQ.data) : null }] : [],
        ...canReview ? [{ tab: 'due' as const, label: 'Échéances atteintes', note: 'à traiter',
            value: eventsQ.data ? reachedDeadlines(eventsQ.data) : null }] : [],
        ...canManageHolds ? [{ tab: 'holds' as const, label: 'Gels légaux actifs',
            value: holdsQ.data ? activeHolds(holdsQ.data) : null }] : []
    ];
    const open = (next: RetentionTab) => setChoice({ path, tab: next });
    return <>
        <RetentionNotificationDetail />
        <PageHead title={TITLE} description={SUBTITLE} />
        <RetentionFigures figures={figures} onOpen={open} />
        {tabs.length > 0 && <div role="tablist" className="asset-tabs page-tabs rt-tabs" aria-label="Rubriques de la rétention">
            {RETENTION_TABS.filter(([value]) => tabs.includes(value)).map(([value, text]) => <button key={value} role="tab" type="button"
                aria-selected={tab === value} className={tab === value ? 'active' : ''} onClick={() => open(value)}>
                {text}{counts[value] !== null && <b>{counts[value]}</b>}</button>)}
        </div>}
        {tab === 'rules' && <div role="tabpanel">
            <RetentionRulesPanel onChanged={rulesQ.refresh} />
            <TriggerEventTypesPanel institutionId={institutionId} />
        </div>}
        {tab === 'due' && <div role="tabpanel">
            <DuePanel events={eventsQ} institutionId={institutionId} departmentId={dept} />
            <RetentionBacklogPanel institutionId={institutionId} departmentId={dept} />
            {!canManageRules && <TriggerEventTypesPanel institutionId={institutionId} />}
        </div>}
        {tab === 'holds' && <div role="tabpanel">
            <HoldsPanel holds={holdsQ} onOpen={() => setOpeningHold(true)} onRelease={setReleasing} />
        </div>}
        {tab === 'disposal' && <div role="tabpanel">
            {canReview && <IntermediatePanel institutionId={institutionId} departmentId={dept} />}
            {canBordereaux && <SamplingCampaignsPanel institutionId={institutionId} departmentId={dept} />}
            {canBordereaux && <BordereauxPanel institutionId={institutionId} departmentId={dept} />}
            {canBordereaux && <ArchiveTransfersPanel institutionId={institutionId} departmentId={dept} />}
            {canReview && <CertificatesPanel institutionId={institutionId} />}
        </div>}
        {openingHold && <LegalHoldDialog institutionId={institutionId} departmentId={dept} onClose={() => setOpeningHold(false)}
            onSuccess={holdsQ.refresh} />}
        {releasing && <ReleaseHoldDialog holdId={releasing} onClose={() => setReleasing(null)} onSuccess={holdsQ.refresh} />}
    </>;
}
