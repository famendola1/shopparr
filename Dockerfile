# Stage 1: Build frontend static bundle
FROM node:22-alpine AS client-builder
WORKDIR /app/client
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund --no-update-notifier
COPY shared/ /app/shared/
COPY client/ ./
RUN npm run build

# Stage 2: Compile backend TypeScript and prune devDependencies
FROM node:22-alpine AS server-builder
WORKDIR /app/server
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY server/package.json server/package-lock.json ./
RUN npm ci --no-audit --no-fund --no-update-notifier
COPY shared/ /app/shared/
COPY server/ ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund --no-update-notifier

# Stage 3: Minimal production runtime
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4322
ENV DATA_DIR=/data

RUN mkdir -p /data /app/server /app/client && \
    chown -R node:node /app /data

COPY --chown=node:node server/package.json ./server/
COPY --from=server-builder --chown=node:node /app/server/node_modules ./server/node_modules
COPY --from=server-builder --chown=node:node /app/server/dist ./server/dist
COPY --from=client-builder --chown=node:node /app/client/dist ./client/dist

USER node
VOLUME ["/data"]
EXPOSE 4322

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4322/api/health || exit 1

CMD ["node", "--no-warnings=ExperimentalWarning", "server/dist/server/src/index.js"]
