import React, { useEffect, useMemo, useRef } from 'react';
import { Badge, Busy, Empty, ErrorNotice } from './components';
import { ActionsMenu } from './ActionsMenu';
import { ResourceDetailsButton } from './ResourceDetails';
import { LabelsButton } from './PhysicalLabels';
import { EntityName } from './names';
import { UnitCards } from './PhysicalUnits';
import type { Loaded, UnitActions } from './PhysicalUnits';
import { locationPath } from '../core/placement';
import { placeTree, unitCounts } from '../core/physicalPage';
import { display } from '../core/format';
import type { Localisation, StorageUnit } from '../core/types';
import './PhysicalStorage.css';

export interface PlaceActions {
    manages: (place: Localisation) => boolean;
    pendingId: string | null;
    onToggle: (place: Localisation) => void;
    onAddUnit: () => void;
}

/** L'onglet « Magasins » : les lieux à gauche ; à droite, ce que contient le lieu choisi. */
export function PhysicalStorage(props: {
    places: Loaded<Localisation[]>;
    allUnits: readonly StorageUnit[];
    selectedId: string | null;
    onSelect: (place: Localisation) => void;
    placeActions: PlaceActions;
    units: Loaded<StorageUnit[]>;
    openUnitId: string | null;
    onOpenUnit: (id: string) => void;
    unitActions: UnitActions;
    children: React.ReactNode;
}) {
    const { places, allUnits, selectedId, onSelect, units } = props;
    const list = useMemo(() => places.data ?? [], [places.data]);
    const tree = useMemo(() => placeTree(list), [list]);
    const counts = useMemo(() => unitCounts(list, allUnits), [list, allUnits]);
    const byId = useMemo(() => new Map(list.map(l => [l.id, l] as const)), [list]);
    const selected = selectedId ? byId.get(selectedId) ?? null : null;
    // sur un petit écran le contenu est sous l'arbre : choisir un lieu y mène
    const content = useRef<HTMLElement>(null);
    useEffect(() => {
        if (selectedId && window.matchMedia?.('(max-width: 820px)').matches) content.current?.scrollIntoView?.({ block: 'start' });
    }, [selectedId]);
    if (places.loading) return <div className="panel"><Busy /></div>;
    if (places.error) return <div className="panel panel-padding"><ErrorNotice error={places.error} onRetry={places.refresh} /></div>;
    if (!list.length) {
        return <div className="panel">
            <Empty title="Aucun emplacement" description="Créez le premier emplacement de conservation." />
        </div>;
    }
    const inside = selected ? tree.filter(node => node.place.parentId === selected.id).map(node => node.place) : [];
    return <div className="pa-storage">
        <nav className="panel pa-tree" aria-label="Lieux de conservation">
            <ul>{tree.map(({ place, depth }) => <li key={place.id}>
                <button type="button" aria-current={place.id === selectedId ? 'true' : undefined} style={{ paddingLeft: 10 + depth * 16 }}
                    onClick={() => onSelect(place)}>
                    <span className="pa-tree-name">{place.libelle}</span>
                    {place.statut !== 'ACTIVE' && <span className="pa-tree-off">Inactif</span>}
                    {counts.has(place.id)
                        && <span className="pa-tree-count" aria-hidden="true" title="Unités de rangement">{counts.get(place.id)}</span>}
                </button>
            </li>)}</ul>
        </nav>
        {selected ? <section ref={content} className="panel pa-place" aria-label={'Lieu ' + selected.libelle}>
            <PlaceHeader place={selected} path={locationPath(selected.id, byId)} actions={props.placeActions}
                units={units.data ?? []} byId={byId} />
            {inside.length > 0 && <div className="pa-inside">
                <span>Ce lieu contient :</span>
                {inside.map(place => <button key={place.id} type="button" className="btn small secondary"
                    aria-label={'Ouvrir ' + place.libelle} onClick={() => onSelect(place)}>{place.libelle}</button>)}
            </div>}
            {units.loading ? <Busy />
                : units.error ? <ErrorNotice error={units.error} onRetry={units.refresh} />
                : units.data?.length
                    ? <UnitCards units={units.data} openId={props.openUnitId} onOpen={props.onOpenUnit} actions={props.unitActions}>
                        {props.children}
                    </UnitCards>
                    : <Empty title="Aucune unité de stockage"
                        description="Créez la première unité de stockage pour cet emplacement." />}
        </section>
            : <section className="panel pa-place"><Empty title="Choisissez un lieu"
                description="Cliquez un lieu à gauche pour voir ses unités de rangement et leurs archives." /></section>}
    </div>;
}

function PlaceHeader({ place, path, actions, units, byId }: {
    place: Localisation;
    path: string[];
    actions: PlaceActions;
    units: readonly StorageUnit[];
    byId: ReadonlyMap<string, Localisation>;
}) {
    const manages = actions.manages(place);
    return <header className="pa-head">
        {path.length > 1 && <p className="pa-path">{path.slice(0, -1).join(' › ')}</p>}
        <div className="pa-head-line">
            <h3>{place.libelle}</h3>
            <div className="table-actions pa-head-actions">
                {manages && <button type="button" className="btn small primary" onClick={actions.onAddUnit}>Ajouter une unité</button>}
                <ActionsMenu key={place.id}>{close => <>
                    <ResourceDetailsButton resource="physicalLocation" id={place.id} title={place.libelle} />
                    <LabelsButton label="Étiquettes des unités" title={'Étiquettes des unités · ' + place.libelle}
                        disabled={!units.length}
                        build={() => units.map(u => ({ kind: 'UNIT' as const, id: u.id, cote: u.cote, title: display(u.typeUnite),
                            place: locationPath(u.localisationId, byId).join(' › ') }))} />
                    {manages && <button type="button" className="btn small secondary" disabled={actions.pendingId === place.id}
                        onClick={() => { close(); actions.onToggle(place); }}>
                        {place.statut === 'ACTIVE' ? 'Désactiver le lieu' : 'Activer le lieu'}</button>}
                </>}</ActionsMenu>
            </div>
        </div>
        <p className="pa-meta">
            <span>{display(place.typeLocalisation)}</span>
            {place.code && <> · <span>{place.code}</span></>}
            {' · '}{place.institutionId ? <EntityName kind="institutions" id={place.institutionId} /> : <span>Dépôt national</span>}
            {place.statut !== 'ACTIVE' && <> <Badge value={place.statut} /></>}
        </p>
    </header>;
}
