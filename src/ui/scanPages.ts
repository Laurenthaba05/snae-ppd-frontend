import { grayFromRgba } from '../core/barcodeImage';
import { readCodes } from '../core/barcodeReader';
import { isBlank, type CodeLevel, type PageFacts } from '../core/documentSplit';
import { assemblePdf, type PageImage } from '../core/pdfAssemble';
import { nativeReader, zxingReader } from './codeReading';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/*
 * Lire un scan page par page dans le navigateur : en compter les pages, ou les dessiner en images JPEG pour les assembler.
 * pdf.js n'est chargé qu'au moment où l'on en a besoin : l'écran du scanner reste léger tant qu'on n'assemble rien.
 */

const assets = import.meta.env.BASE_URL + 'pdfjs/';
const MAX_SIDE = 4200;
const JPEG_QUALITY = 0.88;
const POINTS_PER_INCH = 72;

async function open(blob: Blob) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const data = await blob.arrayBuffer();
    // seules les pages sont dessinées : ni script, ni formulaire, ni lien du document
    return pdfjs.getDocument({ data, enableXfa: false, stopAtErrors: true,
        cMapUrl: assets + 'cmaps/', standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/' });
}

/** Le nombre de pages du PDF ; lève une erreur claire si le fichier ne peut pas être lu. */
export async function countPages(blob: Blob): Promise<number> {
    const task = await open(blob);
    try {
        return (await task.promise).numPages;
    } catch {
        throw new Error('Ce scan ne peut pas être lu : le PDF est peut-être endommagé. Refaites-le.');
    } finally {
        void task.destroy().catch(() => { /* rien à libérer de plus */ });
    }
}

const toJpeg = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Une page n’a pas pu être convertie en image.')),
        'image/jpeg', JPEG_QUALITY));

type PdfDocument = Awaited<Awaited<ReturnType<typeof open>>['promise']>;
type PdfPage = Awaited<ReturnType<PdfDocument['getPage']>>;

/** Dessine une page du PDF en image JPEG à la résolution du scan (`dpi`), sans dépasser `MAX_SIDE` pixels. */
async function drawPage(page: PdfPage, dpi: number): Promise<PageImage> {
    const natural = page.getViewport({ scale: 1 });
    const longest = Math.max(natural.width, natural.height);
    const viewport = page.getViewport({ scale: Math.min(dpi / POINTS_PER_INCH, MAX_SIDE / longest) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    try {
        await page.render({ canvas, viewport, background: '#ffffff' }).promise;
        const jpeg = new Uint8Array(await (await toJpeg(canvas)).arrayBuffer());
        return { jpeg, width: canvas.width, height: canvas.height, pointsWide: natural.width, pointsHigh: natural.height };
    } finally {
        canvas.width = canvas.height = 0;
        page.cleanup();
    }
}

/**
 * Dessine chaque page du PDF en image JPEG à la résolution du scan. `onPage` dit combien de pages sont faites ; `signal` arrête le travail
 * entre deux pages.
 */
export async function renderPages(
    blob: Blob, dpi: number, onPage: (done: number) => void, signal: AbortSignal,
): Promise<PageImage[]> {
    const task = await open(blob);
    try {
        const pdf = await task.promise;
        const images: PageImage[] = [];
        for (let number = 1; number <= pdf.numPages; number++) {
            signal.throwIfAborted();
            images.push(await drawPage(await pdf.getPage(number), dpi));
            onPage(number);
        }
        return images;
    } finally {
        void task.destroy().catch(() => { /* rien à libérer de plus */ });
    }
}

/** Ce que l'analyse d'une page rapporte : ce qu'on y a vu, et une vignette pour que la personne la reconnaisse. */
export interface AnalyzedPage extends PageFacts {
    /** Une petite image JPEG, en adresse `data:`. */
    thumbnail: string;
}

/** La résolution de l'analyse : assez fine pour lire un code-barres imprimé, assez légère pour passer cent pages en quelques secondes. */
const ANALYSIS_DPI = 150;
const ANALYSIS_MAX_SIDE = 2000;
const THUMBNAIL_WIDTH = 110;

/** Les lecteurs de codes : aucun, le lecteur de SNAE (QR, Code 128) seul, ou tous (formats usuels des étiquettes du commerce). */
async function readersFor(level: CodeLevel) {
    if (level === 'NONE') return null;
    const extra: Array<NonNullable<Awaited<ReturnType<typeof nativeReader>>> | ReturnType<typeof zxingReader>> = [];
    if (level === 'ALL') {
        const native = await nativeReader();
        if (native) extra.push(native);
        extra.push(zxingReader());
    }
    return extra;
}

/**
 * Regarde chaque page du scan : est-elle blanche, quels codes porte-t-elle ? Rien ne quitte le navigateur. `level` dit quels codes
 * chercher (aucun, ceux de SNAE, tous) : la lecture de tous les formats est plus longue. `onPage` dit combien de pages sont vues.
 */
export async function analyzePages(
    blob: Blob, level: CodeLevel, onPage: (done: number) => void, signal: AbortSignal,
): Promise<AnalyzedPage[]> {
    const task = await open(blob);
    try {
        const pdf = await task.promise;
        const readers = await readersFor(level);
        const pages: AnalyzedPage[] = [];
        for (let number = 1; number <= pdf.numPages; number++) {
            signal.throwIfAborted();
            const page = await pdf.getPage(number);
            const natural = page.getViewport({ scale: 1 });
            const longest = Math.max(natural.width, natural.height);
            const viewport = page.getViewport({ scale: Math.min(ANALYSIS_DPI / POINTS_PER_INCH, ANALYSIS_MAX_SIDE / longest) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            try {
                await page.render({ canvas, viewport, background: '#ffffff' }).promise;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                if (!context) throw new Error('Le navigateur ne permet pas d’analyser les pages.');
                const gray = grayFromRgba(canvas.width, canvas.height, context.getImageData(0, 0, canvas.width, canvas.height).data);
                const codes = readers ? (await readCodes(gray, readers)).map(hit => hit.text) : [];
                const small = document.createElement('canvas');
                small.width = THUMBNAIL_WIDTH;
                small.height = Math.max(1, Math.round(canvas.height * THUMBNAIL_WIDTH / canvas.width));
                small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
                pages.push({ number, blank: isBlank(gray), codes, thumbnail: small.toDataURL('image/jpeg', 0.6) });
            } finally {
                canvas.width = canvas.height = 0;
                page.cleanup();
            }
            onPage(number);
        }
        return pages;
    } finally {
        void task.destroy().catch(() => { /* rien à libérer de plus */ });
    }
}

/**
 * Découpe le scan : un PDF par document, fait des pages indiquées (rang à partir de 1, dans l'ordre du scan). Seules les pages gardées
 * sont dessinées, une à la fois ; chaque document est écrit dès sa dernière page, ses images sont alors libérées
 * (pas cent pages en mémoire).
 * `onPage` dit combien de pages gardées sont faites.
 */
export async function splitPages(
    blob: Blob, dpi: number, documents: readonly (readonly number[])[], onPage: (done: number) => void, signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>[]> {
    const owner = new Map<number, number>();
    documents.forEach((pages, index) => pages.forEach(page => owner.set(page, index)));
    const task = await open(blob);
    try {
        const pdf = await task.promise;
        const files: Uint8Array<ArrayBuffer>[] = [];
        let waiting: PageImage[] = [];
        let done = 0;
        for (let number = 1; number <= pdf.numPages; number++) {
            const index = owner.get(number);
            if (index === undefined) continue;
            signal.throwIfAborted();
            waiting.push(await drawPage(await pdf.getPage(number), dpi));
            done++;
            if (number === documents[index]![documents[index]!.length - 1]) {
                files[index] = assemblePdf(waiting);
                waiting = [];
            }
            onPage(done);
        }
        if (files.length !== documents.length) throw new Error('Le scan n’a pas toutes les pages du découpage : il a peut-être changé.');
        return files;
    } finally {
        void task.destroy().catch(() => { /* rien à libérer de plus */ });
    }
}
