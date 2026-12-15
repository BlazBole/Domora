FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
FROM base AS development
# The worktree test runs git init and git worktree in a temporary directory.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && git --version \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate && mkdir -p /app/uploads /app/.next && chown -R node:node /app
USER node
CMD ["npm","run","dev","--","--host","0.0.0.0","--port","4388","--webpack"]
FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN mkdir -p /app/public
RUN DOMORA_ENV=production BETTER_AUTH_SECRET=domora-build-placeholder-only-never-use-in-runtime DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build
RUN npm prune --omit=dev
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder --chown=node:node /app/package*.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/next.config.ts ./
COPY --from=builder --chown=node:node /app/prisma.config.ts ./
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=builder --chown=node:node /app/scripts ./scripts
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 4387
CMD ["npm","start"]
