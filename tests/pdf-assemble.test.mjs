import test from 'node:test';
import assert from 'node:assert/strict';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { assemblePdf } from '../.test-build/pdfAssemble.js';

// Assembler des scans en un seul PDF : un fichier valide que pdf.js relit page par page, dans l'ordre, à la bonne taille.

const solid = (color, width, height) => {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext('2d');
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    return new Uint8Array(canvas.toBuffer('image/jpeg', 90));
};
const page = (color, width, height, pointsWide, pointsHigh) =>
    ({ jpeg: solid(color, width, height), width, height, pointsWide, pointsHigh });
const text = bytes => new TextDecoder('latin1').decode(bytes);

test('Le fichier est un PDF complet : en-tête, fin, et une table de références qui pointe sur chaque objet', () => {
    const bytes = assemblePdf([page('#cc0000', 20, 30, 200, 300), page('#0000cc', 20, 30, 200, 300)]);
    const source = text(bytes);
    assert.ok(source.startsWith('%PDF-1.4'));
    assert.ok(source.trimEnd().endsWith('%%EOF'));
    const table = Number(/startxref\n(\d+)\n/.exec(source)[1]);
    assert.ok(source.slice(table).startsWith('xref\n0 9\n'));
    const entries = [...source.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map(match => Number(match[1]));
    assert.equal(entries.length, 8);
    entries.forEach((offset, index) => assert.ok(source.slice(offset).startsWith((index + 1) + ' 0 obj\n'), 'objet ' + (index + 1)));
});

test('pdf.js relit les trois pages dans l’ordre, à leur taille, avec leur couleur', async () => {
    const colors = [[220, 0, 0], [0, 200, 0], [0, 0, 220]];
    const bytes = assemblePdf([
        page('rgb(220,0,0)', 60, 90, 595, 842), page('rgb(0,200,0)', 90, 60, 842, 595), page('rgb(0,0,220)', 60, 90, 300, 400.5),
    ]);
    const task = getDocument({ data: bytes, stopAtErrors: true });
    try {
        const pdf = await task.promise;
        assert.equal(pdf.numPages, 3);
        const sizes = [[595, 842], [842, 595], [300, 400.5]];
        for (let number = 1; number <= 3; number++) {
            const current = await pdf.getPage(number);
            const viewport = current.getViewport({ scale: 1 });
            assert.deepEqual([viewport.width, viewport.height], sizes[number - 1]);
            const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
            await current.render({ canvas, viewport }).promise;
            const middle = canvas.getContext('2d').getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
            colors[number - 1].forEach((expected, channel) => assert.ok(Math.abs(middle[channel] - expected) < 25, 'page ' + number));
        }
    } finally { await task.destroy(); }
});

test('Une liste vide, une page qui n’est pas une image JPEG ou une taille absurde sont refusées en clair', () => {
    assert.throws(() => assemblePdf([]), /Aucune page/);
    const small = () => page('#000', 4, 4, 100, 100);
    assert.throws(() => assemblePdf([{ ...small(), jpeg: new Uint8Array([1, 2, 3, 4, 5]) }]), /La page 1 n’est pas une image JPEG/);
    assert.throws(() => assemblePdf([small(), { ...small(), pointsWide: 0 }]), /La page 2 n’a pas de taille valide/);
});
