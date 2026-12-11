import React, { useState } from 'react';
import { Field } from '../ui/components';
import { CommandDialog } from '../ui/CommandDialog';
import { text } from '../core/validation';
import type { Catalog, RecordEntity } from '../core/types';
export function StatusDialog({ kind, entity, onClose, onSuccess, tokens = false }: {
    kind: Catalog;
    entity: RecordEntity;
    onClose: () => void;
    onSuccess: () => void;
    tokens?: boolean;
}) {
    const [status, setStatus] = useState(entity.status === 'ACTIF' ? 'SUSPENDU' : 'ACTIF');
    const [reason, setReason] = useState('');
    return <CommandDialog title={tokens ? 'Couper les accès en cours' : 'Modifier le statut'} description={tokens ? 'Les accès en cours sont interrompus, sans bloquer le compte : la personne peut en obtenir de nouveaux. Pour bloquer un compte, suspendez-le.' : 'L’archivage est terminal. Une suspension peut être levée par une autorité habilitée.'} path={`/${kind}/${entity.id}/${tokens ? 'revoke-tokens' : 'status'}`} build={() => ({ expectedVersion: entity.version, ...(tokens ? {} : { status }), reason: text(reason, 2000) })} onClose={onClose} onSuccess={() => { onSuccess(); onClose(); }} danger label="Confirmer la décision">{!tokens && <Field label="Nouveau statut"><select value={status} onChange={e => setStatus(e.target.value)}>{['ACTIF', 'INACTIF', 'SUSPENDU', 'ARCHIVE'].filter(s => s !== entity.status).map(s => <option key={s}>{s}</option>)}</select></Field>}<Field label="Motif *" wide><textarea required value={reason} onChange={e => setReason(e.target.value)} maxLength={2000}/></Field></CommandDialog>;
}
export function RevokeDialog({ path, version, onClose, onSuccess }: {
    path: string;
    version: number;
    onClose: () => void;
    onSuccess: () => void;
}) { const [reason, setReason] = useState(''); return <CommandDialog title="Révoquer cette habilitation" description="La décision reste conservée dans l’historique. Les droits seront revérifiés par le serveur." path={path} build={() => ({ expectedVersion: version, reason: text(reason, 2000) })} onClose={onClose} onSuccess={() => { onSuccess(); onClose(); }} danger><Field label="Motif de révocation *" wide><textarea required maxLength={2000} value={reason} onChange={e => setReason(e.target.value)}/></Field></CommandDialog>; }
