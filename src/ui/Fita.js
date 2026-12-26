/**
 * Fita crepe com o nome do gênero escrito à mão.
 *
 * As pontas rasgadas e a inclinação saem do próprio nome: o mesmo gênero tem
 * sempre a mesma fita, em qualquer tela.
 */

import { escapeHtml } from '../utils/Utils.js';

const NEUTRA = '#d9d6c8';

/** Nomes em português e em inglês, porque o servidor pode guardar qualquer um. */
const CORES = {
    animação: '#6fb1dc',
    animation: '#6fb1dc',
    comédia: '#e79bbd',
    comedy: '#e79bbd',
    ficção: '#74bf8e',
    'ficção científica': '#74bf8e',
    'science fiction': '#74bf8e',
    'sci-fi': '#74bf8e',
    fantasia: '#ae9be0',
    fantasy: '#ae9be0',
    terror: '#e2735f',
    horror: '#e2735f'
};

/**
 * @param {string} genero
 * @returns {string}
 */
export function corDaFita(genero) {
    return CORES[String(genero).toLowerCase()] || NEUTRA;
}

/**
 * @param {string} genero
 * @returns {string} HTML da fita; vazio sem gênero
 */
export function fita(genero) {
    if (!genero) return '';
    let semente = 7;
    for (const letra of genero) semente = (semente * 31 + letra.charCodeAt(0)) >>> 0;
    const sorteio = () => {
        semente = (Math.imul(semente, 1103515245) + 12345) >>> 0;
        return ((semente >>> 8) % 1000) / 1000;
    };

    const esquerda = [];
    const direita = [];
    for (let i = 0; i <= 9; i++) {
        const y = Math.round((100 * i) / 9);
        esquerda.push(`${(sorteio() * 9).toFixed(1)}px ${y}%`);
        direita.unshift(`calc(100% - ${(sorteio() * 9).toFixed(1)}px) ${y}%`);
    }
    const lado = genero.charCodeAt(0) % 2 ? 1 : -1;
    const giro = (lado * (1 + sorteio() * 1.5)).toFixed(2);
    const recorte = esquerda.concat(direita).join(',');
    return `<span class="fita" style="background:${corDaFita(genero)};transform:rotate(${giro}deg);clip-path:polygon(${recorte})">${escapeHtml(genero)}</span>`;
}
