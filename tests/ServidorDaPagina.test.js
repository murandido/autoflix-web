import test from 'node:test';
import assert from 'node:assert/strict';

const memoria = new Map();
globalThis.localStorage ??= { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k), key: () => null, length: 0 };
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { hash: '', href: 'https://filmes.exemplo/', origin: 'https://filmes.exemplo', pathname: '/', protocol: 'https:' } };
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, documentElement: { setAttribute() {}, getAttribute() {}, classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {} } }, querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {} }) };

const { auth } = await import('../src/api/AuthManager.js');

const detectar = async (t, resposta) => {
    const pedidos = t.mock.method(globalThis, 'fetch', async (url) => {
        if (resposta instanceof Error) throw resposta;
        assert.equal(url, 'https://filmes.exemplo/System/Info/Public');
        return resposta;
    });
    auth._servidorDaPagina = null;
    await auth._detectarServidorDaPagina();
    return pedidos.mock.callCount();
};

test('na raiz, usa o Jellyfin que responde no mesmo endereço', async (t) => {
    await detectar(t, { ok: true, json: async () => ({ Id: 'abc', Version: '12.4.0' }) });
    assert.equal(auth.getSavedServerUrl(), 'https://filmes.exemplo');
});

test('sem Jellyfin no endereço, a tela de entrada pergunta', async (t) => {
    const html = {
        ok: true,
        json: async () => {
            throw new SyntaxError('html');
        }
    };
    for (const resposta of [new TypeError('fora do ar'), { ok: false }, html]) {
        await detectar(t, resposta);
        assert.equal(auth.getSavedServerUrl(), null);
        t.mock.restoreAll();
    }
});

test('com um servidor salvo, nem pergunta', async (t) => {
    t.mock.method(auth, 'getSavedServerUrl', () => 'https://outro.exemplo');
    assert.equal(await detectar(t, { ok: false }), 0);
});
