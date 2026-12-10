import React, { useMemo, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { commandKey } from '../api/archives';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { Badge, Busy, CopyId, Empty, ErrorNotice, Field, Modal, Notice, useResource } from './components';
import { useAuthorities } from './DepositAgreements';
import { navigate } from './navigation';
import { DossierPaperArchives } from './PhysicalDossierLink';
import { EXTENT_UNITS } from '../core/archivalDescription';
import { formatDay } from '../core/format';
import {
    LANGUAGE_SUGGESTIONS, PERSONAL_LABELS, RELATION_TYPES, dossierBody, dossierProblems, extentText, extremeDates, formOfDossier, formOfInfo, groupRelations, infoBody, infoGaps, infoProblems,
    languageLabel, relationProblems,
    type DocumentRelation, type DocumentRelations, type DossierForm, type InfoForm, type PersonalData, type RelationType, type Volumetry
} from '../core/recordInfo';
import type { Dossier, RecordDocument } from '../core/types';

/** Le nom du type documentaire (le catalogue est partagé et mis en cache par la session) : jamais son identifiant. */
export function DocumentTypeName({ id }: { id: string }) {
    const { records, epoch } = useSession();
    const q = useResource(signal => records!.documentTypes(signal), 'record-type-names:' + epoch);
    return <>{q.data?.find(t => t.id === id)?.label ?? (q.loading ? '…' : 'Type documentaire')}</>;
}

export function ClassificationName({ id, institutionId }: { id: string | null | undefined; institutionId: string }) {
    const { classification, epoch } = useSession();
    const q = useResource(s => id ? classification!.nodes(institutionId, s) : Promise.resolve([]), 'classification-label:' + institutionId + ':' + id + ':' + epoch);
    const node = q.data?.find(n => n.id === id);
    return <>{!id ? '—' : node ? [node.code, node.libelle].filter(Boolean).join(' · ') : q.loading ? '…' : 'Rubrique non disponible'}</>;
}

/** Le dossier qui contient un document, par sa cote et son intitulé, avec le lien pour l'ouvrir. */
export function DossierLink({ id }: { id: string }) {
    const { records, epoch } = useSession();
    const q = useResource<Dossier | null>(signal => records!.dossier(id, signal).catch(() => null), `record-dossier-link:${id}:${epoch}`);
    if (q.loading && q.data === undefined) return <>…</>;
    return q.data ? <button type="button" className="text-link" onClick={() => navigate('/app/dossiers/' + id)}>{q.data.reference} · {q.data.title}</button> : <>Dossier non lisible</>;
}

const Yes = ({ children }: { children: React.ReactNode }) => <span className="record-flag">{children}</span>;

/** Les informations d'archivage d'un document : identifiant pérenne, langue, étendue, ancienne cote, données personnelles, document essentiel. */
export function DocumentArchivalPanel({ document: d, canEdit, onChanged }: { document: RecordDocument; canEdit: boolean; onChanged: () => void }) {
    const [editing, setEditing] = useState(false);
    const gaps = d.destroyed ? [] : infoGaps({ language: d.language, extentQuantity: d.extentQuantity, personalData: d.personalData });
    const extent = extentText(d.extentQuantity, d.extentUnit);
    const personal = d.personalData && d.personalData !== 'A_EVALUER' ? d.personalData : null;
    const editable = canEdit && !d.destroyed;
    return <section className="panel record-info" aria-label="Informations d’archivage">
        <div className="section-heading"><h3>Informations d’archivage</h3>
            {editable && <button type="button" className="btn small secondary" onClick={() => setEditing(true)}>Modifier</button>}</div>
        <div className="record-info-body">
            {d.persistentId && <div className="record-id">
                <span>Identifiant pérenne</span>
                <CopyId value={d.persistentId} full />
                <small>Il ne change jamais, même si la cote change.</small>
            </div>}
            {(d.language || extent || d.formerReference || personal || d.essential) && <dl className="f3-description-list">
                {d.language && <div><dt>Langue du contenu</dt><dd>{languageLabel(d.language)}</dd></div>}
                {extent && <div><dt>Étendue</dt><dd>{extent}</dd></div>}
                {d.formerReference && <div><dt>Ancienne cote</dt><dd>{d.formerReference}
                    {d.formerReferenceOrigin && <small className="cell-sub">{d.formerReferenceOrigin}</small>}</dd></div>}
                {personal && <div><dt>Données personnelles</dt><dd><Badge value={personal} label={PERSONAL_LABELS[personal]} />
                    {d.sensitiveData && <> <Yes>sensibles</Yes></>}
                    {d.personalDataNature && <small className="cell-sub">{d.personalDataNature}</small>}</dd></div>}
                {d.essential && <div><dt>Document essentiel</dt><dd><Yes>Essentiel</Yes>
                    <small className="cell-sub">{d.essentialReason}</small></dd></div>}
            </dl>}
            {gaps.length > 0 && <div className="record-gaps">
                <p>À compléter : {gaps.join(', ')}.</p>
                {editable && <button type="button" className="btn small primary" onClick={() => setEditing(true)}>Compléter</button>}
            </div>}
            {d.essential && <Notice tone="warning">Un document essentiel ne peut pas être éliminé tant que cette mention n’est pas retirée, avec son motif.</Notice>}
        </div>
        {editing && <DocumentInfoDialog document={d} onClose={() => setEditing(false)} onSaved={onChanged} />}
    </section>;
}

function DocumentInfoDialog({ document: d, onClose, onSaved }: { document: RecordDocument; onClose: () => void; onSaved: () => void }) {
    const { records } = useSession();
    const [form, setForm] = useState<InfoForm>(formOfInfo({ language: d.language, extentQuantity: d.extentQuantity, extentUnit: d.extentUnit, formerReference: d.formerReference, formerReferenceOrigin: d.formerReferenceOrigin,
        personalData: d.personalData, sensitiveData: d.sensitiveData, personalDataNature: d.personalDataNature, essential: d.essential, essentialReason: d.essentialReason }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intention = useRef<ReturnType<typeof commandKey> | null>(null);
    const problems = useMemo(() => infoProblems(form), [form]);
    const set = <K extends keyof InfoForm>(key: K, value: InfoForm[K]) => setForm(f => ({ ...f, [key]: value }));
    const text = (key: keyof InfoForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(key, e.target.value as never);
    const present = form.personalData === 'PRESENTES';
    const canSave = !busy && problems.length === 0 && form.reason.trim().length > 0;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canSave) return;
        setBusy(true); setError(null);
        const body = infoBody(form, d.versionLock);
        intention.current = commandKey(intention.current, body);
        try { await records!.saveDocumentInfo(d.id, body, intention.current.key); onSaved(); onClose(); } catch (e) { setError(e); } finally { setBusy(false); }
    };
    return <Modal wide title="Informations d’archivage" subtitle={d.reference} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Langue du contenu" hint="Code de langue : fra, eng, fuf (pular)… Les suggestions couvrent les langues les plus courantes."><input list="record-languages" value={form.language} onChange={text('language')} maxLength={35} disabled={busy} />
                    <datalist id="record-languages">{LANGUAGE_SUGGESTIONS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}</datalist></Field>
                <div className="form-row">
                    <Field label="Étendue : quantité" hint="Pages, feuillets, pièces…"><input inputMode="decimal" value={form.extentQuantity} onChange={text('extentQuantity')} maxLength={15} disabled={busy} placeholder="12" /></Field>
                    <Field label="Étendue : unité"><select value={form.extentUnit} onChange={text('extentUnit')} disabled={busy}><option value="">Aucune</option>{EXTENT_UNITS.map(u => <option key={u.code} value={u.code}>{u.label}</option>)}</select></Field>
                </div>
                <Field label="Ancienne cote" hint="La cote sous un ancien plan de classement : on retrouve le document par elle."><input value={form.formerReference} onChange={text('formerReference')} maxLength={150} disabled={busy} /></Field>
                <Field label="Origine de l’ancienne cote" hint="Quel plan, quelle année."><input value={form.formerReferenceOrigin} onChange={text('formerReferenceOrigin')} maxLength={200} disabled={busy} /></Field>
                <Field label="Données personnelles" hint="Sert à fixer les délais de communication et les occultations."><select value={form.personalData} onChange={e => set('personalData', e.target.value as PersonalData)} disabled={busy}>
                    {(Object.keys(PERSONAL_LABELS) as PersonalData[]).map(k => <option key={k} value={k}>{PERSONAL_LABELS[k]}</option>)}</select></Field>
                <label className="field check-field"><span><input type="checkbox" checked={present && form.sensitiveData} onChange={e => set('sensitiveData', e.target.checked)} disabled={busy || !present} /> Données sensibles</span><small>Santé, opinions, origine, condamnations… Suppose des données personnelles présentes.</small></label>
                <Field label="Nature des données personnelles" wide hint={present ? 'Quelles données : noms et adresses d’agents, dossiers médicaux…' : 'Seulement si des données personnelles sont présentes.'}><textarea value={form.personalDataNature} onChange={text('personalDataNature')} rows={2} maxLength={2000} disabled={busy || !present} /></Field>
                <label className="field span2 check-field"><span><input type="checkbox" checked={form.essential} onChange={e => set('essential', e.target.checked)} disabled={busy} /> Document essentiel</span><small>Nécessaire à la continuité de l’institution (titre de propriété, état civil…). Il ne pourra pas être éliminé.</small></label>
                <Field label="Motif de la mention « essentiel »" wide hint={form.essential ? 'Obligatoire.' : undefined}><textarea value={form.essentialReason} onChange={text('essentialReason')} rows={2} maxLength={2000} disabled={busy || !form.essential} /></Field>
                <Field label="Motif de la modification *" wide hint="Conservé dans le journal : pourquoi on précise ou corrige ces informations."><textarea value={form.reason} onChange={text('reason')} rows={2} maxLength={2000} disabled={busy} required /></Field>
            </div>
            {problems.length > 0 && <ul className="relation-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={!canSave}>Enregistrer</button></footer>
        </form>
    </Modal>;
}

/** Les relations d'un document avec d'autres : « remplace », « est une annexe de », « répond à »… lues dans les deux sens. */
export function DocumentRelationsPanel({ document: d, canEdit }: { document: RecordDocument; canEdit: boolean }) {
    const { records, epoch } = useSession();
    const q = useResource<DocumentRelations>(signal => records!.documentRelations(d.id, signal), `document-relations:${d.id}:${epoch}`);
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState<DocumentRelation | null>(null);
    const [confirming, setConfirming] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intention = useRef<ReturnType<typeof commandKey> | null>(null);
    const groups = useMemo(() => groupRelations(q.data?.items ?? []), [q.data]);
    const remove = async (r: DocumentRelation) => {
        if (busy) return;
        setBusy(true); setError(null);
        intention.current = commandKey(intention.current, { remove: r.id, version: r.version });
        try { await records!.deleteRelation(d.id, r.id, r.version, intention.current.key); setConfirming(null); q.refresh(); } catch (e) { setError(e); } finally { setBusy(false); }
    };
    return <section className="panel document-relations" aria-label="Relations avec d’autres documents">
        <div className="section-heading"><h3>Relations avec d’autres documents</h3>{canEdit && !d.destroyed && <button type="button" className="btn small secondary" onClick={() => setAdding(true)}>Ajouter une relation</button>}</div>
        {q.loading && !q.data ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : groups.length === 0 ? <Empty title="Aucune relation" description="Un document peut en remplacer un autre, en être l’annexe, y répondre, en être la traduction ou la copie." icon="link" />
                : <div className="relation-groups">{groups.map(g => <div key={g.label} className="relation-group"><h4>Ce document {g.label}</h4>
                    <ul>{g.items.map(r => <li key={r.id}>
                        <button type="button" className="text-link" onClick={() => navigate('/app/documents/' + r.other.id)}><strong>{r.other.reference}</strong> · {r.other.title}</button>
                        {r.other.destroyed && <> <Badge value="DETRUIT" label="Détruit" /></>}
                        {r.comment && <small className="cell-sub">{r.comment}</small>}
                        {canEdit && r.outgoing && !d.destroyed && (confirming === r.id
                            ? <span className="relation-actions"><span className="relation-confirm">Supprimer cette relation ?</span> <button type="button" className="btn small danger" disabled={busy} onClick={() => void remove(r)}>Supprimer</button> <button type="button" className="btn small secondary" disabled={busy} onClick={() => setConfirming(null)}>Garder</button></span>
                            : <span className="relation-actions"><button type="button" className="btn small secondary" onClick={() => setEditing(r)}>Commentaire</button> <button type="button" className="btn small danger-outline" onClick={() => setConfirming(r.id)}>Supprimer</button></span>)}
                    </li>)}</ul></div>)}</div>}
        {q.data && q.data.unreadable > 0 && <Notice tone="warning">{q.data.unreadable === 1 ? 'Une relation concerne un document que vous n’avez pas le droit de lire.' : `${q.data.unreadable} relations concernent des documents que vous n’avez pas le droit de lire.`}</Notice>}
        {error ? <ErrorNotice error={error} /> : null}
        {adding && <RelationDialog document={d} onClose={() => setAdding(false)} onSaved={q.refresh} />}
        {editing && <RelationCommentDialog document={d} relation={editing} onClose={() => setEditing(null)} onSaved={q.refresh} />}
    </section>;
}

function RelationDialog({ document: d, onClose, onSaved }: { document: RecordDocument; onClose: () => void; onSaved: () => void }) {
    const { records } = useSession();
    const [type, setType] = useState<RelationType>('REMPLACE');
    const [targetId, setTargetId] = useState<string | null>(null);
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intention = useRef<ReturnType<typeof commandKey> | null>(null);
    const problems = relationProblems(d.id, targetId, comment);
    const hint = RELATION_TYPES.find(r => r.type === type)?.hint;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || problems.length) return;
        setBusy(true); setError(null);
        intention.current = commandKey(intention.current, { type, targetId, comment });
        try { await records!.addRelation(d.id, targetId!, type, comment.trim() || null, intention.current.key); onSaved(); onClose(); } catch (e) { setError(e); } finally { setBusy(false); }
    };
    return <Modal title="Ajouter une relation" subtitle={d.reference} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Ce document…" wide hint={hint}><select value={type} onChange={e => setType(e.target.value as RelationType)} disabled={busy}>{RELATION_TYPES.map(r => <option key={r.type} value={r.type}>{r.label}</option>)}</select></Field>
                <ArchiveRecordPicker kind="documents" institution={d.institutionId} value={targetId} disabled={busy} required onChange={setTargetId} />
                <Field label="Commentaire" wide hint="Facultatif : précise la relation (annexe 1, version de 2019…)."><textarea value={comment} onChange={e => setComment(e.target.value)} rows={2} maxLength={2000} disabled={busy} /></Field>
            </div>
            {problems.length > 0 && targetId !== null && <ul className="relation-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy || problems.length > 0}>Enregistrer</button></footer>
        </form>
    </Modal>;
}

function RelationCommentDialog({ document: d, relation, onClose, onSaved }: { document: RecordDocument; relation: DocumentRelation; onClose: () => void; onSaved: () => void }) {
    const { records } = useSession();
    const [comment, setComment] = useState(relation.comment ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true); setError(null);
        try { await records!.updateRelation(d.id, relation.id, comment.trim() || null, relation.version, crypto.randomUUID()); onSaved(); onClose(); } catch (e) { setError(e); } finally { setBusy(false); }
    };
    return <Modal title="Commentaire de la relation" subtitle={`${relation.label} ${relation.other.reference}`} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid"><Field label="Commentaire" wide><textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} maxLength={2000} disabled={busy} /></Field></div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={busy}>Enregistrer</button></footer>
        </form>
    </Modal>;
}

/** D'où vient un dossier et ce qu'il couvre : service producteur, dates extrêmes, étendue, archives papier. Seul ce qui est renseigné s'affiche. */
export function DossierProfilePanel({ dossier: d, canEdit, onChanged }: { dossier: Dossier; canEdit: boolean; onChanged: () => void }) {
    const { records, epoch } = useSession();
    const volumetry = useResource<Volumetry>(signal => records!.dossierVolumetry(d.id, signal), `dossier-volumetry:${d.id}:${epoch}`);
    const authorities = useAuthorities(d.producerId ? d.institutionId : null);
    const [editing, setEditing] = useState(false);
    const producerName = d.producerId
        ? authorities.data?.find(a => a.id === d.producerId)?.input.name ?? (authorities.loading ? '…' : 'Notice non lisible') : null;
    const dates = extremeDates({ contentStartDate: d.contentStartDate ?? null, contentEndDate: d.contentEndDate ?? null }, volumetry.data ?? null);
    const extent = extentText(d.extentQuantity, d.extentUnit);
    return <section className="panel dossier-profile" aria-label="Producteur, dates et étendue">
        <div className="section-heading"><h3>Producteur, dates et étendue</h3><div className="table-actions">
            {canEdit && <button type="button" className="btn small secondary" onClick={() => setEditing(true)}>Modifier</button>}</div></div>
        <div className="dossier-body">
            {producerName || dates.start || dates.end || extent
                ? <dl className="f3-description-list">
                    {producerName && <div><dt>Service producteur</dt><dd>{producerName}</dd></div>}
                    {(dates.start || dates.end) && <div><dt>Dates extrêmes</dt><dd>{formatDay(dates.start)} → {formatDay(dates.end)}
                        {dates.computed && <small className="cell-sub">Calculées d’après les dates des documents</small>}</dd></div>}
                    {extent && <div><dt>Étendue</dt><dd>{extent}</dd></div>}
                </dl>
                : <p className="relation-empty">Rien n’est encore renseigné.</p>}
            <DossierPaperArchives dossierId={d.id} />
        </div>
        {editing && <DossierInfoDialog dossier={d} onClose={() => setEditing(false)} onSaved={onChanged} />}
    </section>;
}

function DossierInfoDialog({ dossier: d, onClose, onSaved }: { dossier: Dossier; onClose: () => void; onSaved: () => void }) {
    const { records } = useSession();
    const authorities = useAuthorities(d.institutionId);
    const [form, setForm] = useState<DossierForm>(formOfDossier({ producerId: d.producerId ?? null, contentStartDate: d.contentStartDate ?? null, contentEndDate: d.contentEndDate ?? null, extentQuantity: d.extentQuantity ?? null, extentUnit: d.extentUnit ?? null }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intention = useRef<ReturnType<typeof commandKey> | null>(null);
    const problems = useMemo(() => dossierProblems(form), [form]);
    const text = (key: keyof DossierForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm(f => ({ ...f, [key]: e.target.value }));
    const canSave = !busy && problems.length === 0 && form.reason.trim().length > 0;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canSave) return;
        setBusy(true); setError(null);
        const body = dossierBody(form, d.versionLock ?? 0);
        intention.current = commandKey(intention.current, body);
        try { await records!.saveDossierInfo(d.id, body, intention.current.key); onSaved(); onClose(); } catch (e) { setError(e); } finally { setBusy(false); }
    };
    return <Modal wide title="Producteur, dates et étendue" subtitle={d.reference} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <Field label="Service producteur" wide hint="Une notice d’autorité de l’institution : le service qui a produit ces documents."><select value={form.producerId} onChange={text('producerId')} disabled={busy || authorities.loading}>
                    <option value="">Aucun</option>{(authorities.data ?? []).map(a => <option key={a.id} value={a.id}>{a.input.name}</option>)}</select></Field>
                <Field label="Date de début du contenu" hint="Vide : déduite des documents."><input type="date" value={form.contentStartDate} onChange={text('contentStartDate')} disabled={busy} /></Field>
                <Field label="Date de fin du contenu" hint="Vide : déduite des documents."><input type="date" value={form.contentEndDate} onChange={text('contentEndDate')} disabled={busy} /></Field>
                <Field label="Étendue : quantité" hint="Pour un dossier papier : mètres linéaires, boîtes…"><input inputMode="decimal" value={form.extentQuantity} onChange={text('extentQuantity')} maxLength={15} disabled={busy} placeholder="2,5" /></Field>
                <Field label="Étendue : unité"><select value={form.extentUnit} onChange={text('extentUnit')} disabled={busy}><option value="">Aucune</option>{EXTENT_UNITS.map(u => <option key={u.code} value={u.code}>{u.label}</option>)}</select></Field>
                <Field label="Motif de la modification *" wide><textarea value={form.reason} onChange={text('reason')} rows={2} maxLength={2000} disabled={busy} required /></Field>
            </div>
            {problems.length > 0 && <ul className="relation-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button><button type="submit" className="btn primary" disabled={!canSave}>Enregistrer</button></footer>
        </form>
    </Modal>;
}
