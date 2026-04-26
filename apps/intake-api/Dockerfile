# ─── Stage 1: Builder ────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /workspace

# Copy manifests first (cache layer)
COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY packages/types/package.json          packages/types/package.json
COPY packages/firebase-client/package.json packages/firebase-client/package.json
COPY packages/providers/package.json       packages/providers/package.json
COPY apps/intake-api/package.json          apps/intake-api/package.json
# Stub the other apps so workspaces resolves cleanly
COPY apps/dispatch-worker/package.json     apps/dispatch-worker/package.json
COPY apps/reminder-service/package.json    apps/reminder-service/package.json

RUN npm ci --ignore-scripts

# Copy full source
COPY packages/ packages/
COPY apps/intake-api/ apps/intake-api/

# Build shared packages then the app
RUN npx turbo run build --filter=@comms/intake-api...

# Prune dev deps
RUN npm prune --omit=dev

# ─── Stage 2: Runner ─────────────────────────────────────────────
FROM node:22-alpine AS runner

ENV NODE_ENV=production
WORKDIR /workspace

# Copy pruned workspace (node_modules symlinks intact)
COPY --from=builder /workspace/node_modules         ./node_modules
COPY --from=builder /workspace/packages/types        ./packages/types
COPY --from=builder /workspace/packages/firebase-client ./packages/firebase-client
COPY --from=builder /workspace/packages/providers    ./packages/providers
COPY --from=builder /workspace/apps/intake-api/dist  ./apps/intake-api/dist
COPY --from=builder /workspace/apps/intake-api/package.json ./apps/intake-api/package.json
COPY --from=builder /workspace/package.json          ./package.json

WORKDIR /workspace/apps/intake-api

EXPOSE 8080

# Tini for proper signal handling
RUN apk add --no-cache tini
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
