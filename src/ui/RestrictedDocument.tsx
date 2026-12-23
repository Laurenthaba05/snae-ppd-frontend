import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { LEVEL_LABELS } from '../core/communicability';
import { ApiError } from '../core/http';
import { canAnywhere } from '../core/policy';
import { inForce } from '../core/publicVisibility';
import type { AccessRestriction } from '../core/types';
import { Busy, formatDate, useResource } from './components';
import { Icon } from './icons';
import { ReleaseRestrictionDialog } from './RightsSections';
import './RestrictedDocument.css';

export type DocumentGate = { state: 'checking' | 'open' | 'refused' } | { state: 'restricted'; restrictions: AccessRestriction[] };

/**
 * Le serveur répond « introuvable » pour une restriction d'accès comme pour un droit manquant. La liste des restrictions
 * se lit avec l'habilitation « droits et accès » même quand la fiche est fermée : elle dit lequel des deux cas on a.
 */
export function useDocumentGate(documentId: string | null): { gate: DocumentGate; refresh: () => void } {
    const { records, rights, me, epoch } = useSession();
    const readable = canAnywhere(me, 'DOCUMENT_READ');
    const q = useResource<DocumentGate>(async signal => {
        if (!documentId || !readable) return { state: 'open' };
        try {
            await records!.document(documentId, signal);
            return { state: 'open' };
        } catch (error) {
            // Une autre panne : la rubrique concernée l'affiche elle-même, avec son bouton « Réessayer ».
            if (!(error instanceof ApiError) || error.status !== 404) return { state: 'open' };
            const list = await rights!.documentRestrictions(documentId, signal).catch(() => []);
            const active = list.filter(r => inForce(r));
            return active.length ? { state: 'restricted', restrictions: active } : { state: 'refused' };
        }
    }, `document-gate:${documentId}:${epoch}:${readable}`);
    return { gate: q.data ?? { state: q.loading ? 'checking' : 'open' }, refresh: q.refresh };
}

/** Une seule explication à la place des rubriques qui ne peuvent pas lire le document, avec le geste qui débloque. */
export function LockedDocumentNotice({ gate, canLift, onLifted }: { gate: DocumentGate; canLift: boolean; onLifted: () => void }) {
    const [releasing, setReleasing] = useState<AccessRestriction | null>(null);
    if (gate.state !== 'restricted' && gate.state !== 'refused') return null;
    const restrictions = gate.state === 'restricted' ? gate.restrictions : [];
    const title = restrictions.length ? 'Ce document est sous restriction d’accès' : 'Ce document ne s’ouvre pas avec votre compte';
    return <section className="locked-doc" aria-label="Accès au document">
        <Icon name="lock" size={20} />
        <div>
            <h3>{title}</h3>
            {restrictions.length ? <>
                <p>Tant que la restriction est active, sa fiche et ses fichiers restent fermés pour tout le monde.</p>
                <ul>{restrictions.map(r => <li key={r.id}>
                    <span><strong>{LEVEL_LABELS[r.niveau] ?? r.niveau}</strong>
                        {' '}· depuis le {formatDate(r.dateDebut)} · motif : {r.motif}</span>
                    {canLift && <button type="button" className="btn small secondary"
                        onClick={() => setReleasing(r)}>Lever la restriction</button>}
                </li>)}</ul>
                <p className="locked-doc-next">{canLift
                    ? 'La levée doit être faite par une autre personne que celle qui a posé la restriction.'
                    : 'Demandez sa levée à la personne responsable des droits de votre institution.'}</p>
            </> : <p>
                Sa confidentialité ou son périmètre vous en ferme l’accès. Adressez-vous à la personne responsable des droits.</p>}
        </div>
        {releasing && <ReleaseRestrictionDialog restriction={releasing} onClose={() => setReleasing(null)} onReleased={onLifted} />}
    </section>;
}

/** La fiche d'un document qui répond « introuvable » : si une restriction en est la cause, on le dit ; sinon l'erreur reste. */
export function LockedDocumentPage({ documentId, fallback, onLifted }: {
    documentId: string;
    fallback: React.ReactElement;
    onLifted: () => void;
}) {
    const { me } = useSession();
    const { gate, refresh } = useDocumentGate(documentId);
    if (gate.state === 'checking') return <Busy />;
    if (gate.state !== 'restricted') return fallback;
    const lifted = () => { refresh(); onLifted(); };
    return <div className="panel panel-padding">
        <LockedDocumentNotice gate={gate} canLift={canAnywhere(me, 'RIGHTS_RESTRICTION_MANAGE')} onLifted={lifted} />
    </div>;
}
