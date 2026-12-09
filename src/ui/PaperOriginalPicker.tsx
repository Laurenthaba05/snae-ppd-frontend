import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/session';
import { originalLabel, type PaperOriginal } from '../core/paperScan';
import { placeText } from '../core/placement';
import { emptyCriteria, type ArchiveFound } from '../core/physicalSearch';
import { Busy, Empty, ErrorNotice, useResource } from './components';

const SEARCH_DELAY_MS = 300;

const toOriginal = (found: ArchiveFound): PaperOriginal => ({
    id: found.id, cote: found.cote, intitule: found.intitule, description: found.description, documentId: found.documentId,
    institutionId: found.institutionId, departmentId: found.departmentId, place: placeText(found.habituel),
});

/**
 * Choisir l'original papier dont on fait la copie numérique, par sa cote ou son titre. Par défaut, ne sont proposés que les originaux
 * encore sans document : un original n'a qu'un document numérique. Facultatif : un papier pas encore enregistré se numérise quand même.
 * Pour numériser un original dont le document existe déjà (créer un élément de numérisation), `unlinkedOnly` est faux.
 */
export function PaperOriginalPicker({
    value, institutionId, departmentId, disabled, locked = false, unlinkedOnly = true, label = 'Original papier (facultatif)', onChange,
}: {
    value: PaperOriginal | null;
    /** Limite la recherche aux originaux de cette institution (et de cette unité) ; vide : tous ceux que la personne peut lire. */
    institutionId: string;
    departmentId: string | null;
    disabled: boolean;
    /** L'original est imposé (on part de sa fiche) : il ne se change pas. */
    locked?: boolean;
    /** Faux : les originaux qui ont déjà un document sont proposés aussi. */
    unlinkedOnly?: boolean;
    /** Le titre du champ, quand « Original papier (facultatif) » ne convient pas. */
    label?: string;
    onChange: (original: PaperOriginal | null) => void;
}) {
    const { physicalArchives, epoch } = useSession();
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [term, setTerm] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setTerm(typed.trim()), SEARCH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [typed]);
    const found = useResource(async signal => {
        if (!open) return { items: [] as ArchiveFound[], hasMore: false };
        const linked = unlinkedOnly ? 'non' as const : '' as const;
        const criteria = { ...emptyCriteria(), q: term, linked, institutionId, departmentId: departmentId ?? '' };
        const page = await physicalArchives!.findArchives(criteria, 0, signal);
        return { ...page, items: page.items.filter(archive => (!unlinkedOnly || !archive.documentId) && !archive.detruite) };
    }, JSON.stringify(['paper-original', open, term, institutionId, departmentId, unlinkedOnly, epoch]));
    return <div className="field span2">
        <span>{label}</span>
        <div className="reference-picker">
            {value
                ? <div className="paper-original" aria-label="Original papier choisi">
                    <strong translate="no">{originalLabel(value)}</strong>
                    <small translate="no">{value.place}</small>
                    {!locked && <span className="table-actions">
                        <button type="button" className="text-link" disabled={disabled} onClick={() => setOpen(true)}>Changer</button>
                        <button type="button" className="text-link" disabled={disabled} onClick={() => { onChange(null); setOpen(false); }}>
                            Retirer l’original</button>
                    </span>}
                </div>
                : <button type="button" className="select-button" disabled={disabled} aria-label="Choisir l’original papier"
                    aria-expanded={open} onClick={() => setOpen(previous => !previous)}>
                    Aucun : chercher l’original par sa cote ou son titre
                </button>}
            {open && !locked && <div className="reference-panel">
                <input aria-label="Chercher un original papier" placeholder="Cote, titre, lieu ou service" maxLength={200}
                    disabled={disabled} value={typed} onChange={event => setTyped(event.target.value)} />
                {found.loading ? <Busy /> : found.error ? <ErrorNotice error={found.error} onRetry={found.refresh} /> : <>
                    <div className="reference-options">
                        {found.data?.items.map(archive => <button type="button" key={archive.id} disabled={disabled}
                            onClick={() => { onChange(toOriginal(archive)); setOpen(false); setTyped(''); }}>
                            <strong translate="no">{originalLabel(archive)}</strong>
                            <small translate="no">{placeText(archive.habituel)}</small>
                        </button>)}
                    </div>
                    {!found.data?.items.length && <Empty title={unlinkedOnly ? 'Aucun original sans document' : 'Aucun original trouvé'} />}
                    {found.data?.hasMore && <p className="page-note">D’autres originaux existent : précisez votre recherche.</p>}
                </>}
            </div>}
        </div>
    </div>;
}
