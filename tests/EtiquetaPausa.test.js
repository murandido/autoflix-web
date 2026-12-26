import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, documentElement: { getAttribute: () => null }, createElement: () => ({ canPlayType: () => '' }) };
const { nomeDaLegenda, tituloDaPausa } = await import('../src/player/osd/EtiquetaPausa.js');

test('legenda aparece pelo idioma, com o título como reserva', () => {
    assert.equal(nomeDaLegenda(null), 'Nenhuma');
    assert.equal(nomeDaLegenda({ Language: 'por' }), 'Português');
    assert.equal(nomeDaLegenda({ Language: 'und', Title: 'Forçada' }), 'Forçada');
    assert.equal(nomeDaLegenda({ Language: '??', DisplayTitle: 'SRT' }), 'SRT');
    assert.equal(nomeDaLegenda({}), 'Ligada');
});

test('episódio leva o nome da série no título', () => {
    assert.deepEqual(tituloDaPausa({ Name: 'Sintel' }), { titulo: 'Sintel', linha: '' });
    assert.deepEqual(tituloDaPausa({ Name: 'Piloto', SeriesName: 'Série', ParentIndexNumber: 1, IndexNumber: 0 }), {
        titulo: 'Série',
        linha: 'T1 E0, Piloto'
    });
});
