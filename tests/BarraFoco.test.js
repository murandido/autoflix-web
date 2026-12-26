import test from 'node:test';
import assert from 'node:assert/strict';

const memoria = new Map();
globalThis.localStorage ??= { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k), key: () => null, length: 0 };
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } };
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, documentElement: { setAttribute() {}, getAttribute() {}, classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {} } }, querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {} }) };

const { default: Sidebar } = await import('../src/components/Sidebar.js');
const { focusManager } = await import('../src/ui/FocusManager.js');
const { layoutManager } = await import('../src/ui/LayoutManager.js');

/** @returns {{limpou: boolean, foiParaPagina: boolean}} */
function devolver(t, { noItem = true, paginaTemFoco = true, livrariasAbertas = false } = {}) {
    const item = {};
    let focado = noItem ? item : {};
    const r = { limpou: false, foiParaPagina: false };
    t.mock.method(layoutManager, 'isModernCollapsedSidebarLayout', () => true);
    t.mock.method(focusManager, 'isTrapped', () => false);
    t.mock.method(focusManager, 'getFocused', () => focado);
    t.mock.method(focusManager, 'clearFocus', () => {
        r.limpou = true;
        focado = null;
    });
    Sidebar.prototype._devolverFoco.call({
        el: { contains: (e) => e === item },
        floatingLibrariesOpen: livrariasAbertas,
        _irParaPagina: () => {
            r.foiParaPagina = true;
            if (paginaTemFoco) focado = {};
        }
    });
    return r;
}

test('ao sair da barra, o foco volta para a página e ela fecha', (t) => {
    assert.deepEqual(devolver(t), { limpou: false, foiParaPagina: true });
});

test('numa página sem nada para focar, a barra não fica presa aberta', (t) => {
    assert.deepEqual(devolver(t, { paginaTemFoco: false }), { limpou: true, foiParaPagina: true });
});

test('não mexe no foco que já está na página nem com as bibliotecas abertas', (t) => {
    const nada = { limpou: false, foiParaPagina: false };
    assert.deepEqual(devolver(t, { noItem: false }), nada);
    assert.deepEqual(devolver(t, { livrariasAbertas: true }), nada);
});
