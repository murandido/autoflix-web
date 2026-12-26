/** Loader do webpack: tira do movi-player o `@import` da fonte Inter no Google Fonts. */
module.exports = function semFonteExterna(codigo) {
    const limpo = codigo.replace(/@import url\('https:\/\/fonts\.googleapis\.com[^']*'\);/g, '');
    if (this.resourcePath.endsWith('element.slim.js') && limpo === codigo) {
        this.emitError(new Error('movi-player mudou: a fonte externa não foi encontrada para remover'));
    }
    return limpo;
};
