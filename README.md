# Autoflix Web

Cliente web do Autoflix para assistir e cuidar da sua biblioteca Jellyfin pelo navegador, no computador e no celular.

Feito em JavaScript puro, sem framework: abre rápido e funciona com mouse, toque ou só pelo teclado.

## O que tem

- Início, bibliotecas, busca, favoritos e fichas de filmes e séries
- Player com legendas, faixas de áudio, capítulos e SyncPlay
- Tela Importar, para administradores: baixa de um link ou envia arquivos, usando o serviço `/autoflix/` do servidor
- Instalação opcional como plugin do Jellyfin, servido em `/autoflix-web`

## Desenvolvimento

```bash
npm install
npm run serve    # servidor de desenvolvimento
npm run build    # gera dist/web
npm test
npm run lint
```

## Origem e licença

O Autoflix Web é um fork do [Litefin](https://github.com/MoazSalem/litefin), de MoazSalem, e segue a mesma licença, a [MPL 2.0](LICENSE). Ele também conversa com o [plugin do Litefin](https://github.com/MoazSalem/litefin-plugin), se o seu servidor tiver um instalado.
