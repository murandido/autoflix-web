/**
 * Importar: formulário à esquerda, fila à direita (../../../desktop/DESIGN.md).
 * O servidor baixa de um link, ou recebe arquivos deste aparelho.
 */

import '../styles/importar.css';

import Page from './Page.js';
import { eventBus } from '../core/EventBus.js';
import { focusManager } from '../ui/FocusManager.js';
import { toast } from '../ui/Toast.js';
import { escapeHtml } from '../utils/Utils.js';
import { i18n } from '../utils/i18n.js';
import { envios } from '../importar/envios.js';
import { importacoes } from '../importar/servico.js';
import {
    AUDIOS,
    EXTENSOES,
    VERSOES,
    audioNoNome,
    codigoDoEpisodio,
    ehVideo,
    lerNome,
    nomeNoLink,
    rotulo,
    situacao,
    situacaoDaVersao,
    tamanho,
    terminou
} from '../importar/nome.js';

/** Sem andar por este tempo, o envio de outro aparelho é dado como parado. */
const PARADO = 20000;

const X_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const campo = (nome, texto, extra = '') => `
    <label class="imp-campo imp-campo-${nome}">${texto}
        <input name="${nome}" class="imp-entrada" autocomplete="off" autocapitalize="off" spellcheck="false" ${extra}>
    </label>`;

const opcoes = (grupo, lista) =>
    lista
        .map(
            ([id, texto]) =>
                `<button type="button" class="imp-opcao" data-${grupo}="${id}" aria-pressed="false">${texto}</button>`
        )
        .join('');

export default class ImportarPage extends Page {
    constructor() {
        super();
        this.title = i18n.t('Import');
        this._tipo = 'movie';
        /** @type {File|null} */
        this._arquivo = null;
        /** Vários episódios escolhidos de uma vez. */
        this._episodios = [];
        this._audio = null;
        this._audioEscolhido = false;
        this._versoes = new Set();
        this._medida = null;
        this._tituloLido = '';
        this._jobs = null;
        this._linhas = new Map();
        /** Quanto cada envio de fora tinha e desde quando não anda. */
        this._andamento = new Map();
        this._mandando = false;
    }

    render() {
        const aceita = ['video/*', ...EXTENSOES.map((e) => `.${e}`)].join(',');
        return `
            <div class="page importar-page">
                <main class="page-content">
                    <h1 class="imp-titulo">${escapeHtml(i18n.t('Import'))}</h1>
                    <div class="imp-colunas">
                        <form class="imp-form" id="imp-form" novalidate>
                            <div class="imp-opcoes imp-tipos" role="group" aria-label="O que importar">
                                ${opcoes('tipo', [
                                    ['movie', 'Filme'],
                                    ['episode', 'Episódio']
                                ])}
                            </div>
                            <div class="imp-origem">
                                ${campo('link', 'Link do vídeo', 'type="url" inputmode="url" placeholder="https://"')}
                                <button type="button" class="imp-botao" data-acao="escolher">Escolher arquivos</button>
                            </div>
                            <div class="imp-escolhidos" hidden></div>
                            <div class="imp-dupla">
                                ${campo('titulo', 'Título', 'type="text"')}
                                ${campo('ano', 'Ano', 'type="text" inputmode="numeric" maxlength="4"')}
                            </div>
                            <div class="imp-numeros" hidden>
                                ${campo('temporada', 'Temporada', 'type="text" inputmode="numeric" maxlength="4"')}
                                ${campo('episodio', 'Episódio', 'type="text" inputmode="numeric" maxlength="4"')}
                            </div>
                            <div class="imp-grupo" role="group" aria-labelledby="imp-audio">
                                <p id="imp-audio">Áudio</p>
                                <div class="imp-opcoes">${opcoes('audio', AUDIOS)}</div>
                                <p class="imp-nota" data-nota="audio"></p>
                            </div>
                            <div class="imp-grupo" role="group" aria-labelledby="imp-menor">
                                <p id="imp-menor">Guardar também em qualidade menor</p>
                                <div class="imp-versoes">
                                    ${VERSOES.map(
                                        ([id, nome, para]) => `
                                        <button type="button" class="imp-versao" data-versao="${id}" aria-pressed="false">
                                            <span class="imp-marca" aria-hidden="true"></span>
                                            <span><b>${nome}</b><span class="imp-detalhe">${para}</span></span>
                                        </button>`
                                    ).join('')}
                                </div>
                            </div>
                            <p class="imp-aviso" role="alert" hidden></p>
                            <button type="submit" class="imp-botao imp-enviar">Importar filme</button>
                            <input type="file" class="imp-seletor" multiple accept="${aceita}" tabindex="-1" hidden>
                            <input type="file" class="imp-retomar" accept="${aceita}" tabindex="-1" hidden>
                        </form>
                        <section class="imp-fila" id="imp-fila" aria-label="Fila">
                            <p class="imp-aviso" data-aviso-fila hidden></p>
                            <div data-grupo="andando"><h2>Em andamento</h2>
                                <p class="imp-vazio">Carregando…</p><div class="imp-lista"></div></div>
                            <div data-grupo="prontos" hidden><h2>Prontos</h2><div class="imp-lista"></div></div>
                        </section>
                    </div>
                </main>
            </div>`;
    }

    async onInit() {
        this._form = this.$('#imp-form');
        this._ligar();
        this.registerFocusSection('importar-form', this._form, {
            orientation: 'grid',
            leaveLeft: 'sidebar',
            leaveRight: 'importar-fila',
            leaveDown: 'importar-fila'
        });
        this.registerFocusSection('importar-fila', this.$('#imp-fila'), {
            orientation: 'grid',
            leaveLeft: 'importar-form',
            leaveUp: 'importar-form'
        });
        this._mostrarForm();
        this.setActiveSection('importar-form', false);
        focusManager.focusElement(this._campo('link'), { skipScroll: true });
        // No celular, focar o campo abriria o teclado por cima da tela
        if (window.matchMedia('(pointer: fine)').matches) this._campo('link').focus({ preventScroll: true });
        this.markReady();
        this._acompanhar();
    }

    onDestroyed() {
        this._fim = true;
        clearTimeout(this._relogio);
        clearTimeout(this._esperaMedida);
        eventBus.off('envios:mudou', this._aoEnviar);
        eventBus.off('focus:changed', this._aoFocar);
    }

    _campo(nome) {
        return this._form.elements[nome];
    }

    _texto(nome) {
        return this._campo(nome).value.trim();
    }

    _ligar() {
        const form = this._form;
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this._importar();
        });
        form.addEventListener('input', (e) => {
            this._avisar('');
            if (e.target.name === 'link') this._lerOrigem();
        });
        // As setas saem do campo quando o cursor já está na ponta
        form.addEventListener('keydown', (e) => {
            const alvo = e.target;
            if (!alvo.classList.contains('imp-entrada') || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
            const { selectionStart: a, selectionEnd: b, value } = alvo;
            const ponta = a === null || a === b;
            if (e.key === 'ArrowLeft' && ponta && !a) eventBus.emit('key:left', e);
            if (e.key === 'ArrowRight' && ponta && (a === null || a === value.length)) eventBus.emit('key:right', e);
        });
        form.addEventListener('click', (e) => {
            const botao = e.target.closest('button');
            if (!botao) return;
            const { tipo, audio, versao, acao } = botao.dataset;
            if (tipo) this._tipo = tipo;
            else if (audio) {
                this._audio = this._audio === audio ? null : audio;
                this._audioEscolhido = true;
            } else if (versao) {
                if (!this._versoes.delete(versao)) this._versoes.add(versao);
                this._medir();
            } else if (acao === 'escolher') return this.$('.imp-seletor').click();
            else if (acao === 'limpar') this._soltarArquivos();
            else return;
            this._avisar('');
            this._mostrarForm();
        });
        this.$('.imp-seletor').addEventListener('change', (e) => {
            this._pegar([...e.target.files]);
            e.target.value = '';
        });
        this.$('.imp-retomar').addEventListener('change', (e) => {
            const [arquivo] = e.target.files;
            e.target.value = '';
            if (arquivo) this._retomar(arquivo);
        });

        this.el.addEventListener('dragover', (e) => {
            if (!e.dataTransfer?.types.includes('Files')) return;
            e.preventDefault();
            this.el.classList.add('imp-soltar');
        });
        this.el.addEventListener('dragleave', (e) => {
            if (!this.el.contains(e.relatedTarget)) this.el.classList.remove('imp-soltar');
        });
        this.el.addEventListener('drop', (e) => {
            this.el.classList.remove('imp-soltar');
            if (!e.dataTransfer?.files.length) return;
            e.preventDefault();
            this._pegar([...e.dataTransfer.files]);
        });

        this.$('#imp-fila').addEventListener('click', (e) => {
            const botao = e.target.closest('button[data-job]');
            if (!botao) return;
            if (botao.dataset.acao === 'retomar') {
                this._retomando = botao.dataset.job;
                this.$('.imp-retomar').click();
            } else this._remover(botao.dataset.job);
        });

        this._aoEnviar = () => this._mostrarFila();
        eventBus.on('envios:mudou', this._aoEnviar);
        // Chegando a um campo pelas setas, já dá para escrever
        this._aoFocar = (el) => {
            const campoDaqui = el?.classList?.contains('imp-entrada') && this.el?.contains(el);
            if (campoDaqui && document.activeElement !== el) el.focus({ preventScroll: true });
        };
        eventBus.on('focus:changed', this._aoFocar);
    }

    // ── Formulário ──────────────────────────────────────────────────────

    _avisar(texto) {
        const aviso = this.$('#imp-form > .imp-aviso');
        aviso.textContent = texto;
        aviso.hidden = !texto;
        if (texto) requestAnimationFrame(() => aviso.scrollIntoView({ block: 'nearest' }));
    }

    _mostrarForm() {
        const varios = this._episodios.length;
        const episodio = this._tipo === 'episode' || varios > 0;
        const marcar = (seletor, ligado) =>
            this.$$(seletor).forEach((b) => b.setAttribute('aria-pressed', String(ligado(b.dataset))));
        marcar('[data-tipo]', (d) => d.tipo === this._tipo);
        marcar('[data-audio]', (d) => d.audio === this._audio);
        marcar('[data-versao]', (d) => this._versoes.has(d.versao));

        this.$('.imp-tipos').hidden = varios > 0;
        this.$('.imp-origem').hidden = Boolean(this._arquivo) || varios > 0;
        this.$('.imp-numeros').hidden = !episodio || varios > 0;

        const escolhidos = this.$('.imp-escolhidos');
        const chave = [this._arquivo?.name, ...this._episodios.map((e) => e.arquivo.name)].join('/');
        escolhidos.hidden = !this._arquivo && !varios;
        if (escolhidos.dataset.chave !== chave) {
            escolhidos.dataset.chave = chave;
            const nome = varios
                ? `${varios} arquivos deste aparelho`
                : this._arquivo
                  ? `${this._arquivo.name}, ${tamanho(this._arquivo.size)}`
                  : '';
            escolhidos.innerHTML = `
                <div class="imp-escolha"><b>${escapeHtml(nome)}</b>
                    <button type="button" class="imp-botao" data-acao="limpar">Trocar</button></div>
                ${this._episodios
                    .map(
                        (e) =>
                            `<p><b>${codigoDoEpisodio(e.temporada, e.episodio)}</b> ${escapeHtml(e.arquivo.name)}</p>`
                    )
                    .join('')}`;
        }

        this.$('[data-nota="audio"]').textContent =
            this._audio && !this._audioEscolhido
                ? 'Sugerido pelo nome do arquivo.'
                : 'Opcional. Permite guardar mais de um arquivo do mesmo título.';
        VERSOES.forEach(([id, , para]) => {
            this.$(`[data-versao="${id}"] .imp-detalhe`).textContent = this._versoes.has(id)
                ? this._custo(id)
                : para;
        });
        this.$('.imp-enviar').textContent =
            varios > 0 ? `Importar ${varios} episódios` : episodio ? 'Importar episódio' : 'Importar filme';
        focusManager.invalidateCache('importar-form');
    }

    /** Quanto espaço a versão menor ocuparia. */
    _custo(id) {
        if (this._arquivo || this._episodios.length) return 'O tamanho aparece depois do envio';
        const link = this._texto('link');
        if (!link) return 'O tamanho aparece com o link';
        if (this._medida?.link !== link) return this._medindo ? 'Medindo o vídeo…' : 'O tamanho aparece com o link';
        const { dados } = this._medida;
        if (dados && !dados.available) return 'Este servidor não faz versões menores';
        const versao = dados?.versions?.find((v) => v.kind === id);
        if (versao?.skipped) return `Não será feita: ${versao.skipped}`;
        return versao?.size ? `Até ${tamanho(versao.size)} a mais` : 'O tamanho aparece depois do download';
    }

    /** Pergunta ao servidor o tamanho das versões, quando uma é pedida e o link assentou. */
    _medir() {
        clearTimeout(this._esperaMedida);
        const link = this._texto('link');
        this._medindo = this._versoes.size > 0 && /^https?:\/\/./i.test(link) && this._medida?.link !== link;
        if (!this._medindo) return;
        this._esperaMedida = setTimeout(async () => {
            // Um link que não dá para medir ainda pode ser importado
            const dados = await importacoes.medir(link).catch(() => null);
            if (this._fim || this._texto('link') !== link) return;
            this._medindo = false;
            this._medida = { link, dados };
            this._mostrarForm();
        }, 600);
    }

    _lerOrigem() {
        this._preencher(this._arquivo ? this._arquivo.name : nomeNoLink(this._texto('link')));
        this._medir();
        this._mostrarForm();
    }

    _preencher(nome) {
        // O que foi escolhido para um episódio vale para o próximo
        if (!(this._audioEscolhido && this._tipo === 'episode')) {
            this._audioEscolhido = false;
            this._audio = audioNoNome(nome);
        }
        const lido = lerNome(nome);
        const atual = this._texto('titulo');
        // Um título digitado pela pessoa nunca é trocado
        if (!lido || (atual && atual !== this._tituloLido)) return;
        this._tituloLido = lido.titulo;
        this._campo('titulo').value = lido.titulo;
        this._campo('ano').value = lido.ano || '';
        this._tipo = lido.episodio ? 'episode' : 'movie';
        [this._campo('temporada').value, this._campo('episodio').value] = lido.episodio || ['', ''];
    }

    _pegar(arquivos) {
        const videos = arquivos.filter((a) => ehVideo(a.name)).sort((a, b) => a.name.localeCompare(b.name));
        if (!videos.length) {
            if (arquivos.length) this._avisar('Não há vídeo no que você escolheu.');
            return;
        }
        this._avisar('');
        this._campo('link').value = '';
        this._episodios = [];
        this._arquivo = null;
        // Outro arquivo diz mais de si do que o que foi escrito para o anterior
        this._tituloLido = this._texto('titulo');
        if (videos.length === 1) {
            this._arquivo = videos[0];
            this._lerOrigem();
        } else this._pegarEpisodios(videos);
        this._focarSePreciso('[data-acao="limpar"]');
    }

    _pegarEpisodios(videos) {
        const fora = [];
        for (const arquivo of videos) {
            const [temporada, episodio] = lerNome(arquivo.name)?.episodio || [];
            const repetido = this._episodios.some((e) => e.temporada === temporada && e.episodio === episodio);
            if (temporada === undefined || repetido) fora.push(arquivo.name);
            else this._episodios.push({ arquivo, temporada, episodio });
        }
        this._episodios.sort((a, b) => a.temporada - b.temporada || a.episodio - b.episodio);
        if (this._episodios.length) this._preencher(this._episodios[0].arquivo.name);
        if (fora.length) this._avisar(`Ficaram de fora, envie um por vez: ${fora.join(', ')}`);
        this._mostrarForm();
    }

    _soltarArquivos() {
        this._arquivo = null;
        this._episodios = [];
        this._mostrarForm();
        this._focarSePreciso('[data-acao="escolher"]');
    }

    /** O botão que tinha o foco pode ter saído da tela. */
    _focarSePreciso(seletor) {
        const atual = focusManager.getFocused();
        if (!atual || !document.contains(atual) || atual.closest('[hidden]')) {
            focusManager.focusElement(this.$(seletor), { skipScroll: true });
        }
    }

    /** @returns {Array<{arquivo?: File, link?: string, media: Object}>} */
    _pedidos() {
        const falta = (texto, nome) => {
            throw Object.assign(new Error(texto), { campo: nome });
        };
        const link = this._texto('link');
        const varios = this._episodios.length > 0;
        if (!this._arquivo && !varios && !link) falta('Cole um link ou escolha um arquivo.', 'link');
        const title = this._texto('titulo');
        if (!title) falta('Informe o título.', 'titulo');
        const ano = this._texto('ano');
        const year = ano ? Number(ano) : null;
        if (ano && !(/^\d{4}$/.test(ano) && year >= 1880 && year < 2200)) {
            falta('O ano deve ter quatro dígitos.', 'ano');
        }
        const comum = { title, year, ...(this._audio && { audio: this._audio }) };
        const doEpisodio = (season, episode) => ({ type: 'episode', ...comum, season, episode });
        if (varios) {
            return this._episodios.map((e) => ({ arquivo: e.arquivo, media: doEpisodio(e.temporada, e.episodio) }));
        }
        const origem = this._arquivo ? { arquivo: this._arquivo } : { link };
        if (this._tipo === 'movie') return [{ ...origem, media: { type: 'movie', ...comum } }];
        const numeros = ['temporada', 'episodio'].map((nome) => {
            const texto = this._texto(nome);
            if (!/^\d+$/.test(texto)) falta('Informe os números da temporada e do episódio.', nome);
            return Number(texto);
        });
        return [{ ...origem, media: doEpisodio(...numeros) }];
    }

    async _importar() {
        if (this._mandando) return;
        let pedidos;
        try {
            pedidos = this._pedidos();
        } catch (e) {
            this._avisar(e.message);
            focusManager.focusElement(this._campo(e.campo));
            return;
        }
        this._avisar('');
        this._mandando = true;
        const enviar = this.$('.imp-enviar');
        enviar.setAttribute('aria-busy', 'true');
        const versoes = [...this._versoes];
        const entraram = new Set();
        let erro = null;
        for (const { arquivo, link, media } of pedidos) {
            try {
                if (link) await importacoes.adicionar(link, media, versoes);
                else envios.adicionar((await importacoes.anunciar(arquivo, media, versoes)).id, arquivo);
                entraram.add(arquivo || link);
            } catch (e) {
                // Os outros seguem; o que não entrou fica no formulário
                erro = pedidos.length > 1 ? `${rotulo(media)}: ${e.message}` : e.message;
            }
        }
        this._mandando = false;
        if (this._fim) return;
        enviar.removeAttribute('aria-busy');
        this._depois(entraram, pedidos.length > 1);
        if (erro) this._avisar(erro);
        this._atualizar();
    }

    /** Limpa o que entrou; numa série, deixa pronto para o próximo episódio. */
    _depois(entraram, varios) {
        if (!entraram.size) return;
        this._episodios = this._episodios.filter((e) => !entraram.has(e.arquivo));
        if (varios && this._episodios.length) return this._mostrarForm();
        const proximo = this._tipo === 'episode' && !varios;
        this._campo('link').value = '';
        this._arquivo = null;
        this._medida = null;
        this._campo('episodio').value = proximo ? Number(this._texto('episodio')) + 1 : '';
        if (!proximo) {
            for (const nome of ['titulo', 'ano', 'temporada']) this._campo(nome).value = '';
            this._audioEscolhido = false;
        }
        if (!this._audioEscolhido) this._audio = null;
        this._tituloLido = this._texto('titulo');
        this._mostrarForm();
        focusManager.focusElement(this._campo('link'));
    }

    // ── Fila ────────────────────────────────────────────────────────────

    /** De perto enquanto algo anda; de vez em quando no resto do tempo. */
    async _acompanhar() {
        await this._atualizar();
        if (this._fim) return;
        const andando = this._jobs?.some((j) => !terminou(j));
        this._relogio = setTimeout(() => this._acompanhar(), andando && !document.hidden ? 1000 : 5000);
    }

    async _atualizar() {
        const vez = (this._vez = (this._vez || 0) + 1);
        let aviso = '';
        try {
            const jobs = await importacoes.listar();
            // Uma resposta atrasada não passa por cima de outra mais nova
            if (this._fim || vez !== this._vez) return;
            this._anunciarProntos(jobs);
            this._jobs = jobs;
        } catch (e) {
            if (this._fim || vez !== this._vez) return;
            aviso = e.message;
        }
        const el = this.$('[data-aviso-fila]');
        el.textContent = aviso;
        el.hidden = !aviso;
        this._mostrarFila(aviso);
    }

    _anunciarProntos(jobs) {
        if (!this._jobs) return;
        const antes = new Map(this._jobs.map((j) => [j.id, j.status]));
        for (const job of jobs) {
            if (job.status === 'done' && antes.has(job.id) && antes.get(job.id) !== 'done') {
                toast.show(`${rotulo(job.media)} já está na biblioteca`);
            }
        }
    }

    _parado(job) {
        if (job.status !== 'uploading') return false;
        const agora = Date.now();
        const visto = this._andamento.get(job.id);
        if (visto?.recebido !== job.downloaded) {
            this._andamento.set(job.id, { recebido: job.downloaded, desde: agora });
            return false;
        }
        return agora - visto.desde > PARADO;
    }

    _mostrarFila(aviso = '') {
        const jobs = this._jobs || [];
        const vazio = this.$('.imp-vazio');
        vazio.hidden = jobs.length > 0 || Boolean(aviso);
        if (this._jobs) {
            vazio.textContent =
                'Cole um link ou arraste arquivos para começar. O que estiver a caminho aparece aqui.';
        }
        const focado = focusManager.getFocused();
        const ordem = [...this._linhas.keys()];
        const posicao = ordem.findIndex((id) => this._linhas.get(id).contains(focado));

        const vivos = new Set(jobs.map((j) => j.id));
        for (const [id, linha] of this._linhas) {
            if (vivos.has(id)) continue;
            linha.remove();
            this._linhas.delete(id);
            this._andamento.delete(id);
        }
        let mudou = ordem.length !== this._linhas.size;
        for (const [nome, lista] of [
            ['andando', jobs.filter((j) => !terminou(j))],
            ['prontos', jobs.filter(terminou)]
        ]) {
            const grupo = this.$(`[data-grupo="${nome}"]`);
            grupo.hidden = !lista.length && !(nome === 'andando' && !vazio.hidden);
            const dentro = grupo.querySelector('.imp-lista');
            lista.forEach((job, i) => {
                const linha = this._linha(job);
                if (dentro.children[i] !== linha) {
                    dentro.insertBefore(linha, dentro.children[i] || null);
                    mudou = true;
                }
            });
        }
        if (mudou) focusManager.invalidateCache('importar-fila');
        // Quem estava com o foco saiu da lista: ele passa ao vizinho, ou volta ao formulário
        if (posicao >= 0 && (!document.contains(focado) || focado.hidden)) {
            const vizinhos = this.$$('#imp-fila button:not([hidden])');
            focusManager.focusElement(vizinhos[Math.min(posicao, vizinhos.length - 1)] || this._campo('link'));
        }
    }

    _linha(job) {
        let linha = this._linhas.get(job.id);
        if (!linha) {
            linha = document.createElement('div');
            linha.className = 'imp-item';
            const texto = `<b>${escapeHtml(rotulo(job.media))}</b><span></span>`;
            const id = escapeHtml(job.id);
            linha.innerHTML = `
                <div class="imp-barra">
                    <div class="imp-texto">${texto}</div>
                    <div class="imp-cheio" aria-hidden="true"><div class="imp-texto">${texto}</div></div>
                    <div class="imp-acoes">
                        <button type="button" class="imp-botao" data-job="${id}" data-acao="retomar" hidden>Continuar</button>
                        <button type="button" class="imp-tirar" data-job="${id}" data-acao="tirar">${X_SVG}</button>
                    </div>
                </div>
                <div class="imp-menores"></div>`;
            this._linhas.set(job.id, linha);
        }
        const s = situacao(job, envios.de(job.id), this._parado(job));
        const escrever = (el, valor) => el.textContent !== valor && (el.textContent = valor);
        linha.querySelectorAll('.imp-texto span').forEach((el) => escrever(el, s.texto));
        linha.classList.toggle('imp-falhou', s.falhou);
        linha.classList.toggle('imp-retomavel', s.retomavel);
        linha.style.setProperty('--cheio', `${(s.cheio * 100).toFixed(1)}%`);
        const [retomar, tirar] = linha.querySelectorAll('.imp-acoes button');
        if (retomar.hidden === s.retomavel || tirar.hidden === s.removivel) {
            retomar.hidden = !s.retomavel;
            tirar.hidden = !s.removivel;
            focusManager.invalidateCache('importar-fila');
        }
        tirar.setAttribute('aria-label', `${terminou(job) ? 'Tirar da lista' : 'Cancelar'}: ${rotulo(job.media)}`);

        const menores = (job.versions || []).map((v) => {
            const nome = VERSOES.find(([id]) => id === v.kind)?.[1] || v.kind;
            return `<p class="${v.status === 'failed' ? 'imp-falhou' : ''}"><b>${escapeHtml(nome)}</b> ${escapeHtml(situacaoDaVersao(job, v))}</p>${
                v.status === 'converting'
                    ? `<div class="imp-conversao"><i style="width:${((v.progress || 0) * 100).toFixed(1)}%"></i></div>`
                    : ''
            }`;
        });
        const html = menores.join('');
        if (linha._menores !== html) {
            linha._menores = html;
            linha.querySelector('.imp-menores').innerHTML = html;
        }
        return linha;
    }

    async _remover(id) {
        try {
            await importacoes.remover(id);
            envios.esquecer(id);
        } catch (e) {
            // Já não estava lá
            if (e.status !== 404) toast.show(e.message);
        }
        if (!this._fim) this._atualizar();
    }

    /** Continua um envio que parou: o navegador não guarda o arquivo depois de fechar a aba. */
    _retomar(arquivo) {
        const job = this._jobs?.find((j) => j.id === this._retomando);
        if (!job) return;
        if (arquivo.size !== job.total) {
            toast.show('Este não é o mesmo arquivo: o tamanho é diferente.');
            return;
        }
        envios.adicionar(job.id, arquivo);
    }
}
