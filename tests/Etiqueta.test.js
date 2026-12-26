import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
    load(url, contexto, proximo) {
        return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : proximo(url, contexto);
    }
});
const guardado = new Map();
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.localStorage = {
    getItem: (k) => guardado.get(k) ?? null,
    setItem: (k, v) => guardado.set(k, v),
    removeItem: (k) => guardado.delete(k)
};
const no = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, appendChild() {}, canPlayType: () => '', addEventListener() {} });
globalThis.document = { ...no(), documentElement: no(), body: no(), head: no(), createElement: no, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };

const { default: Etiqueta, dadosDaEtiqueta } = await import('../src/ui/Etiqueta.js');
const { duracao } = await import('../src/utils/Duracao.js');
const { fita, corDaFita } = await import('../src/ui/Fita.js');
const MIN = 600000000;

test('duração por extenso curto', () => {
    assert.equal(duracao(4 * MIN), '4 min');
    assert.equal(duracao(60 * MIN), '1h');
    assert.equal(duracao(125 * MIN), '2h05');
});

test('"Faltam" só aparece no que já começou', () => {
    const filme = { Type: 'Movie', ProductionYear: 2017, RunTimeTicks: 100 * MIN };
    assert.deepEqual(dadosDaEtiqueta(filme), [['Ano', '2017'], ['Duração', '1h40']]);
    filme.UserData = { PlaybackPositionTicks: 30 * MIN };
    assert.deepEqual(dadosDaEtiqueta(filme)[2], ['Faltam', '1h10']);
});

test('episódio mostra temporada e número', () => {
    const ep = { Type: 'Episode', ParentIndexNumber: 2, IndexNumber: 3, ProductionYear: 2020 };
    assert.deepEqual(dadosDaEtiqueta(ep), [['Episódio', 'T2 E3']]);
});

test('sem nada em andamento não oferece rebobinar, e escapa o título', () => {
    const html = new Etiqueta({ items: [{ Id: '1', Name: '<b>X</b>', Genres: ['Terror'] }] }).render();
    assert.ok(html.includes('Assistir') && !html.includes('Rebobinar'));
    assert.ok(html.includes('&lt;b&gt;') && !html.includes('<b>X'));
});

test('a fita de um gênero é sempre a mesma', () => {
    assert.equal(fita('Terror'), fita('Terror'));
    assert.equal(corDaFita('Horror'), corDaFita('terror'));
    assert.equal(corDaFita('Documentário'), '#d9d6c8');
    assert.equal(fita(''), '');
});
