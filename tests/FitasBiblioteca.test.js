import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// A página inteira depende do navegador; aqui rodam só os métodos das fitas.
const fonte = readFileSync('./src/pages/LibraryPage.js', 'utf8');
const metodo = (nome) => {
    const inicio = fonte.indexOf(`    ${nome}(`);
    assert.ok(inicio > 0, nome);
    return fonte.slice(inicio, fonte.indexOf('\n    }\n', inicio) + 6);
};
const Pagina = new Function(`return class { ${metodo('_temFitas')} ${metodo('_filtrarPorFita')} }`)();

function pagina(tipo = 'movies', extra = {}) {
    const p = new Pagina();
    p.cargas = 0;
    p.state = { viewType: 'Items', libraryInfo: { CollectionType: tipo }, filters: {}, startIndex: 0, ...extra };
    p.params = {};
    p._isSubView = () => false;
    p._marcarFita = p._updateControlsVisibility = () => {};
    p._loadItems = () => p.cargas++;
    return p;
}

test('fitas só na aba principal de Filmes e Séries', () => {
    assert.equal(pagina('movies')._temFitas(), true);
    assert.equal(pagina('tvshows')._temFitas(), true);
    assert.equal(pagina('music')._temFitas(), false);
    assert.equal(pagina('movies', { viewType: 'Favorites' })._temFitas(), false);
});

test('a fita troca o gênero, volta à primeira página e mantém os outros filtros', () => {
    const p = pagina('movies', { filters: { IsUnplayed: true }, startIndex: 100 });
    p.params.page = '3';
    p._filtrarPorFita('Terror');
    assert.deepEqual(p.state.filters, { IsUnplayed: true, Genres: 'Terror' });
    assert.equal(p.state.startIndex, 0);
    assert.equal(p.params.page, undefined);
    p._filtrarPorFita('');
    assert.deepEqual(p.state.filters, { IsUnplayed: true });
    assert.equal(p.cargas, 2);
});

test('apertar a fita já ativa não recarrega', () => {
    const p = pagina('movies', { filters: { Genres: 'Terror' } });
    p._filtrarPorFita('Terror');
    assert.equal(p.cargas, 0);
});
