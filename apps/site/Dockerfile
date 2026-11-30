FROM node:22-slim AS deps
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM deps AS builder
WORKDIR /app

ARG APP_URL=https://scace.io
ARG VITE_SANITY_PROJECT_ID=
ARG VITE_SANITY_DATASET=production
ARG VITE_SANITY_API_VERSION=2025-02-01
ENV APP_URL=${APP_URL} \
    VITE_SANITY_PROJECT_ID=${VITE_SANITY_PROJECT_ID} \
    VITE_SANITY_DATASET=${VITE_SANITY_DATASET} \
    VITE_SANITY_API_VERSION=${VITE_SANITY_API_VERSION}

COPY . .
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ARG APP_URL=https://scace.io
ENV APP_URL=${APP_URL}

RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs site
COPY --from=builder --chown=site:nodejs /app/.output ./.output
COPY --from=builder --chown=site:nodejs /app/package.json ./package.json

USER site
EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
