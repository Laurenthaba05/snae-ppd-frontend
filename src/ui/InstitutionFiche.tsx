import React, { useMemo, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { ArchivesApi, commandKey } from '../api/archives';
import { can } from '../core/policy';
import {
    FICHE_DETAIL_LABELS, FICHE_GROUPS, FICHE_STATUS_LABELS, emptyFicheForm, ficheBody, ficheFormOf, ficheGroupRows, ficheMaxLength, ficheProblems,
    ficheProgress, ficheStarted, ficheValidationChecks, type FicheForm, type InstitutionFicheView
} from '../core/institutionFiche';
import { Busy, ErrorNotice, Field, Modal, Notice, formatDate, useResource } from './components';
import { Fold } from './Fold';
import { Icon } from './icons';
import { ReferencePicker } from './ReferencePicker';
import './InstitutionFiche.css';

/** La fiche d'une institution, lue une fois pour l'en-tête de la page (tutelle) et pour la fiche elle-même. */
export function useInstitutionFiche(institutionId: string) {
    const { records, epoch } = useSession();
    const api = useMemo(() => new ArchivesApi(records!.transport), [records]);
    const resource = useResource<InstitutionFicheView>(s => api.fiche(institutionId, s), 'institution-fiche:' + institutionId + ':' + epoch);
    return { api, ...resource };
}
export type InstitutionFicheState = ReturnType<typeof useInstitutionFiche>;

/** Ce qu'il manque pour valider la fiche : trois informations, cochées au fur et à mesure. */
function ValidationBox({ view }: { view: InstitutionFicheView }) {
    if (view.input.statut === 'VALIDEE') return null;
    const checks = ficheValidationChecks(ficheFormOf(view));
    const missing = checks.filter(check => !check.done).length;
    const title = missing === 0 ? 'Les informations exigées pour valider la fiche sont là. Choisissez l’état « Validée » dans la fiche.'
        : missing === 1 ? 'Pour valider la fiche, il manque une information' : `Pour valider la fiche, il manque ${missing} informations`;
    return <div className={'fiche-todo' + (missing === 0 ? ' ready' : '')}>
        <p>{title}</p>
        <ul>{checks.map(check => <li key={check.label}>
            {check.done ? <Icon name="checkCircle" size={16} /> : <i aria-hidden="true" />}{check.label}
        </li>)}</ul>
    </div>;
}

/**
 * Fiche du service d'archives d'une institution (ISDIAH), en cinq rubriques : identification, contact, description, accès et services, contrôle de la fiche.
 * Elle complète la fiche d'identité (code, nom, sigle, type, statut) sans la remplacer. Une rubrique renseignée s'ouvre ; une rubrique vide reste repliée.
 */
export function InstitutionFichePanel({ institutionId, fiche }: { institutionId: string; fiche: InstitutionFicheState }) {
    const { me } = useSession();
    const [editing, setEditing] = useState(false);
    const [notice, setNotice] = useState('');
    const canEdit = can(me, 'ARCHIVAL_DESCRIPTION_MANAGE', { institutionId }) || can(me, 'IAM_INSTITUTION_MANAGE', { institutionId });
    if (fiche.loading && !fiche.data) return <section className="panel"><Busy label="Lecture de la fiche du service d’archives…" /></section>;
    if (fiche.error && !fiche.data) {
        return <section className="panel">
            <div className="section-heading"><h2>Fiche du service d’archives</h2></div>
            <ErrorNotice error={fiche.error} onRetry={fiche.refresh} />
        </section>;
    }
    const view = fiche.data!;
    const progress = ficheProgress(view);
    const started = ficheStarted(view);
    return <section className="panel institution-fiche" aria-label="Fiche du service d’archives">
        <div className="section-heading">
            <div>
                <h2>Fiche du service d’archives</h2>
                <p className="fiche-progress">{!started ? 'Fiche pas encore commencée.'
                    : `${progress.done} zone${progress.done > 1 ? 's' : ''} renseignée${progress.done > 1 ? 's' : ''} sur ${progress.total}.`}
                    {view.createdAt && <> Première saisie le {formatDate(view.createdAt)}.</>}
                    {view.updatedAt && <> Dernière mise à jour le {formatDate(view.updatedAt)}.</>}</p>
            </div>
            {canEdit && <button type="button" className="btn small primary" onClick={() => { setNotice(''); setEditing(true); }}>
                {view.updatedAt ? 'Modifier la fiche' : 'Renseigner la fiche'}
            </button>}
        </div>
        {started && <div className="fiche-bar" role="progressbar" aria-label="Avancement de la fiche" aria-valuemin={0}
            aria-valuemax={progress.total} aria-valuenow={progress.done}><span style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>}
        {notice && <Notice>{notice}</Notice>}
        <ValidationBox view={view} />
        {ficheGroupRows(view).map(group => {
            const total = group.filled.length + group.empty.length;
            return <Fold key={group.title} title={group.title} open={group.filled.length > 0 ? true : undefined}
                hint={group.filled.length ? `${group.filled.length} sur ${total}` : `rien de renseigné · ${total} zones`}>
                {group.filled.length > 0 && <dl className="fiche-list">
                    {group.filled.map(row => <div key={row.label}><dt>{row.label}</dt><dd className="fiche-text">{row.text}</dd></div>)}
                </dl>}
                {group.empty.length > 0 && <p className="fiche-empty">
                    {group.filled.length ? 'Non renseignées' : 'Zones à renseigner'} : {group.empty.join(', ')}.
                </p>}
            </Fold>;
        })}
        {editing && <FicheDialog api={fiche.api} institutionId={institutionId} view={view} onClose={() => setEditing(false)}
            onSaved={() => { setNotice('Fiche enregistrée.'); fiche.refresh(); }} />}
    </section>;
}

function FicheDialog({ api, institutionId, view, onClose, onSaved }: { api: ArchivesApi; institutionId: string; view: InstitutionFicheView; onClose: () => void; onSaved: () => void }) {
    const [form, setForm] = useState<FicheForm>(() => ({ ...emptyFicheForm(), ...ficheFormOf(view) }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const intention = useRef<ReturnType<typeof commandKey> | null>(null);
    const problems = ficheProblems(form);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || problems.length) return;
        setBusy(true); setError(null);
        const body = ficheBody(institutionId, form, view.version);
        intention.current = commandKey(intention.current, body);
        try { await api.saveFiche(institutionId, body, intention.current.key); onSaved(); onClose(); }
        catch (e) { setError(e); } finally { setBusy(false); }
    };
    const set = (key: keyof FicheForm, value: string) => setForm(f => ({ ...f, [key]: value }));
    return <Modal wide title="Fiche du service d’archives" subtitle={view.nom} onClose={onClose} locked={busy}><form onSubmit={submit} noValidate>
        <div className="form-grid">
            <Field label="Tutelle" wide hint="Autorité dont le service dépend ; la chaîne de tutelle ne peut pas former de boucle.">
                <ReferencePicker kind="institutions" value={form.tutelleInstitutionId} onChange={id => set('tutelleInstitutionId', id)} label="Choisir l’institution de tutelle" nullable excludeId={institutionId} disabled={busy} />
            </Field>
            {FICHE_GROUPS.map(group => <React.Fragment key={group.title}><h4 className="form-section span2">{group.title}</h4>
                {group.fields.map(f => <Field key={f.key} label={f.label} hint={f.hint} wide={f.kind === 'area'}>
                    {f.kind === 'area' ? <textarea rows={3} maxLength={10000} value={form[f.key]} disabled={busy} onChange={e => set(f.key, e.target.value)} />
                        : f.kind === 'status' || f.kind === 'detail' ? <select value={form[f.key]} disabled={busy} onChange={e => set(f.key, e.target.value)}><option value="">Non précisé</option>{Object.entries(f.kind === 'status' ? FICHE_STATUS_LABELS : FICHE_DETAIL_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
                        : <input type={f.kind === 'tel' ? 'tel' : f.kind === 'email' ? 'email' : f.kind === 'url' ? 'url' : 'text'} value={form[f.key]} disabled={busy} maxLength={ficheMaxLength(f)} autoCapitalize={f.kind === 'code' ? 'characters' : undefined} autoComplete="off" onChange={e => set(f.key, e.target.value)} />}
                </Field>)}</React.Fragment>)}
        </div>
        {problems.length > 0 && <ul className="relation-problems" role="alert">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
        {error ? <ErrorNotice error={error} /> : null}
        <footer className="modal-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Annuler</button><button className="btn primary" disabled={busy || problems.length > 0}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></footer>
    </form></Modal>;
}
