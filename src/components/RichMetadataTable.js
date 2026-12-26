import { escapeHtml } from '../utils/Utils.js';
import { fita } from '../ui/Fita.js';

/** Linhas da tabela de dados da ficha. */
export class RichMetadataTable {
    /**
     * Linha com valores clicáveis. Gêneros viram fitas.
     * @param {string} rotulo
     * @param {string} tipo - Para onde o clique leva (genres, directors, writers, studios, tags)
     * @param {Array<Object|string>} itens
     * @returns {string}
     */
    static createChipRow(rotulo, tipo, itens) {
        if (!itens?.length) return '';
        const valores = itens
            .map((item) => {
                const nome = typeof item === 'string' ? item : item.Name || '';
                const miolo = tipo === 'genres' ? fita(nome) : escapeHtml(nome);
                return `<button type="button" class="meta-chip" tabindex="0" data-id="${escapeHtml(item.Id || '')}" data-type="${tipo}" data-name="${escapeHtml(nome)}">${miolo}</button>`;
            })
            .join('');
        return `<div class="rich-meta-row"><div class="meta-label">${rotulo}</div><div class="meta-value-list">${valores}</div></div>`;
    }

    /**
     * Linha só de texto.
     * @param {string} rotulo
     * @param {string} valor - HTML já escapado
     * @returns {string}
     */
    static createTextRow(rotulo, valor) {
        if (!valor) return '';
        return `<div class="rich-meta-row"><div class="meta-label">${rotulo}</div><div class="meta-value-text">${valor}</div></div>`;
    }
}
