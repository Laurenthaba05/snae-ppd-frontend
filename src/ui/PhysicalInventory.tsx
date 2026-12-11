import React, { useMemo, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { Badge, ErrorNotice, Field, Modal } from './components';
import { emptyCriteria } from '../core/physicalSearch';
import { foldCote, lostNoteProblem, readScan } from '../core/physicalInventory';
import { verifyBody } from '../core/placement';
import type { PhysicalArchive, StorageUnit } from '../core/types';
import { errorText } from '../core/errors';
import './PhysicalInventory.css';

type Mark = { state: 'seen' | 'lost' | 'error'; message?: string };
interface Elsewhere { archiveId: string; cote: string; state: 'new' | 'registered' | 'error'; message?: string }
type Resultat = 'PRESENTE' | 'AUTRE_EMPLACEMENT' | 'ABSENTE';

/**
 * Récolement d'une unité de rangement par lecture des étiquettes : chaque archive lue (douchette ou saisie)
 * est constatée présente à l'instant ; une archive qui appartient à une autre unité est signalée et se constate
 * « trouvée ici » d'un clic ; à la fin, celles qui n'ont pas été lues sont proposées « introuvables »,
 * avec une note qui dit où l'on a cherché.
 * Chaque constat est enregistré tout de suite : une interruption ne perd rien, et un constat plus récent remplace le précédent.
 */
export function PhysicalInventoryDialog({ unit, place, archives, onClose, onDone }: {
    unit: StorageUnit;
    /** Le chemin du magasin jusqu'à l'unité, sans sa cote (elle est en sous-titre). */
    place: string;
    archives: readonly PhysicalArchive[];
    onClose: () => void;
    onDone: () => void;
}) {
    const { physicalArchives } = useSession();
    const [marks, setMarks] = useState<Record<string, Mark>>({});
    const [elsewhere, setElsewhere] = useState<Elsewhere[]>([]);
    const [value, setValue] = useState('');
    const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
    const [step, setStep] = useState<'scan' | 'review'>('scan');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const input = useRef<HTMLInputElement>(null);
    const expected = useMemo(() => archives.map(a => ({ id: a.id, cote: a.cote })), [archives]);
    const byId = useMemo(() => new Map(archives.map(a => [a.id, a] as const)), [archives]);
    const seen = archives.filter(a => marks[a.id]?.state === 'seen').length;
    const unseen = archives.filter(a => marks[a.id]?.state !== 'seen');
    const noteProblem = lostNoteProblem(note);

    const verify = (archiveId: string, resultat: Resultat, noteText = '') => {
        const body = verifyBody({ resultat, uniteConstateeId: resultat === 'AUTRE_EMPLACEMENT' ? unit.id : '', note: noteText });
        return physicalArchives!.command('/archives/' + archiveId + '/verifications', body, crypto.randomUUID(), 'POST');
    };
    const reason = (e: unknown) => errorText(e, 'Constat impossible.');
    const good = (text: string) => setMessage({ tone: 'ok', text });
    const bad = (text: string) => setMessage({ tone: 'bad', text });

    const scan = async (event: React.FormEvent) => {
        event.preventDefault();
        const reading = readScan(value, expected);
        setValue('');
        input.current?.focus();
        if (reading.kind === 'EMPTY') return;
        if (reading.kind === 'UNIT') { bad('C’est l’étiquette d’une unité, pas celle d’une archive.'); return; }
        if (reading.kind === 'EXPECTED') {
            const a = byId.get(reading.id)!;
            if (marks[a.id]?.state === 'seen') { good(a.cote + ' : déjà lue.'); return; }
            try {
                await verify(a.id, 'PRESENTE');
                setMarks(m => ({ ...m, [a.id]: { state: 'seen' } }));
                good(a.cote + ' : présente.');
            } catch (e) {
                setMarks(m => ({ ...m, [a.id]: { state: 'error', message: reason(e) } }));
                bad(a.cote + ' : ' + reason(e));
            }
            return;
        }
        // une archive qui n'est pas rangée dans cette unité : on retrouve laquelle, pour proposer de la constater ici
        try {
            const found = reading.kind === 'OTHER_CODE' ? [await physicalArchives!.archive(reading.id)]
                : (await physicalArchives!.findArchives({ ...emptyCriteria(), q: reading.cote }, 0))
                    .items.filter(a => foldCote(a.cote) === foldCote(reading.cote));
            if (found.length === 0) {
                bad('Aucune archive de cote « ' + (reading.kind === 'COTE' ? reading.cote : '') + ' » n’est enregistrée.');
                return;
            }
            if (found.length > 1) { bad('Plusieurs archives portent cette cote : lisez le QR de l’étiquette.'); return; }
            const a = found[0]!;
            setElsewhere(list => list.some(x => x.archiveId === a.id) ? list : [...list, { archiveId: a.id, cote: a.cote, state: 'new' }]);
            bad(a.cote + ' n’est pas rangée dans cette unité : constatez-la ici si elle y est vraiment.');
        } catch (e) { bad(reason(e)); }
    };

    const update = (archiveId: string, change: Partial<Elsewhere>) =>
        setElsewhere(list => list.map(x => x.archiveId === archiveId ? { ...x, ...change } : x));
    const registerHere = async (item: Elsewhere) => {
        try {
            await verify(item.archiveId, 'AUTRE_EMPLACEMENT');
            update(item.archiveId, { state: 'registered', message: undefined });
        } catch (e) { update(item.archiveId, { state: 'error', message: reason(e) }); }
    };

    const declareLost = async () => {
        if (noteProblem) return;
        setBusy(true); setError(null);
        let failed = false;
        for (const a of unseen) {
            if (marks[a.id]?.state === 'lost') continue;
            try {
                await verify(a.id, 'ABSENTE', note.trim());
                setMarks(m => ({ ...m, [a.id]: { state: 'lost' } }));
            } catch (e) {
                failed = true;
                setMarks(m => ({ ...m, [a.id]: { state: 'error', message: reason(e) } }));
            }
        }
        setBusy(false);
        if (failed) { setError(new Error('Certaines archives n’ont pas pu être déclarées introuvables : voir la liste.')); return; }
        onDone();
        onClose();
    };

    const finish = () => { onDone(); if (unseen.length === 0) onClose(); else setStep('review'); };
    const leave = () => { onDone(); onClose(); };

    return <Modal title="Récolement par lecture des étiquettes" subtitle={unit.cote} onClose={onClose} locked={busy}>
        <div className="inv">
            <p className="inv-place">{place}</p>
            {step === 'scan' ? <>
                <p className="inv-help">Lisez l’étiquette de chaque archive : elle est constatée présente aussitôt.</p>
                <form onSubmit={e => void scan(e)} className="inv-scan" role="search" aria-label="Lire une étiquette">
                    <Field label="Code ou cote lu"><input ref={input} value={value} onChange={e => setValue(e.target.value)}
                        autoComplete="off" placeholder="Lisez une étiquette, ou saisissez une cote" /></Field>
                    <button type="submit" className="btn primary">Constater</button>
                </form>
            </> : <section className="inv-review">
                <h4>Non lues : {unseen.length}</h4>
                <p>Cherchées sans les trouver ? Dites où, puis déclarez-les introuvables. Sinon, laissez-les à vérifier.</p>
                <Field label="Où a-t-on cherché ?" error={note && noteProblem ? noteProblem : undefined} wide>
                    <textarea value={note} onChange={e => setNote(e.target.value)} disabled={busy} />
                </Field>
            </section>}
            <p role="status" className={'inv-message ' + (message?.tone ?? '')}>{message?.text ?? ''}</p>
            <div className="inv-progress">
                <p>{seen} archive{seen > 1 ? 's' : ''} lue{seen > 1 ? 's' : ''} sur {archives.length}.</p>
                <progress value={seen} max={archives.length || 1} aria-label="Archives lues" />
            </div>
            <ul className="inv-list" aria-label="Archives de l’unité">
                {archives.map(a => <li key={a.id} className={marks[a.id]?.state}>
                    <div><strong>{a.cote}</strong>{a.intitule && <small>{a.intitule}</small>}</div>
                    <State mark={marks[a.id]} />
                </li>)}
            </ul>
            {elsewhere.length > 0 && <section>
                <h4>Lues ici mais rangées ailleurs</h4>
                <ul className="inv-list">
                    {elsewhere.map(x => <li key={x.archiveId}>
                        <div><strong>{x.cote}</strong>{x.message && <span className="scan-bad">{x.message}</span>}</div>
                        {x.state === 'registered' ? <Badge value="AUTRE_EMPLACEMENT" label="Constatée ici" />
                            : <button type="button" className="btn small secondary"
                                onClick={() => void registerHere(x)}>Constater ici</button>}
                    </li>)}
                </ul>
            </section>}
            {error ? <ErrorNotice error={error} /> : null}
        </div>
        <footer className="modal-footer">
            <button type="button" className="btn secondary" onClick={leave} disabled={busy}>
                {step === 'review' ? 'Laisser à vérifier' : 'Fermer'}
            </button>
            {step === 'scan' ? <button type="button" className="btn primary" onClick={finish}>Terminer le récolement</button>
                : <button type="button" className="btn warning" onClick={() => void declareLost()} disabled={busy || !!noteProblem}>
                    Déclarer introuvables
                </button>}
        </footer>
    </Modal>;
}

function State({ mark }: { mark?: Mark }) {
    if (mark?.state === 'seen') return <Badge value="CONFORME" label="Présente" />;
    if (mark?.state === 'lost') return <Badge value="INTROUVABLE" label="Introuvable" />;
    if (mark?.state === 'error') return <span className="scan-bad">{mark.message}</span>;
    return <span className="inv-todo">À vérifier</span>;
}
