import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSession } from '../auth/session';
import { AcquisitionApi, type IssuedLogin, type UserImportPreview } from '../api/acquisition';
import { downloadBytes, readSpreadsheet } from '../core/spreadsheet';
import { MAX_USERS, prepareUserFile, userTemplate } from '../core/userImport';
import type { Department } from '../core/types';
import { Busy, ErrorNotice, Field, Modal, Notice, useResource } from './components';
import { Icon } from './icons';
import { EntityName } from './names';
import { InstitutionChoice } from './InstitutionChoice';

type Api = NonNullable<ReturnType<typeof useSession>['api']>;
const PAGE = 100;

async function activeDepartments(api: Api, institutionId: string, signal: AbortSignal): Promise<Department[]> {
    const found: Department[] = [];
    for (let page = 0; page < 100; page++) {
        const result = await api.list<Department>('departments', { institutionId, page, size: PAGE }, signal);
        found.push(...result.items.filter(d => d.status === 'ACTIF'));
        if (!result.hasMore) break;
    }
    return found;
}

/** Une fiche par personne, imprimée seule : elle n'existe à l'écran que pour l'impression. */
function LoginSlips({ logins }: { logins: IssuedLogin[] }) {
    return createPortal(<div className="print-sheet" aria-hidden="true">{logins.map(login => <section className="login-slip" key={login.email}>
        <h2>SNAE-PPD — vos identifiants de connexion</h2>
        <p><b>{login.name}</b></p>
        <p>Adresse de connexion : {window.location.origin}</p>
        <p>Identifiant : <b>{login.email}</b></p>
        <p>Mot de passe provisoire : <b className="login-slip-secret">{login.temporaryPassword}</b></p>
        <p>À la première connexion, choisissez votre propre mot de passe. Détruisez ensuite ce papier.</p>
    </section>)}</div>, document.body);
}

export function UserImport({ initialInstitutionId, onClose, onDone }: { initialInstitutionId: string | null; onClose: () => void; onDone: () => void }) {
    const { api, records } = useSession();
    const acquisition = useMemo(() => records ? new AcquisitionApi(records.transport) : null, [records]);
    const [institutionId, setInstitutionId] = useState(initialInstitutionId ?? '');
    const setup = useResource(async signal => {
        if (!api || !acquisition || !institutionId) return null;
        const [capabilities, roles, departments] = await Promise.all([acquisition.capabilities(signal), acquisition.userRoles(institutionId, signal), activeDepartments(api, institutionId, signal)]);
        return { capabilities, roles, departments };
    }, 'user-import:' + institutionId);
    const [fileName, setFileName] = useState('');
    const [preview, setPreview] = useState<UserImportPreview | null>(null);
    const [result, setResult] = useState<UserImportPreview | null>(null);
    const [busy, setBusy] = useState<'' | 'checking' | 'creating'>('');
    const [error, setError] = useState<unknown>(null);
    const [handedOver, setHandedOver] = useState(false);
    const key = useRef('');

    // seuls les mots de passe qui n’ont pas pu partir par courriel sont à remettre à la main
    const created = result?.logins ?? [];
    const logins = created.filter(login => login.temporaryPassword);
    const mailed = created.length - logins.length;
    // tant que les mots de passe provisoires ne sont pas remis, rien ne doit les faire disparaître par mégarde
    const unsafe = logins.length > 0 && !handedOver;
    useEffect(() => {
        if (!unsafe) return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [unsafe]);

    const ready = Boolean(setup.data) && setup.data!.capabilities.importsEnabled && !busy;
    const faulty = preview?.rows.filter(row => row.issues.length) ?? [];

    const load = async (file: File | undefined) => {
        if (!file || !ready || !acquisition) return;
        setError(null); setBusy('checking');
        try {
            const prepared = prepareUserFile(await readSpreadsheet(file));
            const clean = new File([prepared.csv], file.name.replace(/\.[^.]*$/, '') + '.csv', { type: 'text/csv' });
            key.current = crypto.randomUUID();
            setPreview(await acquisition.preview(clean, { kind: 'UTILISATEURS', institutionId, delimiter: ';' }, key.current));
            setFileName(file.name);
        } catch (e) { setError(e); }
        finally { setBusy(''); }
    };

    const create = async () => {
        if (!preview || !acquisition || busy) return;
        setError(null); setBusy('creating');
        try { setResult(await acquisition.commitUsers(preview)); onDone(); }
        catch (e) { setError(e); }
        finally { setBusy(''); }
    };

    const count = preview?.rows.length ?? 0;
    const footer = result
        ? <button type="button" className="btn primary" disabled={unsafe} onClick={onClose}>Terminer</button>
        : preview
            ? <><button type="button" className="btn secondary" disabled={Boolean(busy)} onClick={() => { setPreview(null); setError(null); }}>Choisir un autre fichier</button>
                <button type="button" className="btn primary" disabled={Boolean(busy) || !preview.valid} onClick={() => void create()}>{busy === 'creating' ? <span className="spinner" /> : <Icon name="check" size={17} />}Créer {count} compte{count > 1 ? 's' : ''}</button></>
            : <button type="button" className="btn secondary" onClick={onClose}>Annuler</button>;

    return <Modal title="Ajouter des utilisateurs depuis Excel" subtitle={fileName && preview ? fileName : 'Plusieurs comptes d’une même institution, en une seule opération.'} onClose={onClose} locked={Boolean(busy) || unsafe} wide>
        <div className="imp">
            {!preview && !result && <>
                <ol className="imp-steps">
                    <li><strong>Choisissez l’institution</strong> des personnes à ajouter.
                        <Field label="Institution"><InstitutionChoice value={institutionId} onChange={id => { setInstitutionId(id); setError(null); }} /></Field>
                        {institutionId && setup.loading && <Busy label="Lecture des rôles et des directions…" />}
                        {Boolean(setup.error) && <ErrorNotice error={setup.error} onRetry={setup.refresh} />}
                        {setup.data && !setup.data.capabilities.importsEnabled && <Notice tone="warning">Les imports sont désactivés sur ce serveur.</Notice>}
                    </li>
                    <li><strong>Téléchargez le modèle</strong> et remplissez une personne par ligne. Il contient la liste des rôles que vous pouvez donner et les codes des directions.
                        <button type="button" className="btn secondary small" disabled={!setup.data} onClick={() => downloadBytes(userTemplate(setup.data!.roles, setup.data!.departments, setup.data!.capabilities.userLoginsCreated === false), 'modele-utilisateurs.xlsx')}><Icon name="download" size={16} />Télécharger le modèle</button>
                    </li>
                    <li><strong>Déposez le fichier rempli</strong> (.xlsx ou .csv, {MAX_USERS} personnes au plus). Rien n’est créé avant votre confirmation.</li>
                </ol>
                {setup.data && setup.data.roles.length === 0 && <Notice tone="warning">Aucun rôle ne peut être donné par import dans cette institution avec vos droits.</Notice>}
                <p className="imp-note">Les comptes d’administration et les comptes nationaux se créent un par un.</p>
                <label className={'imp-drop' + (ready ? '' : ' disabled')} aria-disabled={!ready} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void load(e.dataTransfer.files[0]); }}>
                    <Icon name="upload" size={30} /><span><strong>Choisir le fichier rempli</strong> ou le déposer ici</span><small>{institutionId ? 'Colonnes : Prénom, Nom, Courriel, Direction, Rôle' : 'Choisissez d’abord une institution'}</small>
                    <input type="file" aria-label="Fichier des utilisateurs" accept=".xlsx,.csv" disabled={!ready} onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {busy === 'checking' && <Busy label="Vérification de chaque ligne…" />}
            </>}
            {preview && !result && <>
                <p className="imp-note">Institution : <strong><EntityName kind="institutions" id={institutionId} fallback="sélectionnée" /></strong></p>
                <div className="imp-summary" role="status" aria-live="polite">
                    <span className="imp-count ok"><b>{count - faulty.length}</b> ligne(s) correcte(s)</span>
                    {faulty.length > 0 && <span className="imp-count bad"><b>{faulty.length}</b> à corriger</span>}
                </div>
                {faulty.length > 0 && <Notice tone="warning">Aucun compte ne sera créé tant qu’il reste une erreur. Corrigez le fichier, puis déposez-le de nouveau.</Notice>}
                <div className="table-scroll imp-table"><table>
                    <thead><tr><th scope="col">Ligne</th><th scope="col">Personne</th><th scope="col">Courriel</th><th scope="col">Direction</th><th scope="col">Rôle</th><th scope="col">Contrôle</th></tr></thead>
                    <tbody>{preview.rows.map(row => <tr key={row.number} className={row.issues.length ? 'imp-bad' : ''}>
                        <td>{row.number}</td><td>{row.values.prenom} {row.values.nom}</td><td>{row.values.courriel}</td><td>{row.values.departement || '—'}</td><td>{row.values.role}</td>
                        <td>{row.issues.length ? <span className="imp-tag bad"><Icon name="alert" size={13} />{row.issues.map(issue => issue.message).join(' ')}</span> : <span className="imp-tag ok"><Icon name="check" size={13} />Correct</span>}</td>
                    </tr>)}</tbody>
                </table></div>
                {busy === 'creating' && <Busy label="Création des comptes…" />}
            </>}
            {result && <>
                <Notice tone="info">{result.created.length} compte(s) créé(s).</Notice>
                {mailed > 0 && <Notice tone="info">{mailed} personne(s) reçoivent par courriel leur identifiant et un mot de passe provisoire, à changer à la première connexion. L’envoi prend quelques minutes. Si un message n’arrive pas, ouvrez la fiche du compte puis « Renvoyer les accès ».</Notice>}
                {logins.length > 0 ? <>
                    <Notice tone="warning">Chaque personne a son propre mot de passe provisoire. Il est affiché <b>cette seule fois</b> : imprimez les fiches maintenant et remettez chacune à son destinataire.</Notice>
                    <button type="button" className="btn primary" onClick={() => window.print()}><Icon name="download" size={16} />Imprimer les fiches</button>
                    <div className="table-scroll imp-table"><table>
                        <thead><tr><th scope="col">Personne</th><th scope="col">Identifiant</th><th scope="col">Mot de passe provisoire</th></tr></thead>
                        <tbody>{logins.map(login => <tr key={login.email}><td>{login.name}</td><td>{login.email}</td><td><code>{login.temporaryPassword}</code></td></tr>)}</tbody>
                    </table></div>
                    <label className="imp-check"><input type="checkbox" checked={handedOver} onChange={e => setHandedOver(e.target.checked)} />J’ai imprimé ou remis ces identifiants</label>
                    <LoginSlips logins={logins} />
                </> : mailed === 0 && <p className="imp-note">Les personnes se connectent avec leur identifiant habituel.</p>}
            </>}
            {Boolean(error) && <ErrorNotice error={error} />}
        </div>
        <footer className="modal-footer">{footer}</footer>
    </Modal>;
}
