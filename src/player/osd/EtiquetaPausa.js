/**
 * Etiqueta colada na tela quando o filme é pausado: título, quanto falta, a que
 * horas termina e a legenda em uso.
 */

import { i18n } from '../../utils/i18n.js';
import { timeManager } from '../../utils/TimeManager.js';
import { duracao } from '../../utils/Duracao.js';

const TICKS_POR_MS = 10000;

/**
 * Nome curto da legenda: o idioma e, sem ele, o título da faixa.
 * @param {Object} [faixa]
 * @returns {string}
 */
export function nomeDaLegenda(faixa) {
    if (!faixa) return 'Nenhuma';
    const codigo = faixa.Language;
    if (codigo && codigo !== 'und') {
        try {
            const nome = new Intl.DisplayNames(['pt-BR'], { type: 'language', fallback: 'none' }).of(codigo);
            if (nome) return nome.charAt(0).toUpperCase() + nome.slice(1);
        } catch {
            // código fora do padrão: usa o título
        }
    }
    return faixa.Title || faixa.DisplayTitle || 'Ligada';
}

/**
 * @param {Object} [item]
 * @returns {{titulo: string, linha: string}}
 */
export function tituloDaPausa(item) {
    if (!item?.SeriesName) return { titulo: item?.Name || '', linha: '' };
    const numero = [
        item.ParentIndexNumber != null && `T${item.ParentIndexNumber}`,
        item.IndexNumber != null && `E${item.IndexNumber}`
    ]
        .filter(Boolean)
        .join(' ');
    return { titulo: item.SeriesName, linha: [numero, item.Name].filter(Boolean).join(', ') };
}

export default class EtiquetaPausa {
    constructor() {
        this.el = document.createElement('section');
        this.el.className = 'etiqueta-pausa';
        this.el.setAttribute('aria-label', 'Pausado');
        this.el.innerHTML = `
            <h1></h1>
            <p></p>
            <dl>
                <div><dt>Faltam</dt><dd></dd></div>
                <div><dt>Termina às</dt><dd></dd></div>
                <div><dt>Legendas</dt><dd></dd></div>
            </dl>`;
        this._titulo = this.el.querySelector('h1');
        this._linha = this.el.querySelector('p');
        this._valores = this.el.querySelectorAll('dd');
    }

    /**
     * @param {{item: Object, posicao: number, total: number, legenda?: Object}} dados
     */
    atualizar({ item, posicao, total, legenda }) {
        const { titulo, linha } = tituloDaPausa(item);
        const restante = Math.max(0, total - posicao);
        const fim = new Date(timeManager.now().getTime() + restante / TICKS_POR_MS);
        this._escrever(this._titulo, titulo);
        this._escrever(this._linha, linha);
        const valores = [duracao(restante), i18n.formatLocalTime(fim), nomeDaLegenda(legenda)];
        valores.forEach((valor, i) => this._escrever(this._valores[i], valor));
    }

    /** Chamado a cada meio segundo: só toca na página se o texto mudou. */
    _escrever(el, texto) {
        if (el.textContent !== texto) el.textContent = texto;
    }
}
