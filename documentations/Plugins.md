# Plugins

Um plugin acrescenta algo ao app sem mexer no resto: um botão no player, uma fileira no início, notas nos cartões. Todos vão dentro do pacote; não há instalação pela tela.

| Plugin | O que faz |
|---|---|
| `skip-intro` | Botão para pular abertura e créditos |
| `syncplay` | Assistir junto com outras pessoas |
| `local-intros` | Toca um vídeo seu antes do filme |
| `mdblist-ratings` | Notas de IMDb, Rotten Tomatoes e outros |
| `home-screen-sections` | Fileiras do plugin Home Screen Sections |
| `xray` | Quem está em cena, com o plugin X-Ray |

## Criar um

Em `src/plugins/installed/meu-plugin/index.js`:

```javascript
export default {
    id: 'meu-plugin',
    name: 'Meu plugin',
    version: '1.0.0',
    description: 'Um botão a mais no player.',

    async init(api) {
        api.on('player:timeupdate', (dados) => {});
    },

    onPlayerStart(item, api) {
        // Vale só para este título
        api.addOSDButton({
            id: 'meu-botao',
            label: 'Meu botão',
            icon: '<svg class="osd-icon" viewBox="0 0 24 24">...</svg>',
            onSelect: () => api.showToast('Oi!')
        });
    },

    destroy(api) {}
};
```

Depois, registre em `BUNDLED_PLUGINS`, no `src/plugins/PluginManager.js`, seguindo os que já estão lá.

## O que o app chama

| Função | Quando |
|---|---|
| `init(api)` | Ao ligar o plugin |
| `prepareItemPlayback` | Antes de tocar; pode mudar o que vai tocar |
| `onPlayerStart`, `onTimeUpdate`, `onPlayerStop` | Durante a reprodução |
| `onPageLoad`, `onPageUnload` | Ao abrir e fechar uma tela |
| `destroy(api)` | Ao desligar |

Use só o que o `api` oferece, sem importar módulos internos: ele desfaz sozinho ouvintes e botões. As funções estão comentadas em `src/plugins/PluginAPI.js`.

## Quando depende de um plugin do servidor

Declare `serverDependency` com o nome dele, e o `init()` só roda se ele existir. Administradores consultam a lista de plugins do Jellyfin; para os demais, o app testa um endereço conhecido, registrado em `KNOWN_PROBES`, no `src/plugins/ServerPluginClient.js`. Os dados são lidos com `api.serverPlugins`.
