/**
 * Envio de arquivos deste aparelho para o servidor, um por vez e em pedaços. Continua
 * ao trocar de tela; o que já chegou fica no servidor, então uma queda não recomeça nada.
 */

import { eventBus } from '../core/EventBus.js';
import { pedir, sessaoAtual } from './servico.js';

/** O máximo que o servidor aceita de uma vez. */
export const PEDACO = 8 * 1024 * 1024;
const PACIENCIA = 5;

export class Envios {
    constructor({ enviar = pedir, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), pausa = 2000 } = {}) {
        this._pedir = enviar;
        this._esperar = esperar;
        this._pausa = pausa;
        this._todos = new Map();
        this._rodando = false;
        this._aoSair = (e) => {
            e.preventDefault();
            e.returnValue = '';
        };
    }

    /** @returns {{estado: 'fila'|'enviando'|'espera'|'enviado', enviado: number, motivo?: string}|null} */
    de(id) {
        return this._todos.get(id) || null;
    }

    adicionar(id, arquivo) {
        const novo = { arquivo, estado: 'fila', enviado: 0, sessao: sessaoAtual(), corte: new AbortController() };
        this._todos.set(id, novo);
        this._mudou();
        this._rodar();
    }

    /** Para de enviar; tirar da fila do servidor é com quem chamou. */
    esquecer(id) {
        this._todos.get(id)?.corte.abort();
        this._todos.delete(id);
        this._mudou();
    }

    _mudou() {
        const pendente = [...this._todos.values()].some((e) => e.estado !== 'enviado');
        // Fechar a aba interrompe o envio, então o navegador pergunta antes
        if (typeof window !== 'undefined') {
            window[pendente ? 'addEventListener' : 'removeEventListener']('beforeunload', this._aoSair);
        }
        eventBus.emit('envios:mudou');
    }

    _marcar(envio, estado, motivo) {
        envio.estado = estado;
        if (estado === 'enviado') envio.arquivo = null;
        envio.motivo = motivo;
        this._mudou();
    }

    async _rodar() {
        if (this._rodando) return;
        this._rodando = true;
        try {
            for (;;) {
                const todos = [...this._todos];
                const [id, envio] =
                    todos.find(([, e]) => e.estado === 'fila') || todos.find(([, e]) => e.estado === 'espera') || [];
                if (!envio) return;
                // Os que esperam só tentam de novo depois de um tempo e quando não há outro na frente
                if (envio.estado === 'espera') {
                    await this._esperar(this._pausa * 5);
                    if (envio.corte.signal.aborted || [...this._todos.values()].some((e) => e.estado === 'fila')) {
                        continue;
                    }
                }
                this._marcar(envio, 'enviando');
                const [estado, motivo] = await this._mandar(id, envio);
                if (envio.corte.signal.aborted) continue;
                if (estado === 'sumiu') this.esquecer(id);
                else this._marcar(envio, estado, motivo);
            }
        } finally {
            this._rodando = false;
        }
    }

    async _mandar(id, envio) {
        const { arquivo, sessao, corte } = envio;
        const caminho = `uploads/${encodeURIComponent(id)}`;
        let falhas = 0;
        // Onde o servidor está: perguntado no começo e depois de qualquer tropeço
        let em = null;
        while (!corte.signal.aborted) {
            try {
                let resposta;
                if (em === null) resposta = await this._pedir('GET', caminho, { sessao, sinal: corte.signal });
                else {
                    let corpo;
                    try {
                        corpo = await arquivo.slice(em, em + PEDACO).arrayBuffer();
                    } catch {
                        return ['espera', 'o arquivo mudou ou não está mais lá'];
                    }
                    const opcoes = { corpo, sessao, prazo: 300000, sinal: corte.signal };
                    resposta = await this._pedir('PUT', `${caminho}?offset=${em}`, opcoes);
                    falhas = 0;
                }
                if (typeof resposta?.received !== 'number') throw new Error('resposta inesperada');
                em = resposta.received;
            } catch (e) {
                if (corte.signal.aborted) break;
                if (e.status === 404) return ['sumiu'];
                if (e.status === 507) return ['espera', 'sem espaço no servidor agora'];
                if (e.status === 401 || e.status === 403) return ['espera', 'o servidor não aceitou esta conta'];
                if (e.status === 409) {
                    // Um conflito diz onde o servidor está; sem isso, ele já tem o arquivo inteiro
                    if (typeof e.dados?.received !== 'number') return ['enviado'];
                    em = e.dados.received;
                } else if (e.status >= 400 && e.status < 500) return ['espera', e.message];
                else em = null;
                if (++falhas > PACIENCIA) return ['espera', 'o servidor não respondeu'];
                await this._esperar(this._pausa);
                continue;
            }
            envio.enviado = Math.min(em, arquivo.size);
            this._mudou();
            if (em >= arquivo.size) return ['enviado'];
        }
        return ['sumiu'];
    }
}

export const envios = new Envios();
