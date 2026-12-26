/**
 * Sinopses e biografias chegam do servidor com um pouco de HTML. Mantém só a
 * formatação simples e transforma todo o resto em texto, para nenhum plugin de
 * metadados conseguir rodar código na página.
 *
 * @param {string} texto
 * @returns {string} HTML seguro
 */
export function textoRico(texto) {
    if (!texto) return '';
    const semLinks = String(texto)
        .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<\/?(?!(?:br|p|b|i|em|strong)\b)[a-z][^>]*>/gi, '');
    return semLinks
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/&lt;(\/?)(br|p|b|i|em|strong)\b.*?&gt;/gi, (_, barra, tag) => `<${barra}${tag.toLowerCase()}>`)
        .replace(/&amp;(#\d+|#x[\da-f]+|\w+);/gi, '&$1;');
}
