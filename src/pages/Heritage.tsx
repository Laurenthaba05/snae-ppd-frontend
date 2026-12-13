import { ReferentialsPanel } from '../ui/HeritageReferentials';
import { ResourceDetailsButton } from '../ui/ResourceDetails';
import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { useWorkspace } from '../ui/workspace';
import { can } from '../core/policy';
import { heritageTabs } from '../core/heritagePage';
import type { HeritageTab } from '../core/heritagePage';
import { HeritageAssetsPanel } from '../ui/HeritageAssets';
import { HeritageEntriesPanel } from '../ui/HeritageEntries';
import { PlacementsPanel } from '../ui/HeritagePlacement';
import { RecolementsPanel } from '../ui/HeritageRecolement';
import { ConservationQueuePanel } from '../ui/HeritageConservation';
import { MovementsPanel } from '../ui/HeritageMovements';
import { DigitizationOrdersPanel } from '../ui/HeritageDigitization';
import { DossiersPanel } from '../ui/HeritageDossiers';
import { DeaccessionsPanel } from '../ui/HeritageDeaccessions';
import { PageHead, Busy, ErrorNotice, Empty, useResource, Modal, Field, formatDate } from '../ui/components';
import type { Place, HistoricalEvent, Subject } from '../core/types';

/** Patrimoine historique et documentaire : les biens patrimoniaux (inventaire, description scientifique, provenance, valeur) et les référentiels qui les décrivent. */
export function HeritagePage({ initialAssetId }: { initialAssetId?: string } = {}) {
    const { me } = useSession();
    const [tab, setTab] = useState<HeritageTab>('biens');
    const tabs = heritageTabs(can(me, 'PHYSICALARCHIVES_READ', {}));
    return <><PageHead title="Patrimoine historique et documentaire" description="Inventaire des biens patrimoniaux, entrées et provenance, localisation, description scientifique et valeur ; référentiels des lieux, événements et sujets."/>
        <div role="tablist" className="asset-tabs page-tabs heritage-tabs" aria-label="Sections du patrimoine">
            {tabs.map(({ key, text, title }) => <button key={key} role="tab" type="button" title={title} aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{text}</button>)}
        </div>
        {tab === 'biens' ? <HeritageAssetsPanel initialAssetId={initialAssetId} /> : tab === 'entrees' ? <HeritageEntriesPanel /> : tab === 'localisation' ? <PlacementsPanel /> : tab === 'recolements' ? <RecolementsPanel /> : tab === 'conservation' ? <ConservationQueuePanel /> : tab === 'mouvements' ? <MovementsPanel /> : tab === 'dossiers' ? <DossiersPanel /> : tab === 'numerisation' ? <DigitizationOrdersPanel /> : tab === 'sorties' ? <DeaccessionsPanel /> : <ReferentialsPanel />}
    </>;
}

function TagPlaceDialog({ documentId, places, onClose, onTagged }: {
    documentId: string;
    places: Place[];
    onClose: () => void;
    onTagged: () => void;
}) {
    const { heritage } = useSession();
    const [placeId, setPlaceId] = useState('');
    const [roleLieu, setRoleLieu] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await heritage!.command(`/documents/${documentId}/places/${placeId}`, { roleLieu: roleLieu.trim() }, crypto.randomUUID(), 'POST');
            onTagged();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Associer un lieu" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Lieu" wide><select value={placeId} onChange={e => setPlaceId(e.target.value)} required disabled={busy}><option value="">Choisir un lieu</option>{places.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}</select></Field>
                <Field label="Rôle" hint="Ex. LIEU_PRODUCTION, LIEU_EVENEMENT" wide><input value={roleLieu} onChange={e => setRoleLieu(e.target.value)} required maxLength={50} disabled={busy}/></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy || !placeId}>Associer</button></footer>
        </form>
    </Modal>;
}

function TagHistoricalEventDialog({ documentId, events, onClose, onTagged }: {
    documentId: string;
    events: HistoricalEvent[];
    onClose: () => void;
    onTagged: () => void;
}) {
    const { heritage } = useSession();
    const [eventId, setEventId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await heritage!.command(`/documents/${documentId}/historical-events/${eventId}`, {}, crypto.randomUUID(), 'POST');
            onTagged();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Associer un événement historique" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Événement" wide><select value={eventId} onChange={e => setEventId(e.target.value)} required disabled={busy}><option value="">Choisir un événement</option>{events.map(ev => <option key={ev.id} value={ev.id}>{ev.titre}</option>)}</select></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy || !eventId}>Associer</button></footer>
        </form>
    </Modal>;
}

function TagSubjectDialog({ documentId, subjects, onClose, onTagged }: {
    documentId: string;
    subjects: Subject[];
    onClose: () => void;
    onTagged: () => void;
}) {
    const { heritage } = useSession();
    const [subjectId, setSubjectId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await heritage!.command(`/documents/${documentId}/subjects/${subjectId}`, {}, crypto.randomUUID(), 'POST');
            onTagged();
            onClose();
        }
        catch (e) {
            setError(e);
        }
        finally {
            setBusy(false);
        }
    };
    return <Modal title="Associer un sujet" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Sujet" wide><select value={subjectId} onChange={e => setSubjectId(e.target.value)} required disabled={busy}><option value="">Choisir un sujet</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.terme}</option>)}</select></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy || !subjectId}>Associer</button></footer>
        </form>
    </Modal>;
}

function CreateTextDialog({ documentId, onClose, onCreated }: {
    documentId: string;
    onClose: () => void;
    onCreated: () => void;
}) {
    const { heritage } = useSession();
    const [langue, setLangue] = useState('');
    const [typeTexte, setTypeTexte] = useState('');
    const [contenu, setContenu] = useState('');
    const [estOriginal, setEstOriginal] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await heritage!.command(`/documents/${documentId}/texts`, { langue: langue.trim(), typeTexte: typeTexte.trim(), contenu, estOriginal }, crypto.randomUUID(), 'POST');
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
    return <Modal title="Ajouter un texte multilingue" onClose={onClose} locked={busy} wide>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Langue" hint="Code ISO, ex. fr, en"><input value={langue} onChange={e => setLangue(e.target.value)} required maxLength={20} disabled={busy}/></Field>
                <Field label="Type" hint="Ex. TRANSCRIPTION, TRADUCTION"><input value={typeTexte} onChange={e => setTypeTexte(e.target.value)} required maxLength={30} disabled={busy}/></Field>
                <Field label="Original ?"><select value={estOriginal ? 'oui' : 'non'} onChange={e => setEstOriginal(e.target.value === 'oui')} disabled={busy}><option value="non">Non</option><option value="oui">Oui</option></select></Field>
                <Field label="Contenu" wide><textarea value={contenu} onChange={e => setContenu(e.target.value)} required rows={8} disabled={busy}/></Field>
            </div>
            {error ? <ErrorNotice error={error}/> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Ajouter</button></footer>
        </form>
    </Modal>;
}

export function HeritagePanel({ documentId, onCount }: {
    documentId: string;
    /** Prévenu une fois tout lu : le nombre de lieux, d'événements, de sujets et de textes. */
    onCount?: (count: number) => void;
}) {
    const { me, heritage, epoch } = useSession();
    const { scope } = useWorkspace();
    const canManage = can(me, 'HERITAGE_TAG_MANAGE', scope);
    const [tagging, setTagging] = useState(false);
    const [taggingEvent, setTaggingEvent] = useState(false);
    const [taggingSubject, setTaggingSubject] = useState(false);
    const [addingText, setAddingText] = useState(false);
    const placesQ = useResource(s => heritage!.documentPlaces(documentId, s), 'document-places:' + documentId + epoch);
    const eventsQ = useResource(s => heritage!.documentHistoricalEvents(documentId, s), 'document-heritage-events:' + documentId + epoch);
    const subjectsQ = useResource(s => heritage!.documentSubjects(documentId, s), 'document-subjects:' + documentId + epoch);
    const textsQ = useResource(s => heritage!.documentTexts(documentId, s), 'document-texts:' + documentId + epoch);
    const allPlacesQ = useResource<Place[]>(s => heritage!.places(s), 'heritage-places:' + epoch);
    const allEventsQ = useResource<HistoricalEvent[]>(s => heritage!.historicalEvents(s), 'heritage-events:' + epoch);
    const allSubjectsQ = useResource<Subject[]>(s => heritage!.subjects(s), 'heritage-subjects:' + epoch);
    const places = placesQ.data ?? [];
    const events = eventsQ.data ?? [];
    const subjects = subjectsQ.data ?? [];
    const texts = textsQ.data ?? [];
    const read = [placesQ, eventsQ, subjectsQ, textsQ].every(q => !q.loading && !q.error);
    const total = places.length + events.length + subjects.length + texts.length;
    useEffect(() => { if (read) onCount?.(total); }, [read, total, onCount]);
    return <section className="panel"><div className="section-heading"><h3>Patrimoine</h3>{canManage && <div className="table-actions"><button className="btn small secondary" onClick={() => setTagging(true)}>Associer un lieu</button><button className="btn small secondary" onClick={() => setTaggingEvent(true)}>Associer un événement</button><button className="btn small secondary" onClick={() => setTaggingSubject(true)}>Associer un sujet</button></div>}</div>
        {placesQ.loading || eventsQ.loading || subjectsQ.loading ? <Busy /> : <div className="form-grid">
            <div><h4>Lieux</h4>{places.length ? <ul>{places.map(p => <li key={p.place.id}>{p.place.nom} — {p.roleLieu}</li>)}</ul> : <Empty title="Aucun lieu associé"/>}</div>
            <div><h4>Événements historiques</h4>{events.length ? <ul>{events.map(ev => <li key={ev.id}>{ev.titre}</li>)}</ul> : <Empty title="Aucun événement associé"/>}</div>
            <div><h4>Sujets</h4>{subjects.length ? <ul>{subjects.map(s => <li key={s.id}>{s.terme}</li>)}</ul> : <Empty title="Aucun sujet associé"/>}</div>
        </div>}
        <div className="section-heading"><h4>Textes multilingues</h4>{canManage && <button className="btn small secondary" onClick={() => setAddingText(true)}>Ajouter un texte</button>}</div>
        {textsQ.loading ? <Busy /> : textsQ.error ? <ErrorNotice error={textsQ.error} onRetry={textsQ.refresh}/> : texts.length ? <div className="table-scroll"><table><thead><tr><th>Langue</th><th>Type</th><th>Original</th><th>Créé le</th></tr></thead><tbody>{texts.map(t => <tr key={t.id}><td>{t.langue}<ResourceDetailsButton resource="heritageText" id={t.id} /></td><td>{t.typeTexte}</td><td>{t.estOriginal ? 'Oui' : 'Non'}</td><td>{formatDate(t.createdAt)}</td></tr>)}</tbody></table></div> : <Empty title="Aucun texte multilingue" description="Ajoutez une transcription ou une traduction."/>}
        {tagging && <TagPlaceDialog documentId={documentId} places={allPlacesQ.data ?? []} onClose={() => setTagging(false)} onTagged={placesQ.refresh}/>}
        {taggingEvent && <TagHistoricalEventDialog documentId={documentId} events={allEventsQ.data ?? []} onClose={() => setTaggingEvent(false)} onTagged={eventsQ.refresh}/>}
        {taggingSubject && <TagSubjectDialog documentId={documentId} subjects={allSubjectsQ.data ?? []} onClose={() => setTaggingSubject(false)} onTagged={subjectsQ.refresh}/>}
        {addingText && <CreateTextDialog documentId={documentId} onClose={() => setAddingText(false)} onCreated={textsQ.refresh}/>}
    </section>;
}
