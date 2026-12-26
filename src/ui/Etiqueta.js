/**
 * Etiqueta do início: a cena à esquerda e, à direita, a etiqueta âmbar com o que
 * está em andamento. Passar por "Continuar assistindo" troca o filme dela.
 *
 * Oferece à HomePage o que ela usava do carrossel antigo: `_items`, `render()`,
 * `init()`, `destroy()` e `_stopAutoScroll()`.
 */

import { api } from '../api/index.js';
import { eventBus } from '../core/EventBus.js';
import { router } from '../core/Router.js';
import { focusManager } from './FocusManager.js';
import { fita } from './Fita.js';
import { escapeHtml } from '../utils/Utils.js';
import { duracao } from '../utils/Duracao.js';
import { quickPlayItem } from '../utils/QuickPlay.js';

import '../styles/etiqueta.css';

/** Espera antes de trocar, para não piscar enquanto a pessoa corre a fileira. */
const ESPERA_TROCA = 180;

/**
 * Valores escritos à mão na etiqueta.
 * @param {Object} item
 * @returns {Array<[string, string]>}
 */
export function dadosDaEtiqueta(item) {
    const dados = [];
    if (item.Type === 'Episode' && item.ParentIndexNumber != null && item.IndexNumber != null) {
        dados.push(['Episódio', `T${item.ParentIndexNumber} E${item.IndexNumber}`]);
    } else if (item.ProductionYear) {
        dados.push(['Ano', String(item.ProductionYear)]);
    }
    if (item.RunTimeTicks) {
        dados.push(['Duração', duracao(item.RunTimeTicks)]);
        const posicao = item.UserData?.PlaybackPositionTicks || 0;
        if (posicao > 0) dados.push(['Faltam', duracao(item.RunTimeTicks - posicao)]);
    }
    return dados;
}

/**
 * Cena de fundo: a imagem larga do título e, sem ela, a capa.
 * @param {Object} item
 * @returns {string}
 */
function cena(item) {
    const url = (id, tipo, tag) =>
        `${api.serverUrl}/Items/${id}/Images/${tipo}?maxWidth=1280&quality=85&tag=${encodeURIComponent(tag)}`;
    if (item.BackdropImageTags?.length) return url(item.Id, 'Backdrop/0', item.BackdropImageTags[0]);
    if (item.ParentBackdropImageTags?.length) {
        return url(item.ParentBackdropItemId, 'Backdrop/0', item.ParentBackdropImageTags[0]);
    }
    if (item.ImageTags?.Primary) return url(item.Id, 'Primary', item.ImageTags.Primary);
    return '';
}

export default class Etiqueta {
    /**
     * @param {{items: Object[]}} opcoes - O primeiro item é o que aparece.
     */
    constructor({ items }) {
        this._items = items;
        this._atual = items[0];
        this._el = null;
        this._espera = null;
    }

    render() {
        return `<section class="etiqueta" id="etiqueta">${this._conteudo(this._atual)}</section>`;
    }

    _conteudo(item) {
        const imagem = cena(item);
        const andamento = (item.UserData?.PlaybackPositionTicks || 0) > 0;
        const titulo = item.SeriesName || item.Name || '';
        const dados = dadosDaEtiqueta(item)
            .map(([nome, valor]) => `<div><dt>${nome}</dt><dd>${escapeHtml(valor)}</dd></div>`)
            .join('');
        const botao = (acao, texto) =>
            `<button type="button" class="etq-botao focusable" data-acao="${acao}" tabindex="0">${texto}</button>`;
        return `
            <div class="etq-cena">
                ${imagem ? `<img src="${escapeHtml(imagem)}" alt="" decoding="async">` : ''}
                ${fita(item.Genres?.[0])}
            </div>
            <div class="etq-papel">
                <h1>${escapeHtml(titulo)}</h1>
                <dl>${dados}</dl>
                <div class="etq-botoes">
                    ${botao('assistir', andamento ? 'Continuar' : 'Assistir')}
                    ${andamento ? botao('rebobinar', 'Rebobinar') : ''}
                    ${botao('ficha', 'Ver ficha')}
                </div>
            </div>`;
    }

    init(el) {
        this._el = el;
        if (!el) return;
        el.addEventListener('click', (e) => {
            const acao = e.target.closest('[data-acao]')?.dataset.acao;
            if (acao) this._agir(acao);
        });
        this._aoFocar = (alvo) => this._acompanhar(alvo);
        eventBus.on('focus:changed', this._aoFocar);
        // No mouse não há foco por teclado: passar por cima da capa faz o mesmo papel
        this._aoPassar = (e) => this._acompanhar(e.target.closest?.('.media-card'));
        this._fileiras = document.getElementById('home-rows');
        this._fileiras?.addEventListener('mouseover', this._aoPassar, { passive: true });

        const anterior = focusManager.getSectionConfig('home-hero');
        focusManager.register('home-hero', el.parentElement, {
            orientation: 'horizontal',
            selector: '.etq-botao',
            defaultFocusSelector: '.etq-botao',
            leaveDown: anterior?.leaveDown,
            leaveLeft: 'sidebar'
        });
    }

    _agir(acao) {
        const item = this._atual;
        if (acao === 'assistir') quickPlayItem(item.Id);
        else if (acao === 'ficha') router.navigate(`/details/${item.Id}`);
        else {
            eventBus.emit('player:play', { item, resume: false, backdropUrl: cena(item), fromBrowse: true });
        }
    }

    /** Troca o filme quando a capa em foco é de "Continuar assistindo". */
    _acompanhar(alvo) {
        clearTimeout(this._espera);
        const id = alvo?.dataset?.itemId;
        if (!id || !alvo.closest('section[data-row-id="resume"]')) return;
        const item = this._items.find((i) => i.Id === id);
        if (!item || item === this._atual) return;
        this._espera = setTimeout(() => this._mostrar(item), ESPERA_TROCA);
    }

    _mostrar(item) {
        if (!this._el) return;
        this._atual = item;
        this._el.innerHTML = this._conteudo(item);
        this._el.classList.remove('etq-nova');
        void this._el.offsetWidth; // reinicia a animação de entrada
        this._el.classList.add('etq-nova');
    }

    /** O carrossel tinha rotação automática; a etiqueta não. */
    _stopAutoScroll() {}

    destroy() {
        clearTimeout(this._espera);
        if (this._aoFocar) eventBus.off('focus:changed', this._aoFocar);
        this._fileiras?.removeEventListener('mouseover', this._aoPassar);
        this._el = null;
        focusManager.unregister('home-hero');
    }
}
