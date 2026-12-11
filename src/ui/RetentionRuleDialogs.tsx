import React, { useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { CommandDialog } from './CommandDialog';
import { ErrorNotice, Modal, Notice } from './components';
import { IntentKey } from '../core/validation';
import type { RetentionRuleListItem } from '../core/types';

/** Supprimer une règle sans version : une création restée à moitié. Une règle qui a des versions ne se supprime jamais. */
export function DeleteRuleDialog({ rule, onClose, onDone }: { rule: RetentionRuleListItem; onClose: () => void; onDone: () => void }) {
    const { retention } = useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const key = useRef(new IntentKey());
    const path = `/rules/${rule.id}/delete`;
    const confirm = async () => {
        if (busy) return;
        setBusy(true); setError(null);
        try { await retention!.command(path, {}, key.current.forRequest('POST', path, {}), 'POST'); onDone(); onClose(); }
        catch (e) { setError(e); }
        finally { setBusy(false); }
    };
    return <Modal title={`Supprimer la règle ${rule.code}`} subtitle={rule.label} onClose={onClose} locked={busy}>
        <div className="panel-padding">
            <Notice tone="warning">
                Cette règle n’a <strong>aucune version</strong> : elle ne s’applique à aucun document.
                La supprimer libère son code ; l’opération est inscrite au journal d’audit.
            </Notice>
            {Boolean(error) && <ErrorNotice error={error} />}
        </div>
        <footer className="modal-footer">
            <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Garder</button>
            <button type="button" className="btn danger" disabled={busy} onClick={() => void confirm()}>
                {busy ? 'Suppression…' : 'Supprimer la règle'}</button>
        </footer>
    </Modal>;
}

/** Activer un brouillon : sa version remplace celle en vigueur pour les prochaines échéances. */
export function ActivateVersionDialog({ target, onClose, onDone }: {
    target: { id: string; code: string }; onClose: () => void; onDone: () => void;
}) {
    const { retention } = useSession();
    return <CommandDialog title={'Activer la règle ' + target.code} api={retention!} path={'/versions/' + target.id + '/activate'}
        description="Cette version remplacera la version en vigueur pour les prochaines échéances."
        build={() => ({})} onClose={onClose} onSuccess={onDone} label="Activer">
        <Notice>Les échéances déjà planifiées conservent leur ancienne version.</Notice>
    </CommandDialog>;
}
