# Os arquivos são os mesmos em qualquer processador: o build roda no da máquina que monta.
FROM --platform=$BUILDPLATFORM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY patches ./patches
COPY scripts ./scripts
RUN npm ci
COPY . .
RUN npm run build

FROM caddy:2-alpine
# O binário vem com permissão para portas baixas e, com ela, não abre num contêiner sem privilégios.
RUN setcap -r /usr/bin/caddy
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/web /srv
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
