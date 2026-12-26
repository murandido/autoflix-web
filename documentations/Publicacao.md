# Publicação

`npm run build` gera `dist/web`: arquivos estáticos, com caminhos relativos. Escolha um dos jeitos abaixo.

## Na raiz do domínio, junto do Jellyfin

É o recomendado. O app responde em `/`, o serviço de importação em `/autoflix/`, e todo o resto segue para o Jellyfin. Como é o mesmo endereço, o app encontra o servidor sozinho e não há nada a configurar.

Com o Caddy:

```caddyfile
filmes.exemplo.com {
	@app path / /index.html /js/* /css/* /assets/* /locales/* /wasm/*
	handle @app {
		root * /srv/autoflix-web
		header /index.html Cache-Control no-cache
		header / Cache-Control no-cache
		file_server
	}
	handle /autoflix/* {
		reverse_proxy api:8097
	}
	handle {
		reverse_proxy jellyfin:8096
	}
}
```

Os aplicativos do Jellyfin continuam funcionando nesse endereço, e a interface original continua em `/web/`.

Os nomes dos arquivos em `js/` nem sempre mudam entre versões. Se usar outro servidor web, não os marque como imutáveis.

## Em contêiner

Cada envio para a `main` testa e publica `ghcr.io/murandido/autoflix-web:build-N-xxxxxxx`, para ARM. A imagem só entrega os arquivos, na porta 8080, e roda sem privilégios e com o disco só para leitura. No Caddy da frente, troque o conteúdo do `handle @app` por `reverse_proxy autoflix-web:8080`.

### Na VPS do Autoflix

É um projeto separado do servidor:

| Arquivo | Vai para |
|---|---|
| `vps/compose.yaml` | `/srv/apps/autoflix-web/compose.yaml` |
| `vps/web.caddy` | `/srv/sites/autoflix.d/web.caddy` |

O bloco do domínio é do repositório `autoflix-server` e importa a pasta `autoflix.d`. Suba o contêiner antes de pôr as rotas; depois, valide e recarregue o Caddy, sem reiniciá-lo. Para tirar o app do ar, remova o `web.caddy` e recarregue: a raiz volta para o Jellyfin.

## Como plugin do Jellyfin

Para quem não tem um proxy na frente. O app fica em `/autoflix-web/`, porque a raiz já é do Jellyfin.

```bash
npm run package:plugin    # precisa do .NET SDK
```

A tela Importar só aparece se o mesmo endereço também tiver o serviço `/autoflix/`.

> O plugin foi herdado do Litefin e renomeado, mas ainda não foi compilado nem testado com o nome novo.

## Em outro endereço

Também funciona num domínio separado do Jellyfin: a entrada pergunta o endereço do servidor. O navegador exige que o Jellyfin e o serviço `/autoflix/` aceitem pedidos de outra origem (CORS).
