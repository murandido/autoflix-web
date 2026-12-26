# Visual

Uma locadora dos anos 90, usada do sofá com teclado. O filme em foco manda no ambiente; a interface é o que foi colado por cima dele: etiqueta âmbar impressa, fita crepe e marcador.

## Regras

- Todo elemento tem motivo. Sem brilho, vidro fosco, pílulas, gradiente decorativo ou rótulo em maiúsculas.
- Âmbar é a única cor da marca: etiqueta, item em foco e progresso. As cores de gênero só aparecem nas fitas.
- O foco preenche o botão, nunca o contorna. A capa em foco ganha borda âmbar.
- Tudo é alcançável por setas, Enter, Esc e Espaço.
- Texto com contraste de 4,5:1 ou mais; controles, 3:1.
- Um visual só, escuro.
- Quem pede menos movimento no sistema não vê animação.

## Cores

| Papel | Valor |
|---|---|
| Fundo | `#0F0F10` |
| Texto | `#F4F4F2` |
| Texto secundário | `#C2C2BF` |
| Âmbar | `#FFB000` |
| Tinta sobre âmbar | `#111111` |

## Letras e formas

- **Archivo** em tudo; larga e pesada nos títulos.
- **Permanent Marker** só no que alguém teria escrito à mão: fitas de gênero e valores da etiqueta.
- Cantos de 3 a 4 px. O foco responde em até 220 ms.

As fontes vão junto com o app; nada é buscado fora do servidor.

## Tamanhos

O app é desenhado numa tela de 1920 px de largura e ampliado ou reduzido para caber. Os valores em `px` no CSS são dessa tela, não da janela. No celular (até 760 px) o desenho sai em cerca do dobro, então 28 px no CSS ficam perto de 14 px de verdade.

## Onde está

| Arquivo em `src/styles/` | Parte |
|---|---|
| `etiqueta.css`, `player-etiqueta.css` | Etiqueta do início e a da pausa |
| `fita.css`, `fileiras.css` | Fitas de gênero, fileiras e telas vazias |
| `ficha.css`, `importar.css`, `barra.css` | Ficha, Importar e barra lateral |

Os demais vêm do Litefin, com as cores ajustadas.
