/**
 * Cliente do serviço de importação do servidor (`/autoflix/*`, ver ../../server/api).
 *
 * Não passa por `api.request`: um erro daqui não deve abrir a tela "sem conexão" nem
 * encerrar a sessão, e os pedaços de arquivo vão como bytes, não como JSON.
 */

import { api } from '../api/index.js';
import { state } from '../core/StateManager.js';
import { customHeaders } from '../utils/CustomHeaders.js';

export class ErroDoServico extends Error {
    constructor(mensagem, status = 0, dados = null) {
        // O servidor escreve em minúsculas; aqui a mensagem aparece sozinha
        super(mensagem.charAt(0).toUpperCase() + mensagem.slice(1));
        this.status = status;
        this.dados = dados;
    }
}

/** Endereço e identificação de agora; um envio longo guarda os seus. */
export const sessaoAtual = () => ({ servidor: api.serverUrl, autorizacao: api.getAuthHeader() });

export async function pedir(metodo, caminho, { corpo, sessao = sessaoAtual(), prazo = 20000, sinal } = {}) {
    const url = `${sessao.servidor}/autoflix/${caminho}`;
    const bytes = corpo instanceof ArrayBuffer;
    const headers = { ...customHeaders.getHeadersForUrl(url, sessao.servidor), Authorization: sessao.autorizacao };
    if (corpo !== undefined) headers['Content-Type'] = bytes ? 'application/octet-stream' : 'application/json';

    const corte = new AbortController();
    const parar = () => corte.abort();
    const relogio = setTimeout(parar, prazo);
    if (sinal?.aborted) parar();
    sinal?.addEventListener('abort', parar);
    try {
        const resposta = await fetch(url, {
            method: metodo,
            headers,
            body: corpo === undefined || bytes ? corpo : JSON.stringify(corpo),
            signal: corte.signal,
            cache: 'no-store'
        });
        const texto = await resposta.text();
        let dados = null;
        try {
            dados = texto ? JSON.parse(texto) : null;
        } catch {
            // Quem respondeu não foi o serviço: um proxy, ou o próprio Jellyfin
        }
        if (!resposta.ok) {
            throw new ErroDoServico(dados?.error || `O servidor respondeu ${resposta.status}`, resposta.status, dados);
        }
        return dados;
    } catch (e) {
        if (e instanceof ErroDoServico) throw e;
        throw new ErroDoServico('O servidor não respondeu');
    } finally {
        clearTimeout(relogio);
        sinal?.removeEventListener('abort', parar);
    }
}

export const importacoes = {
    async listar() {
        try {
            const lista = await pedir('GET', 'imports');
            if (!Array.isArray(lista)) throw new ErroDoServico('', 404);
            return lista;
        } catch (e) {
            // Sem o serviço na frente, quem responde é o Jellyfin
            if (e.status === 404) throw new ErroDoServico('Este servidor não tem o serviço de importação', 404);
            throw e;
        }
    },
    /** O servidor baixa o link direto para a biblioteca. */
    adicionar: (url, media, versions) => pedir('POST', 'imports', { corpo: { url, media, versions } }),
    /** Anuncia um arquivo que este navegador vai mandar. */
    async anunciar(arquivo, media, versions) {
        try {
            const corpo = { name: arquivo.name, size: arquivo.size, media, versions };
            return await pedir('POST', 'uploads', { corpo });
        } catch (e) {
            // Um servidor mais antigo só baixa de links
            if (e.status !== 404) throw e;
            throw new ErroDoServico('Este servidor ainda não recebe arquivos, só links', 404);
        }
    },
    medir: (url) => pedir('POST', 'estimate', { corpo: { url }, prazo: 40000 }),
    remover: (id) => pedir('DELETE', `imports/${encodeURIComponent(id)}`)
};

/** Só administradores importam, e só onde o serviço existe. */
export async function podeImportar() {
    try {
        const usuario = state.get('user:data');
        const admin =
            usuario?.Policy?.IsAdministrator ??
            (await api.getCurrentUser({ silent: true, suppressOfflineEvent: true }))?.Policy?.IsAdministrator;
        if (!admin) return false;
        const url = `${api.serverUrl}/autoflix/health`;
        const resposta = await fetch(url, { headers: { ...customHeaders.getHeadersForUrl(url, api.serverUrl) } });
        return resposta.ok && (await resposta.text()).trim() === 'ok';
    } catch {
        return false;
    }
}
