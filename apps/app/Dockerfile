FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS deps
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/app/package.json ./apps/app/package.json
COPY apps/auth/package.json ./apps/auth/package.json
COPY apps/docs/package.json ./apps/docs/package.json
COPY apps/pos/package.json ./apps/pos/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/sdk/package.json ./packages/sdk/package.json
COPY packages/typescript-config/package.json ./packages/typescript-config/package.json

RUN pnpm install --frozen-lockfile

FROM deps AS builder
WORKDIR /app

ARG VITE_SCACE_API_URL=""
ARG VITE_SCACE_AUTH_URL=""
ARG VITE_SCACE_OAUTH_CLIENT_ID=""
ENV VITE_SCACE_API_URL=$VITE_SCACE_API_URL
ENV VITE_SCACE_AUTH_URL=$VITE_SCACE_AUTH_URL
ENV VITE_SCACE_OAUTH_CLIENT_ID=$VITE_SCACE_OAUTH_CLIENT_ID

COPY . .

RUN rm -f *.tsbuildinfo apps/*/*.tsbuildinfo packages/*/*.tsbuildinfo && \
    pnpm --filter @scace/db db:generate && \
    pnpm --filter @scace/db build && \
    pnpm --filter @scace/sdk build && \
    pnpm --filter app build

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 scace

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/app/package.json ./apps/app/package.json
COPY --from=builder /app/apps/app/node_modules ./apps/app/node_modules
COPY --from=builder /app/apps/app/dist ./apps/app/dist
COPY --from=builder /app/apps/app/server.mjs ./apps/app/server.mjs
COPY --from=builder /app/packages/sdk/package.json ./packages/sdk/package.json
COPY --from=builder /app/packages/sdk/dist ./packages/sdk/dist

USER scace

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/app/server.mjs"]
