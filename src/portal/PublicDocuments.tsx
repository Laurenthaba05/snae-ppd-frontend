import React, { useEffect, useRef, useState } from 'react';
import { PublicDocumentsApi, type PublicFile, type PublicReading } from '../api/publicDocuments';
import { Busy, ErrorNotice, Notice, useResource } from '../ui/components';
import { Icon } from '../ui/icons';
import { DocumentPaymentPanel } from './DocumentPaymentPanel';
import { usePath } from '../ui/navigation';
import { usePortal } from './context';
import { PLink } from './Shell';
const api = new PublicDocumentsApi();
const ZOOMS = [0.6, 0.8, 1, 1.25, 1.5, 2];

/** Une page du document entier : sa pièce, son rang dans la pièce, son numéro dans le document, et si elle est réservée. */
interface Sheet { fileId: string; filePage: number; number: number; locked: boolean }

export function sheetsOf(reading: PublicReading, firstFile: string): Sheet[] {
    const parts = reading.files?.length ? reading.files : [{ id: firstFile, pageCount: reading.pageCount, freePageCount: reading.freePageCount }];
    let number = 0;
    return parts.flatMap(part => Array.from({ length: part.pageCount }, (_, index) => ({
        fileId: part.id, filePage: index + 1, number: ++number, locked: !reading.fullAccess && index + 1 > part.freePageCount })));
}

export function PublicDocumentPage({ id, client = api }: { id: string; client?: PublicDocumentsApi }) {
    const q = useResource(s => client.document(id, s), `public-document:${id}`);
    const path = usePath();
    const params = new URL(path, location.origin).searchParams;
    const requestedFile = params.get('file');
    const number = Number(params.get('page') ?? '1');
    const page = Number.isSafeInteger(number) && number >= 1 ? number : 1;
    const term = (params.get('q') ?? '').slice(0, 100);
    const portal = usePortal();
    const reader = !!portal?.reader;
    return <div className="portal-page">
        <p className="portal-back"><PLink to="" params={{ q: term }}>← Retour à la recherche</PLink></p>
        {q.loading ? <Busy /> : q.error ? <ErrorNotice error={q.error} onRetry={q.refresh} /> : q.data && <>
            <h1>{q.data.document.title}</h1><p>{q.data.document.reference}</p>
            {q.data.files.length > 0 && <DocumentReader key={id + ':' + reader} client={client} documentId={id} files={q.data.files} requestedFile={requestedFile} page={page} term={term} reader={reader} />}
        </>}
    </div>;
}

/** Le document entier, page sous page, comme dans un lecteur PDF. Les pages réservées sont des images floues faites par le serveur : rien de lisible n'arrive ici. */
function DocumentReader({ client, documentId, files, requestedFile, page, term, reader }: { client: PublicDocumentsApi; documentId: string; files: PublicFile[]; requestedFile: string | null; page: number; term: string; reader: boolean }) {
    const first = files[0]!;
    const q = useResource(s => client.reading(documentId, first.id, reader, s), `public-reading:${documentId}:${first.id}:${reader}`);
    const path = usePath();
    const portal = usePortal();
    const [zoom, setZoom] = useState(2);
    const unlock = useRef<HTMLDivElement>(null);
    useEffect(() => { if (q.error && portal?.reader) portal.expired(q.error); }, [q.error, portal]);
    const sheets = q.data ? sheetsOf(q.data, first.id) : [];
    const asked = requestedFile && files.some(f => f.id === requestedFile) ? requestedFile : first.id;
    const target = sheets.find(sheet => sheet.fileId === asked && sheet.filePage === page)?.number ?? 0;
    const show = (number: number) => document.getElementById('page-' + number)?.scrollIntoView?.({ block: 'start' });
    useEffect(() => { if (target > 1) show(target); }, [target]);
    if (q.loading) return <Busy label="Ouverture du document…" />;
    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    if (!q.data) return null;
    const readable = sheets.filter(sheet => !sheet.locked).length;
    const firstLocked = sheets.find(sheet => sheet.locked)?.number;
    return <section aria-label="Lecture du document" className="pdf-reader">
        <div className="pdf-bar">
            <span>{sheets.length} page(s) · {firstLocked ? <><strong>{readable}</strong> lisible(s) gratuitement, le reste est flouté</> : 'tout est lisible'}</span>
            <label>Aller à la page <select value={target || 1} onChange={event => show(Number(event.target.value))}>{sheets.map(sheet => <option key={sheet.number} value={sheet.number}>{sheet.number}</option>)}</select></label>
            <span className="pdf-zoom">
                <button className="btn small secondary" aria-label="Réduire" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
                <span aria-live="polite">{Math.round(ZOOMS[zoom]! * 100)} %</span>
                <button className="btn small secondary" aria-label="Agrandir" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
            </span>
        </div>
        {term && <p className="pdf-note">Mot recherché : <strong translate="no">{term}</strong></p>}
        {!target && <Notice tone="warning">Cette page n’existe pas.</Notice>}
        <div className="pdf-pages">{sheets.map(sheet => <React.Fragment key={sheet.fileId + ':' + sheet.filePage}>
            {files.length > 1 && sheet.filePage === 1 && <h2 className="pdf-file" translate="no">{files.find(f => f.id === sheet.fileId)?.filename}</h2>}
            {sheet.number === firstLocked && <div ref={unlock} className="portal-access pdf-unlock" role="region" aria-label="Lecture intégrale réservée">
                <h2>La suite du document est floutée</h2>
                <p>Créez un compte lecteur et payez votre accès pour la lire. Vous reviendrez à ce document.</p>
                {!reader && <p><PLink className="btn primary" to="/inscription" params={{ retour: path }}>Créer un compte</PLink>{' '}<PLink className="btn secondary" to="/connexion" params={{ retour: path }}>Se connecter</PLink></p>}
                <DocumentPaymentPanel client={client} id={documentId} reader={reader} onConfirmed={q.refresh} />
                <button className="btn secondary" onClick={q.refresh}>Vérifier mon accès après paiement</button>
            </div>}
            <SheetView client={client} documentId={documentId} sheet={sheet} total={sheets.length} width={ZOOMS[zoom]!} reader={reader}
                onUnlock={() => unlock.current?.scrollIntoView?.({ block: 'start' })} />
        </React.Fragment>)}</div>
    </section>;
}

/** Une page n'est demandée au serveur qu'à l'approche de l'écran : un long document ne se charge pas d'un coup. */
function useNearScreen() {
    const ref = useRef<HTMLElement>(null);
    const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
    useEffect(() => {
        if (near || !ref.current) return;
        const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setNear(true); observer.disconnect(); } }, { rootMargin: '600px 0px' });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [near]);
    return { ref, near };
}

function SheetView({ client, documentId, sheet, total, width, reader, onUnlock }: { client: PublicDocumentsApi; documentId: string; sheet: Sheet; total: number; width: number; reader: boolean; onUnlock: () => void }) {
    const { ref, near } = useNearScreen();
    return <figure ref={ref} id={'page-' + sheet.number} className={'pdf-sheet' + (sheet.locked ? ' locked' : '')} style={{ width: `calc(min(100%, 760px) * ${width})` }}>
        <div className="pdf-paper" translate="no">
            {near ? <SheetImage key={String(sheet.locked)} client={client} documentId={documentId} sheet={sheet} reader={reader} /> : <div className="pdf-blank" />}
            {sheet.locked && <div className="pdf-lock"><Icon name="lock" size={22} /><strong>Page réservée</strong><button className="btn small primary" onClick={onUnlock}>Débloquer la lecture</button></div>}
        </div>
        <figcaption>Page {sheet.number} sur {total}</figcaption>
    </figure>;
}

function SheetImage({ client, documentId, sheet, reader }: { client: PublicDocumentsApi; documentId: string; sheet: Sheet; reader: boolean }) {
    const q = useResource(s => sheet.locked ? client.veiled(documentId, sheet.fileId, sheet.filePage, s) : client.image(documentId, sheet.fileId, sheet.filePage, reader, s),
        `public-sheet:${documentId}:${sheet.fileId}:${sheet.filePage}:${reader}:${sheet.locked}`);
    const [url, setUrl] = useState('');
    const portal = usePortal();
    useEffect(() => { if (q.error && portal?.reader) portal.expired(q.error); }, [q.error, portal]);
    useEffect(() => { if (!q.data) return; const next = URL.createObjectURL(q.data); setUrl(next); return () => URL.revokeObjectURL(next); }, [q.data]);
    // Une image floue qui ne vient pas n'empêche rien : la feuille reste, avec son cadenas.
    if (q.error) return sheet.locked ? <div className="pdf-blank" /> : <div className="pdf-blank"><ErrorNotice error={q.error} onRetry={q.refresh} /></div>;
    if (q.loading || !url) return <div className="pdf-blank"><Busy label={'Chargement de la page ' + sheet.number + '…'} /></div>;
    return <img src={url} alt={sheet.locked ? `Page ${sheet.number} floutée` : 'Aperçu du document, page ' + sheet.number} draggable={false} />;
}
