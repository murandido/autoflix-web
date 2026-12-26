/**
 * Build do cliente web.
 *
 * Um alvo só: navegadores atuais, sem transpilação. A saída vai para dist/web com
 * caminhos relativos, então funciona na raiz do domínio ou em qualquer subcaminho.
 */

const path = require('path');
const fs = require('fs');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');

const { version } = require('./package.json');

const outputPath = path.resolve(__dirname, 'dist/web');

// ----------------------------------------------------------------------------
// Traduções
// ----------------------------------------------------------------------------
// Cada idioma vira um vetor de textos na ordem das chaves do en-us; as chaves vão
// embutidas no bundle (__I18N_KEYS__). Texto igual ao inglês sai vazio, e o
// i18n.js recorre ao inglês.

const english = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'src/locales/en-us.json'), 'utf8'));
const localeKeys = Object.keys(english).filter((key) => !key.startsWith('_'));

function compactLocale(content, file) {
    if (!file.endsWith('.json')) return content;
    const isEnglish = file.endsWith('en-us.json');
    const texts = JSON.parse(content.toString('utf8'));
    return JSON.stringify(
        localeKeys.map((key) => (!isEnglish && texts[key] === english[key] ? '' : (texts[key] ?? '')))
    );
}

// ----------------------------------------------------------------------------
// Arquivos copiados sem passar pelo bundle
// ----------------------------------------------------------------------------

const octopus = 'node_modules/@jellyfin/libass-wasm/dist/js';

const copied = [
    { from: 'assets/logo.svg', to: 'assets/logo.svg' },
    { from: 'assets/icon-180.png', to: 'assets/icon-180.png' },
    { from: 'src/assets', to: 'assets', noErrorOnMissing: true },
    { from: 'src/locales', to: 'locales', transform: compactLocale },
    { from: 'src/locales/en-us.json', to: 'locales/_keys.json', transform: () => JSON.stringify(localeKeys) },
    // Workers de legenda (PGS e ASS) e o demuxer do player alternativo
    { from: 'node_modules/libpgs/dist/libpgs.worker.js', to: 'js/libpgs.worker.js' },
    { from: `${octopus}/subtitles-octopus-worker.js`, to: 'js/subtitles-octopus-worker.js' },
    { from: `${octopus}/subtitles-octopus-worker.wasm`, to: 'js/subtitles-octopus-worker.wasm' },
    { from: `${octopus}/default.woff2`, to: 'assets/fonts/default.woff2' },
    { from: 'node_modules/movi-player/dist/movi.wasm', to: 'wasm/movi.wasm' }
];

module.exports = {
    name: 'web',
    mode: 'production',
    performance: { hints: false },
    entry: './src/index.js',
    output: {
        path: outputPath,
        filename: 'js/[name].js',
        // Sem publicPath: o webpack resolve sozinho os caminhos relativos do CSS
        clean: true
    },
    devServer: {
        static: { directory: outputPath },
        compress: true,
        port: 8081,
        hot: true
    },
    optimization: {
        splitChunks: { chunks: 'all', maxSize: 250000 },
        minimizer: [
            new TerserPlugin({
                extractComments: false,
                terserOptions: { compress: { passes: 2 }, format: { comments: false } }
            }),
            new CssMinimizerPlugin({
                minimizerOptions: {
                    preset: [
                        'default',
                        {
                            discardComments: { removeAll: true },
                            // O CSS depende da ordem das declarações; nada de juntar ou reordenar regras
                            mergeRules: false,
                            mergeLonghand: false,
                            discardOverridden: false,
                            discardDuplicates: false,
                            calc: false,
                            colormin: false,
                            minifySelectors: false,
                            reduceInitial: false,
                            zindex: false
                        }
                    ]
                }
            })
        ]
    },
    module: {
        rules: [
            { test: /\.css$/, use: [MiniCssExtractPlugin.loader, 'css-loader'] },
            {
                test: /\.(woff|woff2|eot|ttf|otf)$/i,
                type: 'asset/resource',
                generator: { filename: 'assets/fonts/[name][ext]' }
            },
            // O movi-player busca uma fonte no Google ao abrir; aqui nada sai do servidor
            {
                test: /movi-player[\\/]dist[\\/].*\.js$/,
                loader: path.resolve(__dirname, 'scripts/sem-fonte-externa.cjs')
            },
            { test: /\.wasm$/, type: 'asset/resource', generator: { emit: false } }
        ]
    },
    plugins: [
        new MiniCssExtractPlugin({ filename: 'css/[name].css' }),
        new HtmlWebpackPlugin({
            filename: 'index.html',
            template: 'src/index.html',
            inject: 'body',
            scriptLoading: 'blocking'
        }),
        new CopyWebpackPlugin({ patterns: copied }),
        new webpack.DefinePlugin({
            __APP_VERSION__: JSON.stringify(version),
            __I18N_KEYS__: JSON.stringify(localeKeys)
        })
    ]
};
