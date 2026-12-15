import test from 'node:test';
import assert from 'node:assert/strict';
import {
    captureScannerLink, peekScannerLink, forgetScannerLink, SCANNER_LINK_KEY, SCANNER_LINK_LIFETIME_MS,
} from '../.test-build/scannerLink.js';

// Le lien automatique du connecteur : le code est lu, retiré de l'adresse, gardé cinq minutes au plus, et ne sert qu'une fois.

const CODE = 'A'.repeat(43);
const memory = () => {
    const data = new Map();
    return {
        getItem: key => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value),
        removeItem: key => void data.delete(key), data,
    };
};
const page = (hash, storage = memory()) => {
    const replaced = [];
    return {
        replaced, storage,
        win: {
            location: { hash, pathname: '/app/scanners', search: '?x=1' },
            history: { replaceState: (...args) => replaced.push(args) }, sessionStorage: storage,
        },
    };
};

test('Le code derrière le # est mis de côté et retiré de l’adresse', () => {
    const { win, replaced, storage } = page('#scanner-code=' + CODE);
    assert.equal(captureScannerLink(win, 1000), true);
    assert.deepEqual(replaced, [[null, '', '/app/scanners?x=1']], 'l’adresse n’a plus de #, le reste est gardé');
    assert.deepEqual(peekScannerLink(storage, 1000), { code: CODE, address: null });
});

test('Le lien du connecteur porte aussi son adresse : elle est lue, encodée ou non, et retirée de l’adresse de la page', () => {
    for (const written of ['http%3A%2F%2F127.0.0.1%3A8766', 'http://127.0.0.1:8766']) {
        const { win, replaced, storage } = page('#scanner-code=' + CODE + '&scanner-address=' + written);
        assert.equal(captureScannerLink(win, 1000), true);
        assert.deepEqual(replaced, [[null, '', '/app/scanners?x=1']], 'ni le code ni l’adresse ne restent dans la barre d’adresse');
        assert.deepEqual(peekScannerLink(storage, 1000), { code: CODE, address: 'http://127.0.0.1:8766' });
    }
    const secure = page('#scanner-code=' + CODE + '&scanner-address=' + encodeURIComponent('https://127.0.0.1:9001'));
    captureScannerLink(secure.win, 1000);
    assert.deepEqual(peekScannerLink(secure.storage, 1000), { code: CODE, address: 'https://127.0.0.1:9001' });
});

test('Une adresse qui ne vise pas ce poste est ignorée : le code est gardé, l’écran garde son adresse habituelle', () => {
    for (const address of ['http://evil.example:8765', 'http://localhost:8765', 'http://127.0.0.1', 'http://127.0.0.1:80', 'http://127.0.0.1:123456',
        'http://127.0.0.1:8765/chemin', 'http://127.0.0.1:8765?x=1', 'http://user@127.0.0.1:8765', 'http://127.0.0.1.evil.example:8765',
        'ftp://127.0.0.1:8765', 'javascript:alert(1)', '127.0.0.1:8765', '', ' http://127.0.0.1:8765']) {
        const { win, storage } = page('#scanner-code=' + CODE + '&scanner-address=' + encodeURIComponent(address));
        assert.equal(captureScannerLink(win, 1000), true, address);
        assert.deepEqual(peekScannerLink(storage, 1000), { code: CODE, address: null }, address);
    }
});

test('Une adresse seule, sans code valable, ne sert à rien : rien n’est gardé', () => {
    const { win, replaced, storage } = page('#scanner-code=court&scanner-address=' + encodeURIComponent('http://127.0.0.1:8766'));
    assert.equal(captureScannerLink(win, 1000), false);
    assert.equal(replaced.length, 1);
    assert.equal(storage.data.size, 0);
});

test('Un lien gardé par la version précédente, sans adresse, reste lisible', () => {
    const storage = memory();
    storage.setItem(SCANNER_LINK_KEY, JSON.stringify({ code: CODE, at: 500 }));
    assert.deepEqual(peekScannerLink(storage, 1000), { code: CODE, address: null });
    storage.setItem(SCANNER_LINK_KEY, JSON.stringify({ code: CODE, address: 'http://evil.example:8765', at: 500 }));
    assert.deepEqual(peekScannerLink(storage, 1000), { code: CODE, address: null }, 'une adresse abîmée dans le stockage est ignorée');
});

test('Une adresse qui n’est pas ce lien n’est pas touchée', () => {
    for (const hash of ['', '#section-2', '#scanner=' + CODE]) {
        const { win, replaced, storage } = page(hash);
        assert.equal(captureScannerLink(win, 1000), false);
        assert.deepEqual(replaced, []);
        assert.equal(storage.data.size, 0);
    }
});

test('Un code qui n’a pas la bonne forme est retiré de l’adresse mais jamais gardé', () => {
    for (const code of ['court', 'A'.repeat(39), 'A'.repeat(101), 'A'.repeat(40) + '%20x', 'A'.repeat(40) + '<script>', '']) {
        const { win, replaced, storage } = page('#scanner-code=' + code);
        assert.equal(captureScannerLink(win, 1000), false, code);
        assert.equal(replaced.length, 1, 'le code mal formé ne reste pas dans l’adresse');
        assert.equal(storage.data.size, 0);
    }
});

test('Le code attend cinq minutes au plus, puis il est oublié', () => {
    const { win, storage } = page('#scanner-code=' + CODE);
    captureScannerLink(win, 10_000);
    assert.equal(peekScannerLink(storage, 10_000 + SCANNER_LINK_LIFETIME_MS - 1)?.code, CODE);
    assert.equal(peekScannerLink(storage, 10_000 + SCANNER_LINK_LIFETIME_MS), null);
    assert.equal(storage.data.has(SCANNER_LINK_KEY), false, 'un code périmé est effacé');
});

test('Il ne sert qu’une fois : une fois oublié, il n’est plus rendu', () => {
    const { win, storage } = page('#scanner-code=' + CODE);
    captureScannerLink(win, 0);
    assert.equal(peekScannerLink(storage, 1)?.code, CODE);
    assert.equal(peekScannerLink(storage, 2)?.code, CODE, 'lire ne l’efface pas : la page peut être reconstruite avant la connexion');
    forgetScannerLink(storage);
    assert.equal(peekScannerLink(storage, 3), null);
});

test('Un contenu abîmé, d’une autre forme ou daté du futur est ignoré et effacé', () => {
    for (const saved of ['pas du json', '{}', JSON.stringify({ code: 12, at: 0 }), JSON.stringify({ code: 'court', at: 0 }),
        JSON.stringify({ code: CODE, at: 'hier' }), JSON.stringify({ code: CODE, at: 99_999 })]) {
        const storage = memory();
        storage.setItem(SCANNER_LINK_KEY, saved);
        assert.equal(peekScannerLink(storage, 1000), null, saved);
        assert.equal(storage.data.size, 0);
    }
});

test('Un stockage qui refuse d’écrire ne fait pas échouer la page', () => {
    const { win } = page('#scanner-code=' + CODE);
    win.sessionStorage = { getItem: () => null, removeItem: () => undefined, setItem: () => { throw new Error('quota'); } };
    assert.equal(captureScannerLink(win, 0), false);
});
