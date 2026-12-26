/**
 * O que o nome de um arquivo ou link diz do vídeo, e como a fila aparece em texto.
 * Segue as mesmas regras do app de desktop (../desktop/src/backend/imports.rs).
 */

export const EXTENSOES = ['mkv', 'mp4', 'm4v', 'webm', 'avi', 'mov', 'ts', 'm2ts'];

export const AUDIOS = [
    ['dubbed', 'Dublado'],
    ['subtitled', 'Legendado'],
    ['dual', 'Dual áudio']
];

export const VERSOES = [
    ['720p', '720p', 'Para internet lenta ou celular'],
    ['1080p', '1080p leve', 'Mesma resolução, arquivo bem menor']
];

const FIM_DO_TITULO = new Set(
    (
        '480p 720p 720 1080p 1080 2160p 2160 4k bluray webrip web-dl hdtv x264 x265 h264 h265 hevc ' +
        'dublado dublada legendado legendada'
    ).split(' ')
);

const PALAVRA_DO_AUDIO = {
    dublado: 'dubbed',
    dublada: 'dubbed',
    dub: 'dubbed',
    dubbed: 'dubbed',
    legendado: 'subtitled',
    legendada: 'subtitled',
    leg: 'subtitled',
    subbed: 'subtitled',
    dual: 'dual'
};

/** @param {string} nome */
export function ehVideo(nome) {
    const ponto = nome.lastIndexOf('.');
    return ponto > 0 && EXTENSOES.includes(nome.slice(ponto + 1).toLowerCase());
}

/**
 * Lê "Um.Filme.2008.1080p.mkv" ou "Serie.S01E02.mkv".
 * @param {string} nome
 * @returns {{titulo: string, ano: number|null, episodio: [number, number]|null}|null}
 */
export function lerNome(nome) {
    // Um link ainda sendo digitado não diz nada
    if (!nome || !ehVideo(nome)) return null;
    const palavras = [];
    let ano = null;
    let episodio = null;
    for (const palavra of nome.slice(0, nome.lastIndexOf('.')).split(/[\s._()[\]]+/)) {
        if (!palavra) continue;
        const numeros = /^s(\d+)e(\d+)$/i.exec(palavra);
        if (numeros) {
            episodio = [Number(numeros[1]), Number(numeros[2])];
            break;
        }
        // O título pode começar com um número que parece ano ("2012", "1917")
        if (palavras.length) {
            if (/^(19|20)\d\d$/.test(palavra)) {
                ano = Number(palavra);
                continue;
            }
            if (ano || FIM_DO_TITULO.has(palavra.toLowerCase())) break;
        }
        palavras.push(palavra);
    }
    const titulo = palavras.join(' ').replace(/^[- ]+|[- ]+$/g, '');
    return titulo ? { titulo, ano, episodio } : null;
}

/** O nome do arquivo no fim de um link. */
export function nomeNoLink(link) {
    try {
        return decodeURIComponent(new URL(link.trim()).pathname.split('/').pop());
    } catch {
        return '';
    }
}

const palavrasDe = (texto) =>
    texto
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);

/** Dublado, legendado ou dual, quando o nome diz; só depois do título, que pode ser "Dual". */
export function audioNoNome(nome) {
    const doTitulo = palavrasDe(lerNome(nome)?.titulo || '').length;
    const achada = palavrasDe(nome)
        .slice(doTitulo)
        .find((p) => Object.hasOwn(PALAVRA_DO_AUDIO, p));
    return achada ? PALAVRA_DO_AUDIO[achada] : null;
}

/** 1500000000 vira "1,4 GB". */
export function tamanho(bytes) {
    let n = Number(bytes) || 0;
    let i = 0;
    while (n >= 1024 && i < 4) {
        n /= 1024;
        i++;
    }
    const casas = i > 0 && n < 100 ? 1 : 0;
    return `${n.toLocaleString('pt-BR', { maximumFractionDigits: casas })} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`;
}

const dois = (n) => String(n).padStart(2, '0');
export const codigoDoEpisodio = (temporada, episodio) => `T${dois(temporada)} E${dois(episodio)}`;

/** Como a pessoa reconhece o que está na fila. */
export function rotulo(media) {
    const audio = AUDIOS.find(([id]) => id === media.audio)?.[1];
    const nome =
        media.type === 'episode'
            ? `${media.title}, ${codigoDoEpisodio(media.season, media.episode)}`
            : media.year
              ? `${media.title} (${media.year})`
              : media.title;
    return audio ? `${nome}, ${audio.toLowerCase()}` : nome;
}

const ACABOU = new Set(['done', 'failed', 'cancelled']);
const VERSAO_ACABOU = new Set(['done', 'skipped', 'failed', 'cancelled']);

/** O original chegou e nenhuma versão menor falta. */
export const terminou = (job) =>
    ACABOU.has(job.status) && (job.versions || []).every((v) => VERSAO_ACABOU.has(v.status));

/**
 * @param {Object} job - Importação como o servidor manda
 * @param {{estado: string, enviado: number, motivo?: string}|null} envio - O envio deste navegador
 * @param {boolean} parado - Vem de outro aparelho e não anda há um tempo
 * @returns {{texto: string, cheio: number, falhou: boolean, removivel: boolean, retomavel: boolean}}
 */
export function situacao(job, envio = null, parado = false) {
    const recebido = Math.max(job.downloaded || 0, envio?.enviado || 0);
    const parte = job.total ? Math.min(1, recebido / job.total) : null;
    const chegou = job.status === 'uploading' && parte === 1;
    const saida = {
        texto: '',
        cheio: 0,
        falhou: job.status === 'failed',
        removivel: job.status !== 'processing' && !chegou,
        retomavel: false
    };
    const andando = (nome) => {
        saida.cheio = parte || 0;
        saida.texto =
            parte === null
                ? `${nome}: ${tamanho(recebido)}`
                : `${nome}: ${Math.floor(parte * 100)}% de ${tamanho(job.total)}`;
    };
    const comErro = (nome) => (job.error ? `${nome}: ${job.error}` : nome);

    if (chegou || job.status === 'processing') {
        saida.texto = 'Salvando na biblioteca';
        saida.cheio = 1;
    } else if (job.status === 'downloading') andando('Baixando');
    else if (job.status === 'uploading') {
        if (envio?.estado === 'espera') {
            saida.cheio = parte || 0;
            saida.texto = `Em espera: ${envio.motivo}`;
        } else if (envio?.estado === 'fila') {
            saida.cheio = parte || 0;
            saida.texto = 'Na fila para enviar';
        } else if (envio) andando('Enviando');
        else if (parado) {
            andando('Envio parado');
            saida.retomavel = true;
        } else andando('Enviando de outro aparelho');
    } else if (job.status === 'done') saida.texto = `Na biblioteca, ${tamanho(recebido)}`;
    else {
        const nomes = {
            queued: 'Na fila',
            waiting_space: 'Aguardando espaço em disco',
            failed: 'Falhou',
            cancelled: 'Cancelado'
        };
        saida.texto = comErro(nomes[job.status] || 'Estado desconhecido');
    }
    return saida;
}

/** A linha de uma versão menor, embaixo da barra. */
export function situacaoDaVersao(job, versao) {
    const porcento = Math.floor((versao.progress || 0) * 100);
    const esperaPc = job.prefer_pc && !versao.server_only && job.status === 'done';
    const textos = {
        pending: esperaPc
            ? 'esperando um PC'
            : versao.estimate
              ? `na fila, até ${tamanho(versao.estimate)}`
              : 'na fila',
        waiting_space: 'esperando espaço em disco',
        converting: versao.on_pc ? `convertendo num PC, ${porcento}%` : `convertendo, ${porcento}%`,
        done: versao.size ? `pronta, ${tamanho(versao.size)}` : 'pronta',
        skipped: 'não foi feita',
        failed: 'falhou',
        cancelled: 'cancelada'
    };
    const texto = textos[versao.status] || 'estado desconhecido';
    return versao.note ? `${texto}: ${versao.note}` : texto;
}
