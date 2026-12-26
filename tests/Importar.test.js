import test from 'node:test';
import assert from 'node:assert/strict';
import { audioNoNome, ehVideo, lerNome, nomeNoLink, rotulo, situacao, situacaoDaVersao, tamanho, terminou } from '../src/importar/nome.js';

const memoria = new Map();
globalThis.localStorage ??= { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k), key: () => null, length: 0 };
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, location: { hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } };
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, documentElement: { setAttribute() {}, getAttribute() {}, classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {} } }, querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {} }) };
const { Envios, PEDACO } = await import('../src/importar/envios.js');

const ler = (nome) => lerNome(nomeNoLink(`https://example.com/files/${nome}?token=1`));

test('o nome do arquivo preenche o formulário', () => {
    assert.deepEqual(ler('Some.Movie.2008.1080p.BluRay.mkv'), { titulo: 'Some Movie', ano: 2008, episodio: null });
    assert.deepEqual(ler('Dark%20Show%20(2017)%20S01E02%20Name.mp4'), { titulo: 'Dark Show', ano: 2017, episodio: [1, 2] });
    assert.deepEqual(ler('2012.2009.mkv'), { titulo: '2012', ano: 2009, episodio: null });
    assert.equal(ler('Clip_720p.mp4').titulo, 'Clip');
    assert.equal(ler('Filme.Dublado.mkv').titulo, 'Filme');
    assert.equal(ler('download'), null);
    assert.equal(ler('Dark.S01E02'), null);
    assert.equal(nomeNoLink('não é link'), '');
    assert.ok(ehVideo('a.MKV') && !ehVideo('nota.txt') && !ehVideo('.mkv'));
});

test('o áudio vem do nome, depois do título', () => {
    assert.equal(audioNoNome('Tropa.2007.1080p.Dublado.mkv'), 'dubbed');
    assert.equal(audioNoNome('Dark S01E02 LEG.mkv'), 'subtitled');
    assert.equal(audioNoNome('Filme.2010.1080p.WEB-DL.DUAL.5.1.mkv'), 'dual');
    assert.equal(audioNoNome('Dual.2022.1080p.mkv'), null);
    assert.equal(audioNoNome('Constructor.2022.constructor.mkv'), null);
});

test('a fila diz em que pé está cada um', () => {
    const job = { status: 'downloading', downloaded: 50, total: 200, versions: [] };
    assert.deepEqual([situacao(job).texto, situacao(job).cheio], ['Baixando: 25% de 200 B', 0.25]);
    assert.equal(situacao({ ...job, total: null }).texto, 'Baixando: 50 B');
    assert.equal(situacao({ ...job, status: 'failed', error: 'link fora do ar' }).texto, 'Falhou: link fora do ar');
    const envio = { ...job, status: 'uploading' };
    assert.equal(situacao(envio, { estado: 'enviando', enviado: 100 }).texto, 'Enviando: 50% de 200 B');
    assert.equal(situacao(envio).retomavel, false);
    assert.equal(situacao(envio, null, true).retomavel, true);
    const guardando = situacao({ ...envio, downloaded: 200 });
    assert.deepEqual([guardando.texto, guardando.removivel], ['Salvando na biblioteca', false]);
    assert.equal(situacao({ ...job, status: 'novo_estado' }).texto, 'Estado desconhecido');
    assert.equal(situacaoDaVersao(job, { status: 'converting', progress: 0.5 }), 'convertendo, 50%');
    assert.equal(situacaoDaVersao(job, { status: 'skipped', note: 'já é leve' }), 'não foi feita: já é leve');
    assert.ok(terminou({ status: 'done', versions: [] }) && !terminou({ status: 'done', versions: [{ status: 'pending' }] }));
    assert.equal(tamanho(1500000000), '1,4 GB');
    assert.equal(rotulo({ type: 'episode', title: 'Dark', season: 1, episode: 2, audio: 'dubbed' }), 'Dark, T01 E02, dublado');
});

/** Servidor de mentira com um só envio. */
function servidor(tamanhoTotal, { tropecos = [] } = {}) {
    const s = { recebido: 0, chamadas: [] };
    s.enviar = async (metodo, caminho, { corpo } = {}) => {
        s.chamadas.push(metodo);
        const erro = metodo === 'PUT' && tropecos.shift();
        if (erro) throw Object.assign(new Error('x'), erro);
        if (metodo === 'PUT') {
            assert.equal(Number(caminho.split('offset=')[1]), s.recebido);
            assert.ok(corpo.byteLength <= PEDACO);
            s.recebido += corpo.byteLength;
        }
        return { received: s.recebido };
    };
    return s;
}
const arquivo = (size) => ({ size, slice: (a, b) => ({ arrayBuffer: async () => new ArrayBuffer(Math.min(b, size) - a) }) });
const ate = async (cond) => {
    for (let i = 0; i < 400 && !cond(); i++) await new Promise((r) => setTimeout(r, 1));
    assert.ok(cond());
};

test('o arquivo vai em pedaços e passa por uma queda sem recomeçar', async () => {
    const total = PEDACO * 2 + 5;
    const s = servidor(total, { tropecos: [null, { status: 0 }, { status: 502 }] });
    const envios = new Envios({ enviar: s.enviar, esperar: async () => {} });
    envios.adicionar('a', arquivo(total));
    await ate(() => envios.de('a')?.estado === 'enviado');
    assert.equal(s.recebido, total);
    assert.equal(envios.de('a').enviado, total);
});

test('retoma de onde o servidor parou', async () => {
    const s = servidor(100);
    s.recebido = 60;
    const envios = new Envios({ enviar: s.enviar, esperar: async () => {} });
    envios.adicionar('a', arquivo(100));
    await ate(() => envios.de('a')?.estado === 'enviado');
    assert.deepEqual(s.chamadas, ['GET', 'PUT']);
});

test('sem espaço, espera e dá a vez; cancelado, some', async () => {
    let liberar = false;
    const enviar = async (metodo, caminho) => {
        if (caminho.startsWith('uploads/a') && !liberar) throw Object.assign(new Error('x'), { status: 507 });
        return { received: metodo === 'PUT' ? 10 : 0 };
    };
    const envios = new Envios({ enviar, esperar: () => new Promise((r) => setTimeout(r, 2)), pausa: 1 });
    envios.adicionar('a', arquivo(10));
    envios.adicionar('b', arquivo(10));
    await ate(() => envios.de('b')?.estado === 'enviado');
    assert.notEqual(envios.de('a').estado, 'enviado');
    liberar = true;
    await ate(() => envios.de('a').estado === 'enviado');
    envios.esquecer('a');
    assert.equal(envios.de('a'), null);
});
