# Guia para agentes

Autoflix Web: cliente web do Jellyfin em JavaScript puro, fork do Litefin. Só navegador; não há mais TV, Android nem desktop. Leia antes [Arquitetura](documentations/Arquitetura.md) e, para mexer em tela, [Visual](documentations/Visual.md).

## Comandos

```bash
npm test                              # tudo
node --test tests/Nome.test.js        # um arquivo
npm run lint
npm run build
npm run locale:check -- pt-br
```

Antes de dar algo por pronto: testes, lint sem erros, build, e a tela conferida no navegador com mouse, teclado e largura de celular.

## Código

- Módulos ES, imports com `.js`. Prettier: 4 espaços, aspas simples, ponto e vírgula, 120 colunas, sem vírgula final.
- Classes em PascalCase; o resto em camelCase; `_` na frente do que é interno. Serviços únicos são exportados prontos (`eventBus`, `state`, `api`).
- Arquivos novos do Autoflix usam nomes e comentários em português; nos herdados, siga o inglês que já está lá.
- Comentário explica o porquê, não repete o código.
- Registro por `logger.create('Nome')`, nunca `console.log`.
- Texto de fora passa por `escapeHtml()` antes de virar HTML.
- Nada de dependência nova sem necessidade: leveza é o objetivo do projeto.
- Nenhum pedido a endereços de fora do servidor sem a pessoa pedir, fontes incluídas.

## Armadilhas

- O foco é do app (`.focused`, `.has-focus`), não do navegador. `:focus-within` não serve para a barra lateral.
- Mudou itens navegáveis: `focusManager.invalidateCache('seção')`.
- Listas que se atualizam sozinhas devem mexer no DOM existente; recriar tudo perde o foco.
- `api.request()` pode levar à tela "sem conexão". O serviço de importação tem cliente próprio, de propósito.
- `/Litefin/...` e `LITEFIN_COMPANION_PLUGIN_ID` são de um plugin de terceiros: não renomeie.
- Medidas em CSS são da tela de 1920 px, ampliada ou reduzida para caber.
- `LibraryPage`, `DetailsPage`, `PlayerPage`, `HomePage` e `OSDController` têm milhares de linhas. Código novo vai em módulo próprio, não dentro deles.
- Ao remover algo, procure também em `src/locales`, `src/styles` e `tests`.
