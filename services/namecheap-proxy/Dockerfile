# Isolated Namecheap domain-check proxy
# Does not affect other services on the Droplet.

FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

FROM base AS deps
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/domain-core/package.json ./packages/domain-core/
COPY services/namecheap-proxy/package.json ./services/namecheap-proxy/
RUN pnpm install --filter @forge/namecheap-proxy... --frozen-lockfile=false

FROM deps AS build
COPY packages/shared-types ./packages/shared-types
COPY packages/domain-core ./packages/domain-core
COPY services/namecheap-proxy ./services/namecheap-proxy
RUN pnpm --filter @forge/shared-types build \
  && pnpm --filter @forge/domain-core build \
  && pnpm --filter @forge/namecheap-proxy build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
RUN addgroup -S forge && adduser -S forge -G forge

COPY --from=build /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared-types ./packages/shared-types
COPY --from=build /app/packages/domain-core ./packages/domain-core
COPY --from=build /app/services/namecheap-proxy ./services/namecheap-proxy

USER forge
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1

WORKDIR /app/services/namecheap-proxy
CMD ["node", "dist/index.js"]
