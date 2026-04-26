# ─── Stage 1: Builder ────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /workspace

COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY packages/types/package.json          packages/types/package.json
COPY packages/firebase-client/package.json packages/firebase-client/package.json
COPY packages/providers/package.json       packages/providers/package.json
COPY apps/reminder-service/package.json   apps/reminder-service/package.json
COPY apps/intake-api/package.json          apps/intake-api/package.json
COPY apps/dispatch-worker/package.json     apps/dispatch-worker/package.json

RUN npm ci --ignore-scripts

COPY packages/ packages/
COPY apps/reminder-service/ apps/reminder-service/

RUN npx turbo run build --filter=@comms/reminder-service...

RUN npm prune --omit=dev

# ─── Stage 2: Runner ─────────────────────────────────────────────
FROM node:22-alpine AS runner

ENV NODE_ENV=production
WORKDIR /workspace

COPY --from=builder /workspace/node_modules               ./node_modules
COPY --from=builder /workspace/packages/types              ./packages/types
COPY --from=builder /workspace/packages/firebase-client   ./packages/firebase-client
COPY --from=builder /workspace/packages/providers          ./packages/providers
COPY --from=builder /workspace/apps/reminder-service/dist ./apps/reminder-service/dist
COPY --from=builder /workspace/apps/reminder-service/package.json ./apps/reminder-service/package.json
COPY --from=builder /workspace/package.json               ./package.json

WORKDIR /workspace/apps/reminder-service

EXPOSE 8080

RUN apk add --no-cache tini
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
