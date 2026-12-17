import { useEffect, useRef, useState } from 'react';
import { assemblePdf, type PageImage } from '../core/pdfAssemble';
import { moveEntry, removeEntry, replaceEntry, seriesKey, seriesTotals } from '../core/scanSeries';
import { renderPages } from './scanPages';

/** Un scan gardé dans la série : le PDF du connecteur, copié en mémoire (le connecteur n'en garde que quelques-uns, 30 minutes). */
export interface SeriesScan {
    /** L'identifiant du scan chez le connecteur. */
    id: string;
    file: File;
    pages: number;
    bytes: number;
    /** La résolution du scan : les pages sont redessinées à cette résolution quand on les assemble. */
    dpi: number;
    /** Ce scan est un document issu du découpage d'un scan plus grand : la série se range alors un document par scan. */
    split?: boolean;
}

/** Le fichier à ranger : celui du scan seul, ou les scans assemblés dans l'ordre de la liste. */
export type SeriesFile =
    | { status: 'EMPTY' }
    | { status: 'WORKING'; done: number; total: number }
    | { status: 'READY'; file: File }
    | { status: 'FAILED'; error: unknown };

type Assembly = { key: string; file: SeriesFile };

/**
 * La série de scans d'un poste : l'ordre, l'ajout et le retrait, et le fichier qui en résulte. Un seul scan reste tel quel ;
 * à partir de deux, les pages sont assemblées en un PDF (chaque scan n'est dessiné qu'une fois : changer l'ordre ne refait que l'écriture).
 */
export function useScanSeries() {
    const [scans, setScans] = useState<SeriesScan[]>([]);
    const [assembly, setAssembly] = useState<Assembly | null>(null);
    const seriesId = useRef(crypto.randomUUID());
    const drawn = useRef(new Map<string, PageImage[]>());
    const key = scans.map(scan => scan.id).join('|');

    useEffect(() => {
        if (scans.length < 2) return;
        const abort = new AbortController();
        const total = seriesTotals(scans).pages;
        setAssembly({ key, file: { status: 'WORKING', done: 0, total } });
        void (async () => {
            const pages: PageImage[] = [];
            let before = 0;
            for (const scan of scans) {
                let images = drawn.current.get(scan.id);
                if (!images) {
                    images = await renderPages(scan.file, scan.dpi, done => {
                        if (!abort.signal.aborted) setAssembly({ key, file: { status: 'WORKING', done: before + done, total } });
                    }, abort.signal);
                    drawn.current.set(scan.id, images);
                }
                before += scan.pages;
                pages.push(...images);
            }
            const file = new File([assemblePdf(pages)], 'serie-' + seriesId.current + '.pdf', { type: 'application/pdf' });
            if (!abort.signal.aborted) setAssembly({ key, file: { status: 'READY', file } });
        })().catch(error => { if (!abort.signal.aborted) setAssembly({ key, file: { status: 'FAILED', error } }); });
        return () => abort.abort();
        // la composition de la série (identifiants dans l'ordre) décide de tout : `scans` change de référence sans la changer
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    const file: SeriesFile = scans.length === 0 ? { status: 'EMPTY' }
        : scans.length === 1 ? { status: 'READY', file: scans[0]!.file }
            : assembly?.key === key ? assembly.file : { status: 'WORKING', done: 0, total: seriesTotals(scans).pages };

    return {
        scans,
        file,
        /** La clé qui rend le dépôt de cette série rejouable sans doublon. */
        key: seriesKey(scans, seriesId.current),
        add: (scan: SeriesScan) => setScans(previous => [...previous, scan]),
        remove: (id: string) => { drawn.current.delete(id); setScans(previous => removeEntry(previous, id)); },
        /** Le scan est remplacé, à sa place, par les documents issus de son découpage. */
        replace: (id: string, parts: SeriesScan[]) => {
            drawn.current.delete(id);
            setScans(previous => replaceEntry(previous, id, parts));
        },
        move: (index: number, offset: -1 | 1) => setScans(previous => moveEntry(previous, index, offset)),
        /** Une nouvelle série : la liste est vidée et son identifiant change. */
        clear: () => { drawn.current.clear(); seriesId.current = crypto.randomUUID(); setScans([]); setAssembly(null); },
    };
}
