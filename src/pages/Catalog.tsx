import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { navigate } from '../ui/navigation';
import { EntityName } from '../ui/names';
import { PageHead, Busy, ErrorNotice, Empty, Pagination, useResource } from '../ui/components';
import { Icon } from '../ui/icons';
import { CatalogRow, StatusTabs } from '../ui/CatalogList';
import { useDebouncedValue } from '../ui/useDebouncedValue';
import { useLocale } from '../ui/i18n';
import { ReferencePicker } from '../ui/ReferencePicker';
import { InstitutionImport } from '../ui/InstitutionImport';
import { DepartmentImport } from '../ui/DepartmentImport';
import { UserImport } from '../ui/UserImport';
import { EntityForm } from './EntityForm';
import { can, platform } from '../core/policy';
import {
    ACCOUNT_SCOPES, ACCOUNT_TYPES, COMPLETENESS, NO_FILTERS, STATUSES, activeFilterChips, catalogParams, hasFilters, overviewParams,
    statusTabs, userCountLine, type CatalogFilters, type FilterChip
} from '../core/catalogList';
import type { Catalog, RecordEntity, UserOverview } from '../core/types';

export const catalogMeta = {
    institutions: { name: 'Institutions', icon: 'building', read: 'IAM_INSTITUTION_READ', manage: 'IAM_INSTITUTION_MANAGE',
        add: 'Ajouter une institution', search: 'Nom, code ou sigle' },
    departments: { name: 'Départements', icon: 'tree', read: 'IAM_DEPARTMENT_READ', manage: 'IAM_DEPARTMENT_MANAGE',
        add: 'Ajouter un département', search: 'Nom ou code' },
    users: { name: 'Utilisateurs', icon: 'users', read: 'IAM_USER_READ', manage: 'IAM_USER_MANAGE',
        add: 'Ajouter un utilisateur', search: 'Nom, prénom ou adresse' },
    roles: { name: 'Rôles et habilitations', icon: 'shield', read: 'IAM_ROLE_READ', manage: 'IAM_ROLE_MANAGE',
        add: 'Ajouter un rôle', search: 'Nom ou code' }
};

type Setting = (value: string) => void;

/** Une liste déroulante de réglage : « Tous… » d'abord, puis chaque valeur. */
interface ChoiceProps { name: string; all: string; options: Record<string, string>; value: string; onChange: Setting }
function Choice({ name, all, options, value, onChange }: ChoiceProps) {
    return <select aria-label={name} value={value} onChange={event => onChange(event.target.value)}>
        <option value="">{all}</option>
        {Object.entries(options).map(([code, text]) => <option value={code} key={code}>{text}</option>)}
    </select>;
}

/** Les trois filtres propres aux comptes. */
function UserFilters({ filters, set }: { filters: CatalogFilters; set: (patch: Partial<CatalogFilters>) => void }) {
    return <div className="catalog-filters">
        <Choice name="Type de compte" all="Tous les types de compte" options={ACCOUNT_TYPES} value={filters.accountType}
            onChange={accountType => set({ accountType })} />
        <Choice name="Portée du compte" all="Toutes les portées" options={ACCOUNT_SCOPES} value={filters.accountScope}
            onChange={accountScope => set({ accountScope })} />
        <Choice name="Informations manquantes" all="Toutes les fiches" options={COMPLETENESS} value={filters.completeness}
            onChange={completeness => set({ completeness })} />
    </div>;
}

/** Une pastille de filtre actif ; un clic le retire. Le nom du bouton est traduit morceau par morceau, comme le texte affiché. */
function Chip({ chip, onRemove }: { chip: FilterChip; onRemove: () => void }) {
    const { tr } = useLocale();
    const name = [tr('Retirer le filtre :'), chip.prefix && tr(chip.prefix), tr(chip.text)].filter(Boolean).join(' ');
    return <button type="button" className="catalog-chip" aria-label={name} onClick={onRemove}>
        {chip.prefix && <>{chip.prefix} </>}{chip.text}<Icon name="close" size={14} />
    </button>;
}

/** Le bouton « Importer depuis Excel », propre aux institutions, aux départements et aux comptes. */
function ImportButton({ onClick }: { onClick: () => void }) {
    return <button className="btn secondary" onClick={onClick}><Icon name="upload" size={18} />Importer depuis Excel</button>;
}

export function CatalogPage({ kind }: { kind: Catalog }) {
    const { api, me, epoch } = useSession();
    const { scope, setScope } = useWorkspace();
    const [page, setPage] = useState(0);
    const [size, setSize] = useState(20);
    const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS);
    const [showFilters, setShowFilters] = useState(false);
    const [create, setCreate] = useState(false);
    const [importing, setImporting] = useState(false);
    const search = useDebouncedValue(filters.q);
    const m = catalogMeta[kind];
    useEffect(() => { setPage(0); setFilters(NO_FILTERS); setShowFilters(false); }, [kind, scope.institutionId, scope.departmentId]);
    const set = (patch: Partial<CatalogFilters>) => { setFilters(current => ({ ...current, ...patch })); setPage(0); };
    const applied = { ...filters, q: search };
    const needsScope = kind === 'departments' && !scope.institutionId;
    const params = catalogParams(kind, scope, applied, page, size);
    const rows = useResource(signal => needsScope ? Promise.resolve({ items: [] as RecordEntity[], page: 0, size: 20, hasMore: false })
        : api!.list<RecordEntity>(kind, params, signal), JSON.stringify([kind, params, epoch]));
    const counts = useResource<UserOverview | null>(signal => kind === 'users' ? api!.userOverview(overviewParams(scope, applied), signal)
        : Promise.resolve(null), JSON.stringify(['overview', kind, overviewParams(scope, applied), epoch]));
    const reload = () => { rows.refresh(); counts.refresh(); };
    const creatable = kind === 'institutions' || kind === 'roles' ? platform(me)
        : can(me, m.manage, kind === 'departments' ? { institutionId: scope.institutionId } : scope);
    // ajouter des comptes en masse demande de créer des comptes, d'attribuer des rôles et d'importer
    const bulkRights = ['IAM_ASSIGNMENT_MANAGE', 'ACQUISITION_IMPORT_PREVIEW', 'ACQUISITION_IMPORT_EXECUTE']
        .every(permission => can(me, permission, scope));
    const importable = kind === 'institutions' || kind === 'departments' || (kind === 'users' && bulkRights);
    const chips = activeFilterChips(filters);
    const narrowed = chips.length > 0 || filters.q.trim() !== '';
    const subtitle = kind === 'users' ? counts.data && userCountLine(counts.data.total, narrowed)
        : kind === 'departments' && scope.institutionId
            ? <>Institution : <EntityName kind="institutions" id={scope.institutionId} /></> : undefined;
    const items = rows.data?.items ?? [];
    return <>
        <PageHead title={m.name} description={subtitle || undefined}>{creatable && <>
            {importable && <ImportButton onClick={() => setImporting(true)} />}
            <button className="btn primary" onClick={() => setCreate(true)}><Icon name="plus" size={18} />{m.add}</button>
        </>}</PageHead>
        {needsScope && <div className="panel choose-scope"><Icon name="building" size={32} />
            <div><h2>Choisissez une institution</h2><p>Les départements sont toujours consultés dans un périmètre explicite.</p></div>
            <ReferencePicker kind="institutions" label="Sélectionner une institution" value=""
                onChange={institutionId => setScope({ institutionId, departmentId: null })} /></div>}
        {kind === 'users' && <StatusTabs tabs={statusTabs(counts.data ?? null)} value={filters.status}
            onChange={status => set({ status })} />}
        {!needsScope && <section className="panel">
            <div className="catalog-bar">
                <div className="input-icon search-box catalog-search"><Icon name="search" />
                    <input aria-label={'Filtrer ' + m.name} maxLength={200} placeholder={m.search} value={filters.q}
                        onChange={event => set({ q: event.target.value })} /></div>
                {kind === 'users'
                    ? <button type="button" className="btn secondary catalog-filter-button" aria-expanded={showFilters}
                        onClick={() => setShowFilters(shown => !shown)}>Filtres{chips.length > 0 && <b>{chips.length}</b>}</button>
                    : <Choice name="Statut dans le catalogue" all="Tous les statuts" options={STATUSES} value={filters.status}
                        onChange={status => set({ status })} />}
                <button className="icon-btn" aria-label="Actualiser la liste" onClick={reload}><Icon name="refresh" size={18} /></button>
            </div>
            {kind === 'users' && showFilters && <UserFilters filters={filters} set={set} />}
            {hasFilters(filters) && <div className="catalog-chips">
                {chips.map(chip => <Chip key={chip.key} chip={chip} onRemove={() => set({ [chip.key]: '' })} />)}
                <button className="btn small secondary" onClick={() => { setFilters(NO_FILTERS); setPage(0); }}>Effacer les filtres</button>
            </div>}
            {rows.loading ? <Busy /> : rows.error
                ? <div className="panel-padding"><ErrorNotice error={rows.error} onRetry={rows.refresh} /></div> : <>
                {items.length > 0
                    ? <ul className="catalog-list">{items.map(item => <CatalogRow key={item.id} item={item} icon={m.icon}
                        onOpen={() => navigate('/app/' + kind + '/' + item.id)} />)}</ul>
                    : <Empty title={hasFilters(filters) ? 'Aucun résultat dans ce périmètre' : 'Aucune ressource dans ce périmètre'}
                        description={hasFilters(filters)
                            ? 'La recherche couvre toutes les pages autorisées. Modifiez les filtres ou le périmètre.'
                            : 'Les ressources apparaîtront après une création autorisée.'} />}
                <div className="catalog-foot">
                    <Pagination page={page} hasMore={rows.data!.hasMore} count={items.length} onChange={setPage} />
                    <label className="catalog-size">Lignes par page
                        <select aria-label="Lignes par page" value={size}
                            onChange={event => { setSize(Number(event.target.value)); setPage(0); }}>
                            {[20, 50, 100].map(n => <option value={n} key={n}>{n} lignes</option>)}
                        </select></label>
                </div>
            </>}
        </section>}
        {create && <EntityForm kind={kind} onClose={() => setCreate(false)} onSuccess={reload} />}
        {importing && kind === 'institutions' && <InstitutionImport onClose={() => setImporting(false)} onDone={reload} />}
        {importing && kind === 'departments' && <DepartmentImport initialInstitutionId={scope.institutionId ?? null}
            onClose={() => setImporting(false)} onDone={reload} />}
        {importing && kind === 'users' && <UserImport initialInstitutionId={scope.institutionId ?? null}
            onClose={() => setImporting(false)} onDone={reload} />}
    </>;
}
