import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { orderedPlan } from '../core/classificationPlan';
import { canAnywhere } from '../core/policy';
import {
    activeFilters, applicableCriteria, leftOut, NO_CRITERIA, periodReversed, SORT_LABELS, type SearchCriteria, type SearchSort
} from '../core/searchCriteria';
import type { Department, SearchTargetType } from '../core/types';
import { Field, Notice, useResource } from './components';
import { classificationLabel } from './DocumentClassification';

/** Affiner une recherche : période, type de document, service, rubrique, et ordre des résultats. */
export function SearchFilters({ criteria, type, institutionId, onChange }: {
    criteria: SearchCriteria;
    type: SearchTargetType;
    institutionId: string | null;
    onChange: (next: SearchCriteria) => void;
}) {
    const applied = applicableCriteria(criteria, type);
    const count = activeFilters(applied);
    const set = (values: Partial<SearchCriteria>) => onChange({ ...criteria, ...values });
    const note = type === 'ALL' ? leftOut(applied) : null;
    const [open, setOpen] = useState(false);
    return <div className="panel-padding">
        <div className="table-toolbar">
            <Field label="Trier">
                <select value={criteria.sort} onChange={e => set({ sort: e.target.value as SearchSort })}>
                    {(Object.keys(SORT_LABELS) as SearchSort[]).map(sort => <option key={sort} value={sort}>{SORT_LABELS[sort]}</option>)}
                </select>
            </Field>
            <button type="button" className="btn small secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
                <span>Filtres</span>{count > 0 && <span> ({count})</span>}
            </button>
            {count > 0 && <button type="button" className="btn small secondary"
                onClick={() => onChange({ ...NO_CRITERIA, sort: criteria.sort })}>Retirer les filtres</button>}
        </div>
        {/* les listes de choix ne se chargent qu'à l'ouverture */}
        {open && <>
            <div className="form-grid">
                <Field label="Du">
                    <input type="date" value={criteria.from} onChange={e => set({ from: e.target.value })}/>
                </Field>
                <Field label="Au">
                    <input type="date" value={criteria.to} onChange={e => set({ to: e.target.value })}/>
                </Field>
                {(type === 'ALL' || type === 'DOCUMENT') &&
                    <DocumentTypeFilter value={criteria.documentType} onChange={documentType => set({ documentType })}/>}
                {institutionId && <>
                    <DepartmentFilter institutionId={institutionId} value={criteria.departmentId}
                        onChange={departmentId => set({ departmentId })}/>
                    {type !== 'ARCHIVE_PHYSIQUE' && <ClassificationFilter institutionId={institutionId}
                        value={criteria.classificationNode} onChange={classificationNode => set({ classificationNode })}/>}
                </>}
            </div>
            {!institutionId && <p className="muted">
                Choisissez une institution en haut de l’écran pour filtrer par service ou par rubrique.
            </p>}
        </>}
        {periodReversed(criteria) && <Notice tone="warning">La fin de la période doit suivre son début.</Notice>}
        {note && <Notice>{note}</Notice>}
    </div>;
}

function DocumentTypeFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const { records, epoch } = useSession();
    // sans le droit de lire les types, le filtre ne se propose pas : la recherche reste entière
    const types = useResource(
        signal => records ? records.documentTypes(signal).catch(() => []) : Promise.resolve([]), 'search-types:' + epoch);
    if (!types.data?.length) return null;
    return <Field label="Type de document">
        <select value={value} onChange={e => onChange(e.target.value)}>
            <option value="">Tous les types</option>
            {types.data.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
        </select>
    </Field>;
}

function DepartmentFilter({ institutionId, value, onChange }: {
    institutionId: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const { api, me, epoch } = useSession();
    const allowed = canAnywhere(me, 'IAM_DEPARTMENT_READ');
    const departments = useResource(
        signal => allowed && api
            ? api.list<Department>('departments', { institutionId, page: 0, size: 200 }, signal)
                .then(page => page.items).catch(() => [])
            : Promise.resolve([]),
        JSON.stringify(['search-departments', institutionId, allowed, epoch])
    );
    if (!departments.data?.length) return null;
    return <Field label="Service" hint="Ses sous-services sont compris">
        <select value={value} onChange={e => onChange(e.target.value)}>
            <option value="">Tous les services</option>
            {departments.data.map(department => <option key={department.id} value={department.id}>{department.nom}</option>)}
        </select>
    </Field>;
}

function ClassificationFilter({ institutionId, value, onChange }: {
    institutionId: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const { classification, me, epoch } = useSession();
    const allowed = canAnywhere(me, 'CLASSIFICATION_READ');
    const nodes = useResource(
        signal => allowed && classification ? classification.nodes(institutionId, signal).catch(() => []) : Promise.resolve([]),
        JSON.stringify(['search-classification', institutionId, allowed, epoch])
    );
    if (!nodes.data?.length) return null;
    return <Field label="Rubrique de classement" hint="Ses sous-rubriques sont comprises">
        <select value={value} onChange={e => onChange(e.target.value)}>
            <option value="">Toutes les rubriques</option>
            {orderedPlan(nodes.data).map(({ node, depth }) =>
                <option key={node.id} value={node.id}>{'  '.repeat(depth) + classificationLabel(node)}</option>)}
        </select>
    </Field>;
}
