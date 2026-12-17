import React, { useState } from 'react';
import { useSession } from '../auth/session';
import {
    folderFor, readReportText, sourceErrorText, sourceProblems, type DepotPassReport, type DepotSource, type DepotSourceCheck,
} from '../core/depotAuto';
import { Badge, Busy, Empty, ErrorNotice, Field, Modal, Notice, formatDate, useResource } from './components';

type SourcesQuery = ReturnType<typeof useResource<DepotSource[]>>;

/**
 * Les sources de dépôt : chaque scanner ou photocopieur dépose dans son dossier partagé, que le serveur surveille. On y déclare
 * le dossier, le type de document proposé et le plafond de fichiers par heure ; on met en pause, on reprend, et on essaie
 * une lecture immédiate.
 */
export function DepotSources({ institutionId, q }: { institutionId: string; q: SourcesQuery }) {
    const { records, epoch } = useSession();
    const [editing, setEditing] = useState<DepotSource | 'new' | null>(null);
    const [pausing, setPausing] = useState<DepotSource | null>(null);
    const [trying, setTrying] = useState<DepotSource | null>(null);
    const types = useResource(signal => records!.documentTypes(signal), `depot-types:${epoch}`);
    const typeName = new Map((types.data ?? []).map(type => [type.id, type.label]));
    const sources = q.data ?? [];
    return <section className="panel" aria-label="Sources de dépôt">
        <div className="section-heading"><h2>Dossiers surveillés</h2>
            <button type="button" className="btn primary" onClick={() => setEditing('new')}>Déclarer une source</button></div>
        {q.loading && !q.data ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} />
            : sources.length === 0
                ? <Empty title="Aucune source déclarée"
                    description="Déclarez le dossier partagé d’un scanner : le serveur y lira les fichiers et vous les proposera." />
                : <div className="table-scroll"><table>
                    <thead><tr><th>Source</th><th>Type proposé</th><th>État</th><th>Dernière lecture</th>
                        <th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>{sources.map(source => <tr key={source.id}>
                        <td><strong>{source.nom}</strong>
                            <small className="cell-sub">{source.code} · dossier « {source.dossierNom} »</small></td>
                        <td>{source.typeDocumentId ? typeName.get(source.typeDocumentId) ?? '—' : 'Choisi à l’archivage'}</td>
                        <td><Badge value={source.etat === 'ACTIVE' ? 'ACTIF' : 'EN_PAUSE'}
                            label={source.etat === 'ACTIVE' ? 'Active' : 'En pause'} />
                            {source.pauseMotif && <small className="cell-sub">{source.pauseMotif}</small>}
                            {source.derniereErreur && <small className="cell-sub">{sourceErrorText(source.derniereErreur)}</small>}
                            <small className="cell-sub">{source.aTrier} à trier · au plus {source.maxFichiersHeure} par heure</small></td>
                        <td>{source.derniereLectureLe ? formatDate(source.derniereLectureLe) : 'Jamais'}</td>
                        <td><div className="table-actions">
                            <button type="button" className="btn small secondary" onClick={() => setTrying(source)}
                                aria-label={'Essayer la source ' + source.nom}>Essayer</button>
                            <button type="button" className="btn small secondary" onClick={() => setEditing(source)}
                                aria-label={'Modifier la source ' + source.nom}>Modifier</button>
                            {source.etat === 'ACTIVE'
                                ? <button type="button" className="btn small secondary" onClick={() => setPausing(source)}
                                    aria-label={'Mettre en pause la source ' + source.nom}>Mettre en pause</button>
                                : <Resume source={source} onDone={q.refresh} />}
                        </div></td>
                    </tr>)}</tbody></table></div>}
        <p className="panel-footnote">
            Le serveur lit chaque dossier à intervalles réguliers, sans jamais supprimer un fichier :
            ceux qu’il a pris vont dans « traites », ceux qu’il a refusés dans « refuses » avec une note qui dit pourquoi.
        </p>
        {editing && <SourceDialog institutionId={institutionId} source={editing === 'new' ? null : editing}
            types={types.data ?? []} onClose={() => setEditing(null)} onSaved={q.refresh} />}
        {pausing && <PauseDialog source={pausing} onClose={() => setPausing(null)} onDone={q.refresh} />}
        {trying && <TryDialog source={trying} onClose={() => { setTrying(null); q.refresh(); }} />}
    </section>;
}

function Resume({ source, onDone }: { source: DepotSource; onDone: () => void }) {
    const { depotAuto } = useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const run = async () => {
        setBusy(true); setError(null);
        try { await depotAuto!.resume(source.id, source.version, crypto.randomUUID()); onDone(); } catch (failure) { setError(failure); }
        finally { setBusy(false); }
    };
    return <>
        <button type="button" className="btn small primary" disabled={busy} onClick={() => void run()}
            aria-label={'Reprendre la source ' + source.nom}>{busy ? 'Reprise…' : 'Reprendre'}</button>
        {!!error && <ErrorNotice error={error} />}
    </>;
}

function PauseDialog({ source, onClose, onDone }: { source: DepotSource; onClose: () => void; onDone: () => void }) {
    const { depotAuto } = useSession();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const valid = reason.trim().length >= 3;
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || !valid) return;
        setBusy(true); setError(null);
        try {
            await depotAuto!.pause(source.id, source.version, reason.trim(), crypto.randomUUID());
            onDone(); onClose();
        } catch (failure) { setError(failure); } finally { setBusy(false); }
    };
    return <Modal title="Mettre la source en pause" subtitle={source.nom} onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <Notice>
                Plus rien n’est lu dans ce dossier tant que la source est en pause. Les fichiers qui s’y trouvent restent en place.
            </Notice>
            <Field label="Pourquoi ? *" hint="Par exemple : scanner en maintenance, dossier à vérifier.">
                <input value={reason} onChange={event => setReason(event.target.value)} maxLength={300} disabled={busy} required />
            </Field>
            {!!error && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !valid}>Mettre en pause</button>
            </footer>
        </form>
    </Modal>;
}

/** « Essayer » : où déposer les fichiers, ce qui attend dans le dossier, et une lecture immédiate pour voir ce qui arrive. */
function TryDialog({ source, onClose }: { source: DepotSource; onClose: () => void }) {
    const { depotAuto, epoch } = useSession();
    const [report, setReport] = useState<DepotPassReport | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [round, setRound] = useState(0);
    const check = useResource<DepotSourceCheck>(
        signal => depotAuto!.check(source.id, signal), `depot-check:${source.id}:${round}:${epoch}`);
    const read = async () => {
        setBusy(true); setError(null); setReport(null);
        try {
            setReport(await depotAuto!.readNow(source.id, crypto.randomUUID()));
            setRound(value => value + 1);
        } catch (failure) { setError(failure); } finally { setBusy(false); }
    };
    const state = check.data;
    return <Modal title={'Essayer la source ' + source.nom} subtitle="Voir ce que le serveur trouve dans le dossier"
        onClose={onClose} locked={busy}>
        {check.loading && !state ? <Busy /> : check.error ? <ErrorNotice error={check.error} onRetry={check.refresh} /> : state && <>
            <p>Le scanner doit déposer ses fichiers dans ce dossier du serveur :</p>
            <p><code className="hash">{state.cheminDossier}</code></p>
            {!state.dossierPret && <Notice tone="warning">
                Ce dossier n’existe pas encore sur le serveur : il sera créé à la prochaine lecture.
            </Notice>}
            <dl className="detail-list">
                <dt>En attente dans le dossier</dt><dd>{state.fichiersEnAttente}</dd>
                <dt>Déjà pris en charge</dt><dd>{state.fichiersTraites}</dd>
                <dt>Refusés</dt><dd>{state.fichiersRefuses}</dd>
            </dl>
        </>}
        {report && <Notice>{readReportText(report)}</Notice>}
        {!!error && <ErrorNotice error={error} />}
        <footer className="modal-footer">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Fermer</button>
            <button type="button" className="btn primary" disabled={busy || source.etat !== 'ACTIVE'} onClick={() => void read()}>
                {busy ? 'Lecture…' : 'Lire maintenant'}</button>
        </footer>
        {source.etat !== 'ACTIVE' && <p className="panel-footnote">La source est en pause : reprenez-la pour lancer une lecture.</p>}
    </Modal>;
}

function SourceDialog({ institutionId, source, types, onClose, onSaved }: {
    institutionId: string; source: DepotSource | null; types: { id: string; label: string }[]; onClose: () => void; onSaved: () => void;
}) {
    const { depotAuto, classification } = useSession();
    const [code, setCode] = useState(source?.code ?? '');
    const [nom, setNom] = useState(source?.nom ?? '');
    const [folder, setFolder] = useState(source?.dossierNom ?? '');
    const [folderTouched, setFolderTouched] = useState(false);
    const [typeId, setTypeId] = useState(source?.typeDocumentId ?? '');
    const [nodeId, setNodeId] = useState(source?.noeudClassementId ?? '');
    const [max, setMax] = useState(String(source?.maxFichiersHeure ?? 120));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const nodes = useResource(
        signal => classification ? classification.nodes(institutionId, signal) : Promise.resolve([]), `depot-nodes:${institutionId}`);
    const problems = sourceProblems({ code, nom, maxFichiersHeure: max }, !source);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || problems.length) return;
        setBusy(true); setError(null);
        try {
            const body = {
                nom: nom.trim(), institutionId, departementId: source?.departementId ?? null, typeDocumentId: typeId || null,
                noeudClassementId: nodeId || null, maxFichiersHeure: max.trim() ? Number(max) : null,
            };
            if (source) await depotAuto!.updateSource(source.id, { ...body, version: source.version }, crypto.randomUUID());
            else {
                const created = { ...body, code: code.trim().toUpperCase(), dossierNom: folder.trim() || null };
                await depotAuto!.createSource(created, crypto.randomUUID());
            }
            onSaved(); onClose();
        } catch (failure) { setError(failure); } finally { setBusy(false); }
    };
    const typeCode = (value: string) => {
        const upper = value.toUpperCase();
        setCode(upper);
        if (!folderTouched) setFolder(folderFor(upper));
    };
    return <Modal wide locked={busy} onClose={onClose}
        title={source ? 'Modifier la source ' + source.nom : 'Déclarer une source de dépôt'}
        subtitle="Un dossier partagé que le serveur surveille">
        <form onSubmit={submit}>
            <div className="form-grid">
                {!source && <Field label="Code *" hint="Court, en majuscules, chiffres et tirets. Il ne change plus ensuite.">
                    <input value={code} onChange={event => typeCode(event.target.value)} maxLength={30} disabled={busy} required /></Field>}
                <Field label="Nom *" hint="Le scanner ou le service qui dépose : « Scanner du courrier, étage 2 ».">
                    <input value={nom} onChange={event => setNom(event.target.value)} maxLength={200} disabled={busy} required /></Field>
                {!source && <Field label="Dossier" hint="Un sous-dossier de la racine du dépôt : minuscules, chiffres et tirets.">
                    <input value={folder} onChange={event => { setFolder(event.target.value.toLowerCase()); setFolderTouched(true); }}
                        maxLength={40} disabled={busy} /></Field>}
                <Field label="Type de document proposé"
                    hint="Facultatif : proposé à la personne qui archive, qui peut en choisir un autre.">
                    <select value={typeId} onChange={event => setTypeId(event.target.value)} disabled={busy}>
                        <option value="">Choisi à l’archivage</option>
                        {types.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
                    </select></Field>
                <Field label="Plan de classement proposé" hint="Facultatif : la rubrique où ranger les documents de cette source.">
                    <select value={nodeId} onChange={event => setNodeId(event.target.value)} disabled={busy}>
                        <option value="">Choisie à l’archivage</option>
                        {(nodes.data ?? []).map(node => <option key={node.id} value={node.id}>
                            {node.code ? node.code + ' · ' : ''}{node.libelle}</option>)}
                    </select></Field>
                <Field label="Fichiers par heure, au plus"
                    hint="Au-delà, la source se met en pause et vous prévient : un envoi massif est vérifié avant d’être lu.">
                    <input type="number" min={1} max={10000} value={max} onChange={event => setMax(event.target.value)}
                        disabled={busy} /></Field>
            </div>
            {problems.length > 0 && (code || nom) ? <Notice tone="warning">{problems[0]}</Notice> : null}
            {!!error && <ErrorNotice error={error} />}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || problems.length > 0}>
                    {busy ? 'Enregistrement…' : source ? 'Enregistrer' : 'Déclarer la source'}</button>
            </footer>
        </form>
    </Modal>;
}
