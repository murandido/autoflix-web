# Arquitetura

JavaScript puro, em módulos ES, sem framework nem transpilação: o alvo são navegadores atuais. O webpack gera um pacote só, dividido por tela.

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `src/core/` | Base: `App` (partida e rotas), `Component`, `Router`, `EventBus`, `StateManager`, `NavigationState`, fila de reprodução, SyncPlay, protetor de tela |
| `src/api/` | `ApiClient` (HTTP), `AuthManager` (sessões e perfis), `WebSocketHandler`, `DeviceProfile` (o que o navegador toca) |
| `src/pages/` | Uma classe por tela; as configurações ficam em `settings/` |
| `src/components/` | Peças usadas por mais de uma tela, como `Sidebar` e `MobileNav` |
| `src/ui/` | Foco, rolagem, layout, avisos, `Etiqueta` e `Fita` |
| `src/player/` | `core/` são os motores e as legendas; `osd/`, os controles e menus |
| `src/importar/` | Lógica da tela Importar: nomes de arquivo, serviço e envio em pedaços |
| `src/plugins/` | Extensões; ver [Plugins](Plugins.md) |
| `src/web/` | Teclado, mouse e o que é próprio do navegador |
| `src/utils/` | Imagens, cartões, traduções, armazenamento, preferências |
| `server-plugin/` | Plugin opcional que serve o app de dentro do Jellyfin |

## Telas e componentes

Todo componente estende `Component`: `render()` devolve HTML em texto, `mount()` insere, `onMounted()` liga os eventos e `destroy()` limpa. Uma tela estende `Page`, que acrescenta:

- `onInit(params)`: busca os dados e termina com `markReady()`;
- `registerFocusSection(nome, elemento, opções)`: uma área navegável pelas setas;
- `onDestroyed()`: relógios, ouvintes e observadores que a tela criou.

As rotas usam o `#` do endereço e são registradas em `App.js`. Cada tela é baixada quando é aberta (`createPageChunkLoader`).

Módulos conversam pelo `eventBus` (`emit`, `on`, `off`). Estado compartilhado fica no `state`; preferências, no `storage`, sobre o `localStorage`, com chaves `autoflix:` ou `pref:`.

Texto vindo do servidor passa por `escapeHtml()` antes de entrar em HTML. Sinopses com formatação passam por `TextoRico`.

## Foco

O app tem foco próprio, separado do foco do navegador: `FocusManager` marca o elemento com a classe `.focused` e decide para onde cada seta vai. Por isso:

- estilo de foco usa `.focused`, e não só `:focus`;
- depois de pôr ou tirar itens navegáveis, chame `focusManager.invalidateCache('seção')`;
- diálogos prendem o foco com `pushTrap()` e soltam com `popTrap()`;
- só campos de texto recebem também o foco do navegador. Neles, `WebAdapter` deixa letras, Enter e setas laterais com o campo.

A barra lateral fica aberta enquanto o mouse está nela ou o foco está dentro. Ao sair com o mouse, `Sidebar._devolverFoco()` leva o foco de volta à página.

## Reprodução

`JellyfinPlayer` coordena dois motores:

- `HtmlVideoPlayer`, o `<video>` do navegador: leve, para MP4 com H.264 e AAC ou MP3;
- `MoviVideoPlayer`, com WebCodecs e WebAssembly: abre MKV e outros formatos, e é baixado só quando precisa.

`escolherMotor.js` decide pelo arquivo; se um motor falha, o outro é tentado, e por último o servidor converte. `DeviceProfile` diz ao Jellyfin o que o navegador aguenta.

Legendas ASS usam libass em WebAssembly; PGS usa `libpgs`; as de texto são desenhadas pelo app.

## Importar

A tela fala com o serviço `/autoflix/*` do servidor, com a mesma sessão do Jellyfin:

- `servico.js` não passa pelo `ApiClient`, porque um erro ali não deve encerrar a sessão nem abrir a tela "sem conexão";
- `envios.js` manda um arquivo por vez, em pedaços de 8 MiB, e continua ao trocar de tela. O servidor guarda o que já chegou, então uma queda não recomeça do zero;
- `menu.js` mostra o item só para administradores, e só se o serviço responder.

## Plugin do Litefin

Se o servidor tiver o [plugin do Litefin](https://github.com/MoazSalem/litefin-plugin), o app o usa para juntar fileiras do início e guardar backup das configurações. Os endereços `/Litefin/...` no código são dele e não devem ser renomeados. Sem o plugin, o app usa as rotas normais do Jellyfin.
