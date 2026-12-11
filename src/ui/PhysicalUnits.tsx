import React from 'react';
import { Badge, Busy, Empty, ErrorNotice, useResource } from './components';
import { OccupationCell, ReadingsCell } from './PhysicalConditions';
import { ResourceDetailsButton } from './ResourceDetails';
import { LabelsButton } from './PhysicalLabels';
import { DocumentName } from './names';
import { OriginText } from './Origin';
import { display } from '../core/format';
import type { PhysicalArchive, StorageUnit } from '../core/types';

export type Loaded<T> = ReturnType<typeof useResource<T>>;

export interface UnitActions {
    manages: (unit: StorageUnit) => boolean;
    pendingId: string | null;
    onToggle: (unit: StorageUnit) => void;
    onReadings: (unit: StorageUnit) => void;
    onSettings: (unit: StorageUnit) => void;
}

/** Les unités d'un lieu, une carte chacune ; la carte ouverte montre ce qu'elle contient. */
export function UnitCards({ units, openId, onOpen, actions, children }: {
    units: readonly StorageUnit[];
    openId: string | null;
    onOpen: (id: string) => void;
    actions: UnitActions;
    children: React.ReactNode;
}) {
    return <ul className="pa-units">{units.map(u => {
        const open = u.id === openId;
        return <li key={u.id} className={'pa-unit' + (open ? ' open' : '')}>
            <div className="pa-unit-head">
                <button type="button" className="record-name" aria-expanded={open} onClick={() => onOpen(u.id)}>
                    <strong>{u.cote}</strong>
                </button>
                <span className="pa-unit-type">{display(u.typeUnite)}</span>
                {u.statut !== 'ACTIVE' && <Badge value={u.statut} />}
            </div>
            {(u.occupation || Boolean(u.releves?.length)) && <dl className="pa-unit-facts">
                {u.occupation && <div><dt>Rangé</dt><dd><OccupationCell unit={u} /></dd></div>}
                {Boolean(u.releves?.length) && <div><dt>Dernier relevé</dt><dd><ReadingsCell unit={u} /></dd></div>}
            </dl>}
            <div className="table-actions pa-unit-actions">
                <button type="button" className="btn small secondary" onClick={() => actions.onReadings(u)}>Relevés</button>
                {actions.manages(u)
                    && <button type="button" className="btn small secondary" onClick={() => actions.onSettings(u)}>Réglages</button>}
                {actions.manages(u) && <button type="button" className="btn small secondary" disabled={actions.pendingId === u.id}
                    onClick={() => actions.onToggle(u)}>{u.statut === 'ACTIVE' ? 'Désactiver' : 'Activer'}</button>}
                <ResourceDetailsButton resource="storageUnit" id={u.id} title={u.cote} />
            </div>
            {open && children}
        </li>;
    })}</ul>;
}

/** Les archives rangées dans l'unité ouverte, et les gestes qui portent sur elles. */
export function UnitArchives({ unit, archives, canCreate, canVerify, onOpen, onCreate, onInventory, placeOfUnit }: {
    unit: StorageUnit | null;
    archives: Loaded<PhysicalArchive[]>;
    canCreate: boolean;
    canVerify: boolean;
    onOpen: (id: string) => void;
    onCreate: () => void;
    onInventory: () => void;
    placeOfUnit: (unit: StorageUnit) => string;
}) {
    const items = archives.data ?? [];
    return <div className="pa-content">
        {archives.loading ? <Busy />
            : archives.error ? <ErrorNotice error={archives.error} onRetry={archives.refresh} />
            : items.length ? <ul className="pa-archives">{items.map(a => <li key={a.id}>
                <div>
                    <strong>{a.intitule || a.cote}</strong>
                    <small>
                        {a.intitule && <span>{a.cote}</span>}
                        {a.support && <span>{display(a.support)}</span>}
                        {a.etatPhysique && <span>{display(a.etatPhysique)}</span>}
                    </small>
                    <small>{a.documentId && <><DocumentName id={a.documentId} /> · </>}
                        <OriginText institutionId={a.institutionId} departmentId={a.departmentId} /></small>
                </div>
                <button type="button" className="btn small secondary" aria-label={'Ouvrir ' + a.cote} onClick={() => onOpen(a.id)}>
                    Ouvrir
                </button>
            </li>)}</ul>
            : <Empty title="Aucune archive physique" description="Créez la première archive pour cette unité de stockage." />}
        <div className="table-actions pa-content-actions">
            {canCreate && <button type="button" className="btn small primary" onClick={onCreate}>Ranger une archive ici</button>}
            {canVerify && <button type="button" className="btn small secondary" disabled={!items.length} onClick={onInventory}>
                Récolement par lecture
            </button>}
            <LabelsButton label="Étiquettes des archives" title={'Étiquettes des archives' + (unit ? ' · ' + unit.cote : '')}
                disabled={!items.length || !unit}
                build={() => items.map(a => ({
                    kind: 'ARCHIVE' as const, id: a.id, cote: a.cote, title: a.intitule || null, place: placeOfUnit(unit!),
                }))} />
        </div>
    </div>;
}
