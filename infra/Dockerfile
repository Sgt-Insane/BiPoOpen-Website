# Alle Images des Stacks. Bauen: "pnpm build:images" (docker-bake.hcl), auf GitHub bei jedem Push auf main (.github/workflows/staging.yml)

# Laeuft nur einmal fuer alle Images. Das Ergebnis ist reines JavaScript und passt zu jeder Architektur
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g "$(node -p "require('./package.json').packageManager")" && pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile && pnpm -r run build && mkdir /data

FROM node:26-alpine AS node
WORKDIR /app
USER node

FROM node AS nuxt
CMD ["node", "server/index.mjs"]

FROM nuxt AS web
COPY --from=build /repo/apps/web/.output ./

FROM nuxt AS knecht
COPY --from=build /repo/apps/knecht/.output ./

FROM nuxt AS admin
COPY --from=build /repo/apps/admin/.output ./

FROM node AS api
COPY --from=build /repo/apps/api/dist ./
# Ein neues Volume uebernimmt den Besitzer, sonst duerfte "node" dort nichts speichern
COPY --from=build --chown=node:node /data /data
CMD ["node", "--enable-source-maps", "server.mjs"]

# Eigener Dienst: Nur hier gibt es ffmpeg, und der Videoschnitt bremst die Webseite nicht
FROM node:26-alpine AS worker
RUN apk add --no-cache ffmpeg
WORKDIR /app
USER node
COPY --from=build /repo/apps/worker/dist ./
COPY --from=build --chown=node:node /data /data
CMD ["node", "--enable-source-maps", "worker.mjs"]

FROM nginx:stable-alpine AS proxy
COPY infra/proxy/default.conf.template /etc/nginx/templates/default.conf.template
