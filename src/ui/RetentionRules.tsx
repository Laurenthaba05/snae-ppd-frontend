import React, { useMemo, useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, Empty, ErrorNotice, Notice, useResource } from './components';
import { Icon } from './icons';
import { ActivateVersionDialog, DeleteRuleDialog } from './RetentionRuleDialogs';
import { ConfigureRetentionRuleDialog } from './RetentionRuleDialog';
import { RuleRow } from './RetentionRuleRow';
import { useWorkspace } from './workspace';
import { can } from '../core/policy';
import { ruleMatches } from '../core/retentionRule';
import type { ClassificationNode, DocumentType, RetentionRuleListItem } from '../core/types';
import './CatalogList.css';

type Dialog = { kind: 'create' } | { kind: 'version'; rule: RetentionRuleListItem } | { kind: 'delete'; rule: RetentionRuleListItem }
    | { kind: 'activate'; id: string; code: string } | null;

/** Les noms des types de documents et des rubriques que les règles visent ; sans droit de lecture, on ne les nomme pas. */
function useTargetNames(institutionId: string | null) {
    const { me, records, classification, epoch } = useSession();
    const typesQ = useResource<DocumentType[]>(
        s => can(me, 'DOCUMENT_READ', { institutionId: me?.user.institutionId, departmentId: me?.user.departmentId })
            ? records!.documentTypes(s) : Promise.resolve([]),
        'retention-rules-types:' + epoch);
    // Le plan de classement donne les noms des rubriques ; s'il ne se lit pas, on les compte sans les nommer.
    const nodesQ = useResource<ClassificationNode[]>(
        s => can(me, 'CLASSIFICATION_READ', { institutionId }) ? classification!.nodes(institutionId, s) : Promise.resolve([]),
        'retention-rules-nodes:' + institutionId + ':' + epoch);
    const types = useMemo(() => new Map((typesQ.data ?? []).map(t => [t.id, t.label] as const)), [typesQ.data]);
    const nodes = useMemo(
        () => new Map((nodesQ.data ?? []).map(n => [n.id, (n.code ? n.code + ' — ' : '') + n.libelle] as const)), [nodesQ.data]);
    return { types, nodes };
}

/**
 * Les règles de conservation, une ligne chacune : ce qu'elle dit (durée, point de départ, sort final), ce qu'elle vise, où elle en est.
 * Un clic ouvre sa fiche : on lui donne une nouvelle version (qui remplace la version en vigueur à son activation),
 * on active un brouillon, ou on supprime une règle restée sans version. `onChanged` prévient la page quand la liste a changé.
 */
export function RetentionRulesPanel({ onChanged }: { onChanged?: () => void }) {
    const { retention, epoch } = useSession();
    const { scope } = useWorkspace();
    const institutionId = scope.institutionId ?? null;
    const [query, setQuery] = useState('');
    const [openId, setOpenId] = useState<string | null>(null);
    const [dialog, setDialog] = useState<Dialog>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const rulesQ = useResource<RetentionRuleListItem[]>(
        s => retention!.rules(institutionId, s), 'retention-rules:' + institutionId + ':' + epoch);
    const { types, nodes } = useTargetNames(institutionId);
    const rules = rulesQ.data ?? [];
    const shown = rules.filter(rule => ruleMatches(rule, query));
    const today = new Date().toISOString().slice(0, 10);
    const changed = (message: string) => { setNotice(message); rulesQ.refresh(); onChanged?.(); };
    const ask = (next: Dialog) => { setDialog(next); setNotice(null); };
    return <section className="panel" aria-label="Règles de conservation">
        <div className="catalog-bar">
            <div className="input-icon search-box catalog-search"><Icon name="search" />
                <input aria-label="Rechercher une règle" maxLength={100} placeholder="Code ou intitulé de la règle" value={query}
                    onChange={event => setQuery(event.target.value)} /></div>
            <button type="button" className="btn small primary" onClick={() => ask({ kind: 'create' })}>
                <Icon name="plus" size={16} />Nouvelle règle</button>
        </div>
        <p className="rule-intro">
            Une règle dit combien de temps conserver, à partir de quand, et ce qu’il advient ensuite ;
            elle s’applique aux types de documents et aux rubriques du plan de classement qu’elle vise.
        </p>
        {notice && <Notice>{notice}</Notice>}
        {rulesQ.loading && !rulesQ.data ? <Busy />
            : rulesQ.error && !rulesQ.data ? <ErrorNotice error={rulesQ.error} onRetry={rulesQ.refresh} />
            : !rules.length
                ? <Empty title="Aucune règle de conservation" icon="clock"
                    description="Créez la première règle pour que les documents clos reçoivent une échéance." />
                : !shown.length ? <Empty title="Aucune règle" description="Aucune règle ne correspond à la recherche." icon="search" />
                    : <ul className="catalog-list">{shown.map(rule => <RuleRow key={rule.id} rule={rule} types={types} nodes={nodes}
                        today={today} open={openId === rule.id} onToggle={() => setOpenId(id => id === rule.id ? null : rule.id)}
                        onVersion={() => ask({ kind: 'version', rule })} onDelete={() => ask({ kind: 'delete', rule })}
                        onActivate={version => ask({ kind: 'activate', id: version.id, code: rule.code })} />)}</ul>}
        {rules.length > 0 && <p className="rule-count">{shown.length} {shown.length > 1 ? 'règles' : 'règle'}</p>}
        {dialog?.kind === 'activate' && <ActivateVersionDialog target={dialog} onClose={() => setDialog(null)}
            onDone={() => { setDialog(null); rulesQ.refresh(); onChanged?.(); }} />}
        {dialog?.kind === 'create' && <ConfigureRetentionRuleDialog onClose={() => setDialog(null)}
            onSuccess={(code, activated) => changed(activated ? `La règle ${code} est active.`
                : `La règle ${code} est enregistrée en brouillon.`)} />}
        {dialog?.kind === 'version' && <ConfigureRetentionRuleDialog existing={dialog.rule} onClose={() => setDialog(null)}
            onSuccess={(code, activated) => changed(activated ? `La nouvelle version de la règle ${code} est en vigueur.`
                : `La nouvelle version de la règle ${code} est enregistrée en brouillon.`)} />}
        {dialog?.kind === 'delete' && <DeleteRuleDialog rule={dialog.rule} onClose={() => setDialog(null)}
            onDone={() => changed(`La règle ${dialog.rule.code} est supprimée.`)} />}
    </section>;
}
