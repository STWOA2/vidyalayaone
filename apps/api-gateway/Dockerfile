FROM node:22.16.0-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.12.1 --activate
WORKDIR /app

# --- Install stage: install all dependencies ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/ ./packages/
COPY apps/api-gateway/package.json ./apps/api-gateway/package.json
RUN pnpm install --frozen-lockfile

# --- Build stage: compile TypeScript ---
FROM deps AS build
COPY apps/api-gateway/ ./apps/api-gateway/
RUN pnpm --filter @noviq/events build && \
    pnpm --filter @noviq/context-token build && \
    pnpm --filter @noviq/tenant-extension build && \
    pnpm --filter @noviq/logger build && \
    pnpm --filter @noviq/common-utils build && \
    pnpm --filter @noviq/common-middleware build && \
    pnpm --filter @noviq/api-gateway build

# --- Production stage: minimal runtime image ---
FROM base AS production
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/ ./packages/
COPY apps/api-gateway/package.json ./apps/api-gateway/package.json
RUN pnpm install --frozen-lockfile --prod
COPY --from=build /app/packages/events/dist/ ./packages/events/dist/
COPY --from=build /app/packages/context-token/dist/ ./packages/context-token/dist/
COPY --from=build /app/packages/tenant-extension/dist/ ./packages/tenant-extension/dist/
COPY --from=build /app/packages/logger/dist/ ./packages/logger/dist/
COPY --from=build /app/packages/common-utils/dist/ ./packages/common-utils/dist/
COPY --from=build /app/packages/common-middleware/dist/ ./packages/common-middleware/dist/
COPY --from=build /app/apps/api-gateway/dist/ ./apps/api-gateway/dist/

WORKDIR /app/apps/api-gateway
EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
