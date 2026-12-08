# Multi-stage production Dockerfile for Vartalaap Messaging API
FROM node:22-alpine AS builder

WORKDIR /app

# Build tools for native sqlite3 fallback when running SQLite inside container
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Create non-root user and persistent data directory
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
  && mkdir -p /app/data && chown -R appuser:appgroup /app

COPY package.json package-lock.json ./
RUN apk add --no-cache python3 make g++ \
  && npm ci --omit=dev \
  && apk del python3 make g++ \
  && npm cache clean --force

COPY --from=builder /app/dist ./dist

USER appuser

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server.js"]
