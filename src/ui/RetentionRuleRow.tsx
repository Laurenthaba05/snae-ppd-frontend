import React from 'react';
import { Badge } from './components';
import { Icon } from './icons';
import { ListRow } from './CatalogList';
import { dayText } from '../core/placement';
import { latestVersion, ruleBadge, ruleState, targetNames, versionActivatable, versionBadge, versionSentence } from '../core/retentionRule';
import type { RetentionRuleListItem, RetentionRuleVersionSummary } from '../core/types';
import './RetentionRules.css';

export type NameMap = ReadonlyMap<string, string>;
const scopeText = (rule: RetentionRuleListItem): string => rule.scope === 'INSTITUTION' ? 'Institution' : 'Nationale';

/** Ce que la règle vise, en une ligne : les types de documents, puis les rubriques ; sans cible, elle ne s'applique à rien. */
function TargetsLine({ version, types, nodes }: { version: RetentionRuleVersionSummary | null; types: NameMap; nodes: NameMap }) {
    const names = version ? targetNames(version, types, nodes) : { types: [], nodes: [] };
    if (!names.types.length && !names.nodes.length) {
        return <span className="rule-targets">Ne vise aucun type de document ni aucune rubrique</span>;
    }
    return <span className="rule-targets">
        {names.types.length > 0 && <span>{names.types.join(', ')}</span>}
        {names.types.length > 0 && names.nodes.length > 0 && ' · '}
        {names.nodes.length > 0 && <span>{names.nodes.join(', ')}</span>}
    </span>;
}

interface FicheProps {
    rule: RetentionRuleListItem; types: NameMap; nodes: NameMap; today: string;
    onVersion: () => void; onActivate: (version: RetentionRuleVersionSummary) => void; onDelete: () => void;
}

/** Les versions d'une règle, de la plus récente à la plus ancienne ; un brouillon s'active depuis sa ligne. */
function VersionList({ rule, today, onActivate }: Pick<FicheProps, 'rule' | 'today' | 'onActivate'>) {
    return <ul className="rule-versions">{rule.versions.map(version => {
        const badge = versionBadge(version);
        const activatable = versionActivatable(version, today);
        return <li key={version.id}>
            <Badge value={badge.value} label={badge.label} />
            <span>Version {version.number}</span>
            <small>
                depuis le {dayText(version.effectiveFrom)}{version.effectiveTo ? ' jusqu’au ' + dayText(version.effectiveTo) : ''}
            </small>
            {version.status === 'BROUILLON' && rule.status === 'ACTIF' && <button type="button" className="btn small secondary"
                disabled={!activatable} title={activatable ? undefined : 'La période d’effet ne couvre pas aujourd’hui.'}
                onClick={() => onActivate(version)}>Activer le brouillon v{version.number}</button>}
        </li>;
    })}</ul>;
}

/** La fiche d'une règle, ouverte sous sa ligne : ce qu'elle vise, ses réglages, ses versions et ses gestes. */
function RuleFiche({ rule, types, nodes, today, onVersion, onActivate, onDelete }: FicheProps) {
    const version = latestVersion(rule);
    const names = version ? targetNames(version, types, nodes) : { types: [], nodes: [] };
    return <section className="rule-fiche" aria-label="Fiche de la règle">
        {rule.description && <p>{rule.description}</p>}
        <div className="rule-fiche-grid">
            <div>
                <h5>Types de documents visés</h5>
                <p>{names.types.length ? names.types.join(', ') : 'Aucun'}</p>
                <h5>Rubriques visées</h5>
                <p>{names.nodes.length ? names.nodes.join(', ') : 'Aucune'}</p>
            </div>
            <div>
                <h5>Réglages</h5>
                <p>Priorité : {rule.priority}</p>
                <p>{ruleState(rule).text}</p>
                {version?.legalReference && <p>Référence légale : {version.legalReference}</p>}
                {version?.legalDescription && <p>{version.legalDescription}</p>}
                {version?.effectiveTo && <p>Fin d’effet : {version.effectiveTo}</p>}
            </div>
        </div>
        {rule.versions.length > 0 && <><h5>Versions</h5><VersionList rule={rule} today={today} onActivate={onActivate} /></>}
        <div className="rule-fiche-actions">
            {rule.status === 'ACTIF' && <button type="button" className="btn small secondary" onClick={onVersion}>
                {rule.versions.length ? 'Nouvelle version' : 'Ajouter une version'}</button>}
            {rule.deletable && <button type="button" className="btn small danger-outline" onClick={onDelete}>Supprimer</button>}
        </div>
    </section>;
}

/** Une règle dans la liste : ce qu'elle dit (durée, point de départ, sort final), ce qu'elle vise, sa portée et son état. */
export function RuleRow({ rule, open, onToggle, ...fiche }: FicheProps & { open: boolean; onToggle: () => void }) {
    const version = latestVersion(rule);
    const badge = ruleBadge(rule);
    const active = rule.versions.find(v => v.status === 'ACTIVE');
    return <ListRow expanded={open} onOpen={onToggle} view={{
        mark: <Icon name="hourglass" size={19} />, round: false, title: rule.code, warnings: [],
        subline: <>
            <span className="rule-label">{rule.label}</span>
            <span className="rule-sentence">
                {version ? versionSentence(version) : 'Aucune version : la règle ne s’applique à rien'}</span>
            {version && <TargetsLine version={version} types={fiche.types} nodes={fiche.nodes} />}
        </>,
        side: <>
            <span className="tag">{scopeText(rule)}</span>
            <Badge value={badge.value} label={badge.label} />
            {active && <span className="tag">v{active.number}</span>}
        </>
    }}>
        {open && <RuleFiche rule={rule} {...fiche} />}
    </ListRow>;
}
