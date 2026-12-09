import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import {
    STRENGTH_WORDS, decisionBody, needsDecision, otherTypes, readingInProgress, readingMessage, type TypeDecision,
} from '../core/typeProposal';
import { ErrorNotice, Field, Notice, useResource } from './components';

const POLL_MS = 5000;

/**
 * Le type du document tel que la lecture du texte (OCR) le propose : « ce document ressemble à un arrêté », avec ce qui l'a fait penser.
 * Rien ne change avant le clic ; confirmer, choisir un autre type ou garder le type actuel est journalisé comme une correction de saisie.
 */
interface CardProps { documentId: string; version: number; onChanged: () => void }

export function DocumentTypeProposalCard({ documentId, version, onChanged }: CardProps) {
    const { records, epoch } = useSession();
    // `version` relit la proposition dès que la fiche a changé (le type confirmé la fait disparaître)
    const q = useResource(signal => records!.typeProposal(documentId, signal), 'type-proposal:' + documentId + ':' + version + ':' + epoch);
    const types = useResource(signal => records!.documentTypes(signal), 'type-proposal-types:' + epoch);
    const [other, setOther] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [message, setMessage] = useState('');
    const waiting = readingInProgress(q.data);
    useEffect(() => {
        if (!waiting) return;
        const timer = setTimeout(q.refresh, POLL_MS);
        return () => clearTimeout(timer);
    }, [waiting, q.data, q.refresh]);

    const view = q.data;
    const decide = async (decision: TypeDecision, typeId: string | null) => {
        if (!view?.proposal || busy) return;
        setBusy(true); setError(null); setMessage('');
        try {
            await records!.decideType(documentId, decisionBody(decision, typeId, version, view.proposal.revision), crypto.randomUUID());
            setMessage(decision === 'KEEP' ? 'Le type du document est gardé.' : 'Le type du document est enregistré.');
            setOther('');
            q.refresh();
            onChanged();
        } catch (err) {
            setError(err);
            // le texte a pu changer entre-temps : on relit pour montrer la proposition à jour
            q.refresh();
        } finally { setBusy(false); }
    };

    if (q.error) return <ErrorNotice error={q.error} onRetry={q.refresh} />;
    if (!view?.available) return null;
    const note = readingMessage(view);
    if (!needsDecision(view) || !view.proposal) {
        if (!note && !message) return null;
        return <section className="panel panel-padding" aria-label="Lecture du texte">
            {message && <Notice>{message}</Notice>}
            {note && <p className="subtle" role="status">{note}</p>}
        </section>;
    }
    const proposal = view.proposal;
    const words = STRENGTH_WORDS[proposal.strength];
    const choices = otherTypes(types.data ?? [], view.currentType.id ?? '', proposal.suggested.id);
    return <section className="panel panel-padding" aria-label="Type de document proposé">
        <div className="section-heading"><h3>Type de document proposé</h3></div>
        <p>La lecture du texte indique que ce document ressemble à : <strong translate="no">{proposal.suggested.label}</strong>.
            {' '}Son type actuel est : <strong translate="no">{view.currentType.label}</strong>.</p>
        <p className={proposal.strength === 'FAIBLE' ? 'subtle' : undefined}><strong>{words.title}.</strong> {words.hint}</p>
        {proposal.evidence.length > 0 && <>
            <p>Ce qui l’a fait proposer :</p>
            <ul>{proposal.evidence.map(item => <li key={item.signal + item.excerpt}>
                <span translate="no">{item.signal}</span>{' : '}<q translate="no">{item.excerpt}</q>
            </li>)}</ul>
        </>}
        {proposal.alternatives.length > 0 && <p className="subtle">
            Autres types possibles : <span translate="no">{proposal.alternatives.map(item => item.type.label).join(', ')}</span>.
        </p>}
        {message && <Notice>{message}</Notice>}
        {error ? <ErrorNotice error={error} /> : null}
        {view.canDecide ? <>
            <div className="actions">
                {proposal.suggested.id
                    ? <button type="button" className="btn primary" disabled={busy}
                        onClick={() => decide('CONFIRM', null)}>Confirmer « {proposal.suggested.label} »</button>
                    : <p className="subtle">Ce type n’existe pas dans la liste des types de document : choisissez-en un.</p>}
                <button type="button" className="btn secondary" disabled={busy}
                    onClick={() => decide('KEEP', null)}>Garder « {view.currentType.label} »</button>
            </div>
            {choices.length > 0 && <div className="actions">
                <Field label="Ou choisir un autre type">
                    <select value={other} onChange={e => setOther(e.target.value)} disabled={busy}>
                        <option value="">Choisir un type…</option>
                        {choices.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
                    </select>
                </Field>
                <button type="button" className="btn secondary" disabled={busy || !other}
                    onClick={() => decide('CHOOSE', other)}>Enregistrer ce type</button>
            </div>}
        </> : <p className="subtle">
            Vous pouvez lire cette proposition ; la décision revient à une personne habilitée à corriger la fiche.
        </p>}
    </section>;
}
