# Desenvolvimento

Precisa de Node.js 20.19 ou mais novo.

```bash
npm install
npm run serve          # servidor de desenvolvimento, em http://localhost:8081
npm run build          # dist/web
npm test               # todos os testes
npm run lint           # ESLint; lint:fix corrige o que dá
npm run format:check   # Prettier; format aplica
```

Um teste só: `node --test tests/Importar.test.js`.

O `npm run serve` entrega apenas o app. Para usar a tela Importar, o endereço do servidor informado na entrada precisa ter também o serviço `/autoflix/`; ver [Publicação](Publicacao.md).

## Testes

Usam o executor do próprio Node, sem navegador. O que depende do DOM recebe objetos simples no lugar. Vários testes leem o código-fonte ou o CSS para garantir uma regra; ao mudar esse trecho de propósito, atualize o teste junto.

O que os testes não veem é a tela. Mudança visual ou de foco se confere no navegador, com mouse, com teclado e em largura de celular.

## Traduções

Os textos ficam em `src/locales/`, um JSON por idioma; `en-us.json` é a referência. No código, use `i18n.t('Chave')`; `{0}` e `{1}` marcam os valores.

```bash
npm run locale:check -- pt-br    # o que falta, sobra ou está igual ao inglês
npm run locale:sync              # põe todos na ordem e com as chaves do en-us
npm run locale:status            # quanto cada idioma tem traduzido
npm run locale:update            # idem, e grava em src/locales/languages.js
```

No build, cada idioma vira uma lista de textos na ordem das chaves do inglês, e o que está igual ao inglês sai vazio.

As telas próprias do Autoflix (`src/importar/`, `ImportarPage`, etiquetas) têm os textos em português direto no código.

## Trazer novidades do Litefin

```bash
git remote add upstream https://github.com/MoazSalem/litefin.git   # uma vez
git fetch upstream
```

O fork se afastou bastante: nomes trocados e plataformas removidas. Um merge inteiro dá conflito em quase tudo; prefira trazer correções isoladas com `git cherry-pick`.
