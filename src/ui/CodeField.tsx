import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { ErrorNotice, Field, useResource } from './components';
import { useDebounced } from './search';
import type { CodificationCheck, CodificationKind, CodificationModel } from '../core/codification';

/**
 * Le champ « référence » d'un document, d'un dossier ou d'une notice, guidé par le modèle de codification de l'institution : le modèle est rappelé sous le champ, un bouton propose
 * la référence suivante, et ce qu'on saisit est comparé au modèle. Sans modèle (ou sans client de codification, en démonstration), c'est un champ libre, comme avant.
 * Un modèle **obligatoire** signale l'écart comme une erreur (le serveur refusera la création) ; un modèle **indicatif** le signale seulement.
 * Avec `autoPropose`, la référence suivante est proposée d'elle-même, puis suit le contexte (institution, dossier, rubrique)
 * tant que la personne n'y a pas touché.
 */
export function CodeField({ kind, institutionId, departmentId = null, parentId = null, classementId = null, value, onChange, label, maxLength, disabled = false, autoPropose = false }: {
    kind: CodificationKind;
    institutionId: string;
    departmentId?: string | null;
    /** Le dossier d'un document, le dossier parent d'un dossier, la notice parente d'une notice. */
    parentId?: string | null;
    /** Le nœud du plan de classement de l'objet. */
    classementId?: string | null;
    value: string;
    onChange: (code: string) => void;
    label: string;
    maxLength: number;
    disabled?: boolean;
    autoPropose?: boolean;
}) {
    const { codification, epoch } = useSession();
    const active = !!codification && !!institutionId;
    // Une panne ou un refus ne signifie pas que la référence est libre ; le serveur contrôle toujours la création.
    const modelQ = useResource<CodificationModel | null>(s => active ? codification!.model(kind, institutionId, s, departmentId) : Promise.resolve(null), `code-model:${kind}:${institutionId}:${departmentId}:${epoch}`);
    const model = modelQ.data ?? null;
    const typed = useDebounced(value.trim());
    const checkQ = useResource<CodificationCheck | null>(s => active && model && typed ? codification!.check(kind, institutionId, typed, parentId, classementId, s, departmentId) : Promise.resolve(null),
        `code-check:${kind}:${institutionId}:${departmentId}:${parentId}:${classementId}:${typed}:${model?.version ?? 0}:${epoch}`);
    const [proposing, setProposing] = useState(false);
    const [error, setError] = useState<unknown>(null);
    // la dernière référence proposée d'elle-même : tant que le champ la porte (ou est vide), la personne n'a rien saisi
    const proposed = useRef('');
    const hasModel = !!model;
    // ce que la proposition lit au moment où elle part : le champ ne la relance pas à chaque frappe
    const latest = useRef({ value, onChange, disabled });
    latest.current = { value, onChange, disabled };
    useEffect(() => {
        const { value: typedNow, disabled: locked } = latest.current;
        if (!autoPropose || !hasModel || !codification || locked || (typedNow !== '' && typedNow !== proposed.current)) return;
        let alive = true;
        codification.proposal(kind, institutionId, parentId, classementId, undefined, departmentId)
            .then(next => { if (alive) { proposed.current = next.code; latest.current.onChange(next.code); } })
            .catch(() => { /* le bouton « Proposer la prochaine référence » reste là, et dit l'erreur */ });
        return () => { alive = false; };
    }, [autoPropose, hasModel, model?.version, codification, kind, institutionId, departmentId, parentId, classementId]);
    const propose = async () => {
        if (!codification || proposing) return;
        setProposing(true); setError(null);
        try { onChange((await codification.proposal(kind, institutionId, parentId, classementId, undefined, departmentId)).code); }
        catch (e) { setError(e); }
        finally { setProposing(false); }
    };
    const input = <input value={value} onChange={e => onChange(e.target.value)} required maxLength={maxLength} disabled={disabled} />;
    if (!model) return <div><Field label={label}>{input}</Field>
        {modelQ.loading && active && <p role="status">Vérification du modèle de codification…</p>}
        {Boolean(modelQ.error) && <><p role="alert">Le modèle de codification n’a pas pu être vérifié. La conformité de la référence reste inconnue.</p><ErrorNotice error={modelQ.error} onRetry={modelQ.refresh}/></>}
    </div>;
    const mandatory = model.mode === 'OBLIGATOIRE';
    const off = !!checkQ.data && !checkQ.data.conform && typed === value.trim();
    // les textes sont écrits en entier (et non composés) pour que l'interface anglaise puisse les traduire
    const guide = `Modèle de l’institution : ${model.pattern} (${mandatory ? 'obligatoire' : 'indicatif'}).`;
    return <div>
        <Field label={label} hint={guide} error={off && mandatory ? 'Cette référence ne suit pas le modèle obligatoire de l’institution ; l’enregistrement sera refusé.' : undefined}>{input}</Field>
        {off && !mandatory ? <p className="page-note" role="status">Cette référence ne suit pas le modèle : vous pouvez l’enregistrer quand même.</p> : null}
        <div style={{ marginTop: 6 }}><button type="button" className="btn small secondary" disabled={disabled || proposing} onClick={propose}>Proposer la prochaine référence</button></div>
        {Boolean(checkQ.error) && <><p role="alert">Le contrôle de cette référence a échoué ; sa conformité n’est pas confirmée.</p><ErrorNotice error={checkQ.error} onRetry={checkQ.refresh}/></>}
        {checkQ.loading && typed && <p role="status">Contrôle de la référence…</p>}
        {error ? <ErrorNotice error={error} /> : null}
    </div>;
}
