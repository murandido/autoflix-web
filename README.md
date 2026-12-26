# Autoflix Web

Cliente web do Autoflix para assistir e cuidar da sua biblioteca Jellyfin pelo navegador, no computador e no celular. Leve, sem framework, e todo usável com mouse, toque ou só pelo teclado.

![Tela inicial](documentations/telas/inicio.jpg)

| Ficha | Importar | Celular |
|---|---|---|
| ![Ficha de um filme](documentations/telas/ficha.jpg) | ![Tela Importar](documentations/telas/importar.jpg) | ![Início no celular](documentations/telas/celular.jpg) |

## O que tem

- **Assistir:** início com o que está em andamento, bibliotecas com filtro por gênero, busca, favoritos e fichas.
- **Player:** legendas, faixas de áudio, capítulos, qualidade, velocidade e SyncPlay. Abre MKV no próprio navegador, sem pedir conversão ao servidor quando dá.
- **Importar** (administradores): baixa de um link ou envia arquivos do aparelho, com fila e versões menores. Precisa do serviço de importação do Autoflix no servidor.
- **Entrada:** senha ou Quick Connect, com vários perfis.

## Usar

```bash
npm install
npm run build    # gera dist/web
```

`dist/web` são só arquivos estáticos e funcionam na raiz de um domínio. Se o Jellyfin responder no mesmo endereço, o app se liga a ele sozinho; senão, pergunta o endereço na entrada. O passo a passo, com um exemplo de Caddy, está em [Publicação](documentations/Publicacao.md).

## Documentação

- [Desenvolvimento](documentations/Desenvolvimento.md): comandos, testes e traduções
- [Arquitetura](documentations/Arquitetura.md): como as partes se encaixam
- [Visual](documentations/Visual.md): cores, letras, foco e movimento
- [Plugins](documentations/Plugins.md): como estender o app
- [Publicação](documentations/Publicacao.md): colocar no ar

## Origem e licença

O Autoflix Web é um fork do [Litefin](https://github.com/MoazSalem/litefin), de MoazSalem, e segue a mesma licença, a [MPL 2.0](LICENSE). As versões de TV, Android e desktop do projeto original foram removidas.

As imagens acima usam filmes abertos da [Blender Foundation](https://studio.blender.org/films/).
