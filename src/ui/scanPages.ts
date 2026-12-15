import type { PageImage } from '../core/pdfAssemble';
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
            const page = await pdf.getPage(number);
            const natural = page.getViewport({ scale: 1 });
            const longest = Math.max(natural.width, natural.height);
            const viewport = page.getViewport({ scale: Math.min(dpi / POINTS_PER_INCH, MAX_SIDE / longest) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await page.render({ canvas, viewport, background: '#ffffff' }).promise;
            const jpeg = new Uint8Array(await (await toJpeg(canvas)).arrayBuffer());
            images.push({ jpeg, width: canvas.width, height: canvas.height, pointsWide: natural.width, pointsHigh: natural.height });
            canvas.width = canvas.height = 0;
            page.cleanup();
            onPage(number);
        }
        return images;
    } finally {
        void task.destroy().catch(() => { /* rien à libérer de plus */ });
    }
}
