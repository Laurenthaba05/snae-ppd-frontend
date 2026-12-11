import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { Busy, ErrorNotice, Modal, useResource } from './components';
import { Fold } from './Fold';
import { ArchiveWhere } from './ArchiveWhere';
import { ArchiveMovements, ArchiveRestorations } from './ArchiveActivity';
import { PlacementHistory } from './HeritagePlacement';
import { ArchiveExits } from './PhysicalExit';
import { ArchiveDossierField } from './PhysicalDossierLink';
import { DescribeArchiveDialog } from './PhysicalArchiveDescribe';
import { AddDocumentDialog } from './AddDocumentDialog';
import { ArchiveRecordPicker } from './ArchiveRecordPicker';
import { LabelsButton } from './PhysicalLabels';
import { DocumentName } from './names';
import { OriginDialog, OriginText } from './Origin';
import { can } from '../core/policy';
import { EXIT_REQUEST, isOpen } from '../core/physicalExit';
import { dayText, placeText } from '../core/placement';
import { decimal } from '../core/physicalConditions';
import { display } from '../core/format';
import { uuid } from '../core/validation';
import type { ArchivePlacement, PhysicalArchive, RestorationIntervention } from '../core/types';
import './ArchiveFiche.css';

type FoldName = 'description' | 'copy' | 'exits' | 'restoration' | 'history';

/** « du 1 janvier 1950 au 31 décembre 1952 », ou la seule borne connue. */
function extremeDates(start: string | null, end: string | null): string {
    if (start && end) return `du ${dayText(start)} au ${dayText(end)}`;
    if (start) return 'à partir du ' + dayText(start);
    if (end) return 'jusqu’au ' + dayText(end);
    return '—';
}

/**
 * La fiche d'une archive physique : d'abord où elle est et ce qu'il reste à faire,
 * puis des rubriques repliées qui disent leur état en quelques mots.
 * Une rubrique où quelque chose attend (une sortie, une restauration) s'ouvre d'elle-même.
 */
export function ArchiveFiche({ archive, onClose, onChanged }: { archive: PhysicalArchive; onClose: () => void; onChanged: () => void }) {
    const { me, physicalArchives, epoch } = useSession();
    // les droits sont ceux du propriétaire de l'archive (son institution et son unité) ; sans propriétaire, seul le niveau national
    const target = { institutionId: archive.institutionId ?? null, departmentId: archive.departmentId ?? null };
    const canManage = can(me, 'PHYSICALARCHIVES_MANAGE', target);
    const canScan = canManage && can(me, 'DOCUMENT_CREATE', target) && can(me, 'FILE_INGEST', target);
    const canReadRestoration = can(me, 'RESTORATION_READ', target);

    const [placementRevision, setPlacementRevision] = useState(0);
    const placement = useResource<ArchivePlacement>(
        s => physicalArchives!.placement(archive.id, s), JSON.stringify(['archive-placement', archive.id, placementRevision, epoch]));
    const movements = useResource(
        s => physicalArchives!.movementsByArchive(archive.id, s), JSON.stringify(['archive-movements', archive.id, epoch]));
    const exits = useResource(
        s => physicalArchives!.exitRequestsByArchive(archive.id, s), JSON.stringify(['archive-exit-requests', archive.id, epoch]));
    const restorations = useResource<RestorationIntervention[]>(
        s => canReadRestoration ? physicalArchives!.restorationsByArchive(archive.id, s) : Promise.resolve([]),
        JSON.stringify(['archive-restorations', archive.id, epoch]));

    const requests = exits.data ?? [];
    const openRequest = requests.find(r => isOpen(r.statut));
    const outMovement = (movements.data ?? []).some(m => m.statut === 'EN_COURS');
    const ongoing = (restorations.data ?? []).filter(r => r.statut !== 'TERMINEE').length;
    // une sortie née d'une demande se rend par la demande : c'est elle qui dit si l'archive revient dans l'état où elle est partie
    const viaRequest = new Set(requests.filter(r => r.statut === 'REMISE').map(r => r.mouvementId));

    const [opened, setOpened] = useState<Record<FoldName, boolean>>(
        { description: true, copy: false, exits: false, restoration: false, history: false });
    const show = (name: FoldName, open: boolean) => setOpened(current => current[name] === open ? current : { ...current, [name]: open });
    const exitWaiting = Boolean(openRequest) || outMovement;
    useEffect(() => { if (exitWaiting) show('exits', true); }, [exitWaiting]);
    useEffect(() => { if (ongoing > 0) show('restoration', true); }, [ongoing]);

    const [asking, setAsking] = useState(false);
    const [attaching, setAttaching] = useState(false);
    // « Numériser cet original » : la copie numérique de ce papier, rangée dans une nouvelle fiche
    const [scanning, setScanning] = useState(false);
    const [describing, setDescribing] = useState(false);
    const [editingOrigin, setEditingOrigin] = useState(false);

    const moved = () => { setPlacementRevision(r => r + 1); onChanged(); };
    const exitChanged = () => { exits.refresh(); movements.refresh(); moved(); };
    const exitHint = openRequest ? 'Demande ' + openRequest.numero + ' en cours'
        : outMovement ? 'Sortie en cours' : movements.data && exits.data ? 'Aucune sortie en cours' : undefined;
    const restorationHint = !restorations.data ? undefined
        : ongoing ? ongoing + ' en cours' : restorations.data.length ? 'Terminée' : 'Aucune intervention';
    const copyHint = archive.documentId ? <DocumentName id={archive.documentId} />
        : archive.dossierId ? 'Dossier relié' : 'Aucune';

    return <Modal title={archive.intitule || 'Archive ' + archive.cote} onClose={onClose} wide
        subtitle={[archive.intitule ? archive.cote : null, archive.support ? display(archive.support) : null].filter(Boolean).join(' · ')
            || undefined}>
        <div className="fiche">
            {placement.loading && !placement.data ? <Busy />
                : placement.error ? <ErrorNotice error={placement.error} onRetry={placement.refresh} />
                : placement.data && <ArchiveWhere placement={placement.data} canVerify={can(me, 'PHYSICALARCHIVES_VERIFY', target)}
                    canRelocate={canManage} onChanged={moved} />}

            <Fold title="Description" open={opened.description} onToggle={open => show('description', open)}>
                <dl className="fiche-facts">
                    <div><dt>État physique</dt><dd>{display(archive.etatPhysique)}</dd></div>
                    <div><dt>Quantité</dt>
                        <dd>{archive.quantite ? decimal(archive.quantite) + ' ' + (archive.uniteQuantite ?? '') : '—'}</dd></div>
                    <div><dt>Dates extrêmes</dt><dd>{extremeDates(archive.dateExtremeDebut, archive.dateExtremeFin)}</dd></div>
                    <div className="wide"><dt>Origine</dt>
                        <dd><OriginText institutionId={archive.institutionId} departmentId={archive.departmentId} />
                            {canManage && !archive.documentId && !archive.dossierId && <button type="button" className="btn small secondary"
                                onClick={() => setEditingOrigin(true)}>Modifier</button>}</dd></div>
                    <div className="wide"><dt>Description</dt><dd>{archive.description ?? '—'}</dd></div>
                </dl>
                {canManage && <div className="table-actions fiche-actions">
                    <button type="button" className="btn small secondary" onClick={() => setDescribing(true)}>Décrire</button>
                </div>}
            </Fold>

            <Fold title="Copie numérique" hint={copyHint} open={opened.copy} onToggle={open => show('copy', open)}>
                <dl className="fiche-facts">
                    <div className="wide"><dt>Document lié</dt>
                        <dd>{archive.documentId ? <DocumentName id={archive.documentId} /> : <>
                            <span>—</span>
                            {canManage && <button type="button" className="btn small secondary" onClick={() => setAttaching(true)}>
                                Rattacher un document
                            </button>}
                            {canScan && placement.data && <button type="button" className="btn small primary"
                                onClick={() => setScanning(true)}>Numériser cet original</button>}
                        </>}</dd></div>
                    <div className="wide"><dt>Dossier numérique</dt>
                        <dd><ArchiveDossierField archive={archive} canManage={canManage} onChanged={onChanged} /></dd></div>
                </dl>
            </Fold>

            <div className="fiche-row">
                <Fold title="Sorties et mouvements" hint={exitHint} open={opened.exits} onToggle={open => show('exits', open)}>
                    <ArchiveExits archive={archive} requests={requests} loading={exits.loading} error={exits.error} onRetry={exits.refresh}
                        canRequest={can(me, EXIT_REQUEST, target)} onChanged={exitChanged}
                        request={{ open: asking, close: () => setAsking(false) }} />
                    <ArchiveMovements movements={movements} canManage={canManage} viaRequest={viaRequest} onReturned={moved} />
                </Fold>
                {can(me, EXIT_REQUEST, target) && exits.data && !openRequest && <button type="button" className="btn small secondary"
                    onClick={() => { show('exits', true); setAsking(true); }}>Demander la sortie</button>}
            </div>

            {canReadRestoration && <Fold title="Restauration" hint={restorationHint} open={opened.restoration}
                onToggle={open => show('restoration', open)}>
                <ArchiveRestorations archiveId={archive.id} restorations={restorations}
                    canManage={can(me, 'RESTORATION_MANAGE', target)} />
            </Fold>}

            <Fold title="Historique des constats et mouvements" open={opened.history} onToggle={open => show('history', open)}>
                {opened.history && <PlacementHistory archiveId={archive.id}
                    stamp={String(placementRevision) + ':' + (placement.data?.derniereVerification?.id ?? '')} />}
            </Fold>
        </div>
        <footer className="modal-footer">
            <LabelsButton label="Imprimer l’étiquette" title={'Étiquette ' + archive.cote} disabled={!placement.data}
                build={() => [{ kind: 'ARCHIVE', id: archive.id, cote: archive.cote, title: archive.intitule || null,
                    place: placeText(placement.data!.habituel) }]} />
            <button type="button" className="btn secondary" onClick={onClose}>Fermer</button>
        </footer>
        {attaching && <AttachDocumentDialog archive={archive} onClose={() => setAttaching(false)} onAttached={onChanged} />}
        {scanning && placement.data && <AddDocumentDialog onClose={() => setScanning(false)} onChanged={onChanged} paper={{ original: {
            id: archive.id, cote: archive.cote, intitule: archive.intitule ?? null, description: archive.description,
            institutionId: archive.institutionId ?? null, departmentId: archive.departmentId ?? null,
            place: placeText(placement.data.habituel),
        } }} />}
        {describing && <DescribeArchiveDialog archive={archive} onClose={() => setDescribing(false)} onSaved={onChanged} />}
        {editingOrigin && <OriginDialog title="Origine de l’archive" subject={archive.cote}
            institutionId={archive.institutionId ?? null} departmentId={archive.departmentId ?? null}
            onClose={() => setEditingOrigin(false)}
            onSave={async (institutionId, departmentId) => {
                await physicalArchives!.command(
                    `/archives/${archive.id}/origin`, { institutionId, departmentId }, crypto.randomUUID(), 'POST');
                onChanged();
            }} />}
    </Modal>;
}

/** Seuls les documents de l'origine de l'archive peuvent lui être rattachés. */
function AttachDocumentDialog({ archive, onClose, onAttached }: { archive: PhysicalArchive; onClose: () => void; onAttached: () => void }) {
    const { physicalArchives } = useSession();
    const [documentId, setDocumentId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await physicalArchives!.command(
                `/archives/${archive.id}/document/${uuid(documentId.trim())}`, {}, crypto.randomUUID(), 'POST');
            onAttached();
            onClose();
        } catch (e) {
            setError(e);
        } finally {
            setBusy(false);
        }
    };
    return <Modal title="Rattacher un document" onClose={onClose} locked={busy}>
        <form onSubmit={submit}>
            <div className="form-grid">
                <ArchiveRecordPicker kind="documents" required institution={archive.institutionId ?? ''}
                    department={archive.departmentId ?? null} value={documentId || null} onChange={id => setDocumentId(id ?? '')}
                    disabled={busy} />
            </div>
            {error ? <ErrorNotice error={error} /> : null}
            <footer className="modal-footer">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Annuler</button>
                <button type="submit" className="btn primary" disabled={busy || !documentId}>Rattacher</button>
            </footer>
        </form>
    </Modal>;
}
