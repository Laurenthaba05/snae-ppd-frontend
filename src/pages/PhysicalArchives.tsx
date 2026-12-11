import { ArchiveRecordPicker } from '../ui/ArchiveRecordPicker';
import { ShelvingDialog } from '../ui/ShelvingDialog';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import { OptionalFields, useOptionalFields } from '../ui/OptionalFields';
import { PhysicalEliminationSection } from '../ui/PhysicalElimination';
import { PhysicalRiskSection } from '../ui/PhysicalRisk';
import { PhysicalArchiveFinder } from '../ui/PhysicalArchiveFinder';
import React, { useEffect, useMemo, useState } from 'react';
import { useSession } from '../auth/session';
import { can, canAnywhere } from '../core/policy';
import { navigate } from '../ui/navigation';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Modal, Field, Badge, formatDate } from '../ui/components';
import type { Localisation, StorageUnit, RestorationListItem } from '../core/types';
import { InstitutionChoice } from '../ui/InstitutionChoice';
import { CodeField } from '../ui/CodeField';
import { PhysicalGapsSection } from '../ui/PhysicalGaps';
import { ActionsMenu } from '../ui/ActionsMenu';
import { ArchiveFiche } from '../ui/ArchiveFiche';
import { PhysicalStorage } from '../ui/PhysicalStorage';
import { PhysicalTabBar } from '../ui/PhysicalTabBar';
import { UnitArchives } from '../ui/PhysicalUnits';
import { physicalTabs } from '../core/physicalPage';
import type { PhysicalTab } from '../core/physicalPage';
import { PhysicalInventoryDialog } from '../ui/PhysicalInventory';
import { ConditionAlertsSection, ReadingsDialog, UnitSettingsDialog } from '../ui/PhysicalConditions';
import { PhysicalOccupationSection } from '../ui/PhysicalOccupation';
import { Suggestions } from '../ui/PhysicalSuggestions';
import { ExitQueueSection } from '../ui/PhysicalExit';
import { locationPath, placeText } from '../core/placement';
import { OriginFields, originPayload } from '../ui/Origin';

function CreateLocationDialog({ locations, onClose, onCreated }: {
    locations: Localisation[];
    onClose: () => void;
    onCreated: () => void;
}) {
    const { physicalArchives } = useSession();
    const [libelle, setLibelle] = useState('');
    const [typeLocalisation, setTypeLocalisation] = useState('');
    const [code, setCode] = useState('');
    const [adresse, setAdresse] = useState('');
    const [description, setDescription] = useState('');
    const [parentId, setParentId] = useState('');
    const [institutionId, setInstitutionId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command('/locations', { parentId: parentId || null, institutionId: parentId ? null : institutionId || null, typeLocalisation: typeLocalisation.trim(), code: code.trim() || null, libelle: libelle.trim(), adresse: adresse.trim() || null, description: description.trim() || null }, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer un emplacement" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Libellé" wide><input value={libelle} onChange={e => setLibelle(e.target.value)} required maxLength={255} disabled={busy}/></Field>
                <Field label="Type" hint="Ex. BATIMENT, MAGASIN, RAYONNAGE"><input value={typeLocalisation} onChange={e => setTypeLocalisation(e.target.value)} required maxLength={40} disabled={busy} list="physical-type-localisation"/></Field><Suggestions id="physical-type-localisation" field="TYPE_LOCALISATION"/>
                <Field label="Code" hint="Optionnel"><input value={code} onChange={e => setCode(e.target.value)} maxLength={100} disabled={busy}/></Field>
                <Field label="Emplacement parent" wide><select value={parentId} onChange={e => setParentId(e.target.value)} disabled={busy}><option value="">Aucun (racine)</option>{locations.map(l => <option key={l.id} value={l.id}>{l.code ? l.code + ' · ' : ''}{l.libelle}</option>)}</select></Field>
                {parentId ? <p className="wf-note span2">Ce sous-emplacement appartient à la même institution que son emplacement parent.</p> : <Field label="Propriétaire" hint="L’institution propriétaire de ce lieu et de tout ce qu’il contiendra. Laissé vide : dépôt national, réservé au niveau national." wide><InstitutionChoice value={institutionId} onChange={setInstitutionId} nullable followWorkspace={false} disabled={busy}/></Field>}
                <Field label="Adresse" wide><input value={adresse} onChange={e => setAdresse(e.target.value)} disabled={busy}/></Field>
                <Field label="Description" wide><textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy}/></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Créer</button></footer>
        </form>
    </Modal>;
}

function CreateStorageUnitDialog({ locationId, onClose, onCreated }: {
    locationId: string;
    onClose: () => void;
    onCreated: () => void;
}) {
    const { physicalArchives } = useSession();
    const [typeUnite, setTypeUnite] = useState('');
    const [cote, setCote] = useState('');
    const [capacite, setCapacite] = useState('');
    const [uniteCapacite, setUniteCapacite] = useState('');
    const extra = useOptionalFields('storage');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command('/storage-units', { ...extra.payload(), localisationId: locationId, typeUnite: typeUnite.trim(), cote: cote.trim(), capacite: capacite.trim() || null, uniteCapacite: uniteCapacite.trim() || null }, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer une unité de stockage" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                
                <Field label="Cote" wide><input value={cote} onChange={e => setCote(e.target.value)} required maxLength={150} disabled={busy}/></Field>
                <Field label="Type" hint="Ex. BOITE, ETAGERE, ARMOIRE"><input value={typeUnite} onChange={e => setTypeUnite(e.target.value)} required maxLength={40} disabled={busy} list="physical-type-unite"/></Field><Suggestions id="physical-type-unite" field="TYPE_UNITE"/>
                <Field label="Capacité" hint="Optionnelle : elle signale quand l’unité est pleine, elle ne refuse rien."><input value={capacite} onChange={e => setCapacite(e.target.value)} disabled={busy}/></Field>
                <Field label="Unité de la capacité" hint="Mètres linéaires, boîtes… Vide : en archives."><input value={uniteCapacite} onChange={e => setUniteCapacite(e.target.value)} maxLength={30} disabled={busy}/></Field>
            <details className="span2"><summary>Informations complémentaires</summary><div className="form-grid"><OptionalFields form={extra} disabled={busy}/></div></details>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Créer</button></footer>
        </form>
    </Modal>;
}

export function CreateArchiveDialog({ unitId, unitInstitution = null, onClose, onCreated }: {
    unitId: string;
    /** Le propriétaire de l'unité : sans autre choix, l'archive lui appartient, et son modèle de codification guide la cote. Sans propriétaire : dépôt national, cote libre. */
    unitInstitution?: string | null;
    onClose: () => void;
    onCreated: () => void;
}) {
    const { physicalArchives } = useSession();
    const [cote, setCote] = useState('');
    const [intitule, setIntitule] = useState('');
    const [support, setSupport] = useState('');
    const [etatPhysique, setEtatPhysique] = useState('');
    const [description, setDescription] = useState('');
    const [documentId, setDocumentId] = useState<string | null>(null);
    const [institutionId, setInstitutionId] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const extra = useOptionalFields('archive');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command('/archives', { ...extra.payload(), uniteStockageId: unitId, cote: cote.trim(), intitule: intitule.trim() || null, support: support.trim() || null, etatPhysique: etatPhysique.trim() || null, description: description.trim() || null, ...originPayload(institutionId, departmentId), documentId }, crypto.randomUUID(), 'POST');
            onCreated();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Créer une archive physique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                
                {unitInstitution ? <CodeField kind="ARCHIVE_PHYSIQUE" institutionId={institutionId || unitInstitution} value={cote} onChange={setCote} label="Cote" maxLength={150} disabled={busy}/> : <Field label="Cote" wide><input value={cote} onChange={e => setCote(e.target.value)} required maxLength={150} disabled={busy}/></Field>}
                <Field label="Intitulé" hint="Le titre court sous lequel on la cherchera, par exemple « Dossier personnel Camara, 2015 »." wide><input value={intitule} onChange={e => setIntitule(e.target.value)} maxLength={500} disabled={busy}/></Field>
                <Field label="Support" hint="Optionnel"><input value={support} onChange={e => setSupport(e.target.value)} maxLength={80} disabled={busy} list="physical-support"/></Field><Suggestions id="physical-support" field="SUPPORT"/>
                <Field label="État physique" hint="Optionnel"><input value={etatPhysique} onChange={e => setEtatPhysique(e.target.value)} maxLength={40} disabled={busy} list="physical-etat"/></Field><Suggestions id="physical-etat" field="ETAT_PHYSIQUE"/>
                <ArchiveRecordPicker kind="documents" institution={institutionId} department={departmentId || null} value={documentId}
                    disabled={busy} onChange={setDocumentId} />
                <OriginFields institutionId={institutionId} departmentId={departmentId} onChange={(i, d) => { if (i !== institutionId || d !== departmentId) setDocumentId(null); setInstitutionId(i); setDepartmentId(d); }} disabled={busy} hint="Facultatif : l’institution qui a produit ces archives (celle du document quand il y en a un)."/>
                <Field label="Description" wide><textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy}/></Field>
            <details className="span2"><summary>Informations complémentaires</summary><div className="form-grid"><OptionalFields form={extra} disabled={busy}/></div></details>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Créer</button></footer>
        </form>
    </Modal>;
}

export function PhysicalArchivesPage({ initialArchiveId }: {
    initialArchiveId?: string;
} = {}) {
    const { me, physicalArchives, epoch } = useSession();
    const [tab, setTab] = useState<PhysicalTab>('magasins');
    const [countsRevision, setCountsRevision] = useState(0);
    const [creatingShelving, setCreatingShelving] = useState(false);
    const [creatingLocation, setCreatingLocation] = useState(false);
    const [creatingUnit, setCreatingUnit] = useState(false);
    const [creatingArchive, setCreatingArchive] = useState(false);
    const [inventorying, setInventorying] = useState(false);
    const [settingsFor, setSettingsFor] = useState<StorageUnit | null>(null);
    const [readingsFor, setReadingsFor] = useState<StorageUnit | null>(null);
    const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
    const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
    const [selectedArchiveId, setSelectedArchiveId] = useState<string | null>(initialArchiveId ?? null);
    useEffect(() => {
        if (!initialArchiveId) return;
        let alive = true;
        physicalArchives!.archive(initialArchiveId).then(archive => { if (alive) setSelectedUnitId(archive.uniteStockageId); }).catch(() => {});
        return () => { alive = false; };
    }, [initialArchiveId]);
    // créer un emplacement : à qui peut en gérer quelque part ; chaque lieu, chaque unité se gère ensuite selon son propriétaire (sans propriétaire : niveau national)
    const canManage = canAnywhere(me, 'PHYSICALARCHIVES_LOCATION_MANAGE');
    const managesPlace = (owner: string | null | undefined) => can(me, 'PHYSICALARCHIVES_LOCATION_MANAGE', { institutionId: owner ?? null });
    const [pendingLocation, setPendingLocation] = useState<string | null>(null);
    const [pendingUnit, setPendingUnit] = useState<string | null>(null);
    const [actionError, setActionError] = useState<unknown>(null);

    const locationsQ = useResource(s => physicalArchives!.locations(s), 'physical-locations:' + epoch);
    const locations = useMemo(() => (locationsQ.data ?? []).slice().sort((a, b) => a.libelle.localeCompare(b.libelle)), [locationsQ.data]);
    const locationById = useMemo(() => new Map(locations.map(l => [l.id, l] as const)), [locations]);
    const placeOfUnit = (u: StorageUnit) => placeText({ cote: u.cote, localisation: locationPath(u.localisationId, locationById) });
    const allUnitsQ = useResource(s => physicalArchives!.storageUnits(s), 'physical-units-all:' + epoch);
    const allUnits = allUnitsQ.data ?? [];
    // le lieu ouvert : celui qu'on a choisi, sinon celui de l'unité ouverte (lien profond vers une archive)
    const placeId = selectedLocationId ?? allUnits.find(u => u.id === selectedUnitId)?.localisationId ?? null;
    const unitsQ = useResource(s => placeId ? physicalArchives!.storageUnitsByLocation(placeId, s) : Promise.resolve([]), 'physical-units:' + placeId + ':' + epoch);
    const units = unitsQ.data ?? [];
    // un lieu qui n'a qu'une unité la montre ouverte, sans un clic de plus
    const onlyUnit = units.length === 1 ? units[0]!.id : null;
    useEffect(() => { if (onlyUnit && !selectedUnitId) setSelectedUnitId(onlyUnit); }, [onlyUnit, selectedUnitId]);

    const archivesQ = useResource(s => selectedUnitId ? physicalArchives!.archivesByStorageUnit(selectedUnitId, s) : Promise.resolve([]), 'physical-archives-list:' + selectedUnitId + ':' + epoch);
    const archives = archivesQ.data ?? [];
    const selectedArchive = archives.find(a => a.id === selectedArchiveId) ?? null;
    const selectedUnit = units.find(u => u.id === selectedUnitId) ?? allUnits.find(u => u.id === selectedUnitId) ?? null;
    const canManageArchives = !!selectedUnit && can(me, 'PHYSICALARCHIVES_MANAGE', { institutionId: selectedUnit.institutionId ?? null });

    const toggleLocation = async (location: Localisation) => {
        setPendingLocation(location.id);
        setActionError(null);
        try {
            await physicalArchives!.command(`/locations/${location.id}/${location.statut === 'ACTIVE' ? 'deactivate' : 'activate'}`, {}, crypto.randomUUID(), 'POST');
            locationsQ.refresh();
        }
        catch (e) {
            setActionError(e);
        }
        finally {
            setPendingLocation(null);
        }
    };
    const toggleUnit = async (unit: StorageUnit) => {
        setPendingUnit(unit.id);
        setActionError(null);
        try {
            await physicalArchives!.command(`/storage-units/${unit.id}/${unit.statut === 'ACTIVE' ? 'deactivate' : 'activate'}`, {}, crypto.randomUUID(), 'POST');
            unitsQ.refresh();
            allUnitsQ.refresh();
        }
        catch (e) {
            setActionError(e);
        }
        finally {
            setPendingUnit(null);
        }
    };
    const selectLocation = (location: Localisation) => { setSelectedLocationId(location.id); setSelectedUnitId(null); };
    /** Ouvre une archive trouvée : l'arbre se place sur son lieu (on voit ce qui l'entoure) et sa fiche s'ouvre. */
    const openFound = (found: { id: string; habituel: { unitId: string } }) => {
        const unit = allUnits.find(u => u.id === found.habituel.unitId);
        setSelectedLocationId(unit?.localisationId ?? null);
        setSelectedUnitId(found.habituel.unitId);
        setSelectedArchiveId(found.id);
        setTab('magasins');
    };
    const changeTab = (next: PhysicalTab) => { setTab(next); setCountsRevision(r => r + 1); };

    return <><PageHead eyebrow="ARCHIVES PHYSIQUES" title="Archives physiques"
        description="Retrouver une archive papier, parcourir les magasins, suivre les sorties de réserve.">
        {canManage && <span className="table-actions">
            <button className="btn primary" onClick={() => setCreatingShelving(true)}>Créer un rangement détaillé</button>
            <ActionsMenu label="Plus">{close => <button type="button" className="btn secondary"
                onClick={() => { close(); setCreatingLocation(true); }}>Créer un emplacement</button>}</ActionsMenu>
        </span>}
    </PageHead>
        {Boolean(actionError) && <ErrorNotice error={actionError}/>}
        <PhysicalArchiveFinder locations={locations} onOpen={openFound}/>
        <PhysicalTabBar tabs={physicalTabs(me)} active={tab} revision={countsRevision} onChange={changeTab}/>
        <div role="tabpanel" id="pa-tabpanel" aria-labelledby={'pa-tab-' + tab}>
            {tab === 'magasins' && <PhysicalStorage places={locationsQ} allUnits={allUnits} selectedId={placeId} onSelect={selectLocation}
                placeActions={{ manages: l => managesPlace(l.institutionId), pendingId: pendingLocation, onToggle: toggleLocation,
                    onAddUnit: () => setCreatingUnit(true) }}
                units={unitsQ} openUnitId={selectedUnitId} onOpenUnit={setSelectedUnitId}
                unitActions={{ manages: u => managesPlace(u.institutionId), pendingId: pendingUnit, onToggle: toggleUnit,
                    onReadings: setReadingsFor, onSettings: setSettingsFor }}>
                <UnitArchives unit={selectedUnit} archives={archivesQ} canCreate={canManageArchives}
                    canVerify={!!selectedUnit && can(me, 'PHYSICALARCHIVES_VERIFY', { institutionId: selectedUnit.institutionId ?? null })}
                    onOpen={setSelectedArchiveId} onCreate={() => setCreatingArchive(true)} onInventory={() => setInventorying(true)}
                    placeOfUnit={placeOfUnit}/>
            </PhysicalStorage>}
            {tab === 'sorties' && <ExitQueueSection />}
            {tab === 'suivi' && <><PhysicalGapsSection /><ConditionAlertsSection /></>}
            {tab === 'occupation' && <PhysicalOccupationSection />}
            {tab === 'elimination' && <PhysicalEliminationSection />}
            {tab === 'risques' && <PhysicalRiskSection />}
        </div>
        {creatingShelving && <ShelvingDialog locations={locations} onClose={()=>setCreatingShelving(false)} onCreated={unit=>{locationsQ.refresh();allUnitsQ.refresh();setSelectedLocationId(unit.localisationId);setSelectedUnitId(unit.id);}}/>}
        {creatingLocation && <CreateLocationDialog locations={locations} onClose={() => setCreatingLocation(false)} onCreated={locationsQ.refresh}/>}
        {creatingUnit && placeId && <CreateStorageUnitDialog locationId={placeId} onClose={() => setCreatingUnit(false)} onCreated={() => { unitsQ.refresh(); allUnitsQ.refresh(); }}/>}
        {settingsFor && <UnitSettingsDialog unit={settingsFor} onClose={() => setSettingsFor(null)} onSaved={() => { unitsQ.refresh(); allUnitsQ.refresh(); }}/>}
        {readingsFor && <ReadingsDialog unit={readingsFor} canRecord={can(me, 'PHYSICALARCHIVES_VERIFY', { institutionId: readingsFor.institutionId ?? null })} onClose={() => setReadingsFor(null)} onChanged={() => { unitsQ.refresh(); allUnitsQ.refresh(); }}/>}
        {inventorying && selectedUnit && <PhysicalInventoryDialog unit={selectedUnit}
            place={locationPath(selectedUnit.localisationId, locationById).join(' › ')} archives={archives} onClose={() => setInventorying(false)} onDone={archivesQ.refresh}/>}
        {creatingArchive && selectedUnitId && <CreateArchiveDialog unitId={selectedUnitId} unitInstitution={selectedUnit?.institutionId ?? null} onClose={() => setCreatingArchive(false)} onCreated={archivesQ.refresh}/>}
        {selectedArchive && <ArchiveFiche archive={selectedArchive} onClose={() => setSelectedArchiveId(null)} onChanged={archivesQ.refresh}/>}
        </>;
}

export function RestorationListPage() {
    const { physicalArchives, epoch } = useSession();
    const q = useResource<RestorationListItem[]>(s => physicalArchives!.restorations(s), 'restorations-all:' + epoch);
    const items = q.data ?? [];
    return <><PageHead eyebrow="PATRIMOINE" title="Restauration" description="Vue d'ensemble des interventions de restauration déclarées sur les archives physiques."/>
        <div className="panel">
            {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh}/> : items.length ? <div className="table-scroll"><table><thead><tr><th>Cote</th><th>Intervention</th><th>Statut</th><th>Diagnostic</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td>{item.archiveCote}</td><td>{item.intitule}<ResourceDetailsButton resource="restoration" id={item.id} title={item.intitule} /></td><td><Badge value={item.statut}/></td><td>{formatDate(item.dateDiagnostic)}</td><td><button className="btn small secondary" onClick={() => navigate('/app/archives-physiques?archive=' + encodeURIComponent(item.archivePhysiqueId))}>Ouvrir</button></td></tr>)}</tbody></table></div> : <Empty title="Aucune intervention" description="Aucune intervention de restauration n'a encore été déclarée."/>}
        </div>
    </>;
}
