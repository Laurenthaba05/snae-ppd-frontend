/**
 * Assembler des pages numérisées en un seul PDF, sans bibliothèque : chaque page est une image JPEG posée sur toute la page.
 * C'est tout ce qu'il faut pour réunir plusieurs scans en un document. Ici l'écriture du fichier, sans écran ni navigateur.
 */

/** Une page à écrire : l'image JPEG (RGB, 8 bits) et la taille de la page en points (1/72 de pouce). */
export interface PageImage {
    jpeg: Uint8Array;
    /** Largeur et hauteur de l'image, en pixels. */
    width: number;
    height: number;
    /** Taille de la page dans le PDF, en points. */
    pointsWide: number;
    pointsHigh: number;
}

const encoder = new TextEncoder();
const JPEG_START = [0xff, 0xd8];
const HEADER = '%PDF-1.4\n%âãÏÓ\n';

/** Un nombre écrit pour un PDF : deux décimales au plus, jamais d'écriture scientifique. */
const num = (value: number) => String(Math.round(value * 100) / 100);

function check(page: PageImage, index: number) {
    const label = 'La page ' + (index + 1);
    if (page.jpeg.length < 4 || page.jpeg[0] !== JPEG_START[0] || page.jpeg[1] !== JPEG_START[1])
        throw new Error(label + ' n’est pas une image JPEG.');
    for (const value of [page.width, page.height, page.pointsWide, page.pointsHigh])
        if (!Number.isFinite(value) || value <= 0) throw new Error(label + ' n’a pas de taille valide.');
}

/** Écrit les pages dans l'ordre donné. Lève une erreur si la liste est vide ou si une page n'est pas une image JPEG. */
export function assemblePdf(pages: readonly PageImage[]): Uint8Array<ArrayBuffer> {
    if (!pages.length) throw new Error('Aucune page à assembler.');
    pages.forEach(check);
    const parts: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const put = (bytes: Uint8Array) => { parts.push(bytes); length += bytes.length; };
    const text = (value: string) => put(encoder.encode(value));
    const object = (id: number, write: () => void) => {
        offsets[id] = length;
        text(id + ' 0 obj\n');
        write();
        text('\nendobj\n');
    };
    // 1 : catalogue, 2 : liste des pages ; puis, pour la page i : 3 + 3i la page, 4 + 3i son contenu, 5 + 3i son image
    const pageId = (index: number) => 3 + 3 * index;
    text(HEADER);
    object(1, () => text('<< /Type /Catalog /Pages 2 0 R >>'));
    const kids = pages.map((_, index) => pageId(index) + ' 0 R').join(' ');
    object(2, () => text('<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids + '] >>'));
    pages.forEach((page, index) => {
        const id = pageId(index);
        const content = 'q ' + num(page.pointsWide) + ' 0 0 ' + num(page.pointsHigh) + ' 0 0 cm /Im0 Do Q';
        object(id, () => text('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(page.pointsWide) + ' ' + num(page.pointsHigh)
            + '] /Resources << /XObject << /Im0 ' + (id + 2) + ' 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>'));
        object(id + 1, () => text('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'));
        object(id + 2, () => {
            text('<< /Type /XObject /Subtype /Image /Width ' + page.width + ' /Height ' + page.height
                + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + page.jpeg.length + ' >>\nstream\n');
            put(page.jpeg);
            text('\nendstream');
        });
    });
    const count = pageId(pages.length - 1) + 3;
    const table = length;
    text('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (let id = 1; id < count; id++) text(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    text('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + table + '\n%%EOF\n');
    const out = new Uint8Array(new ArrayBuffer(length));
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
}
