# Everyday Japanese — production image
# Multi-stage build. better-sqlite3 is a native module; it is compiled in the
# deps stage and the resulting node_modules (with the prebuilt .node binary) is
# reused in the runner, which shares the same base image for ABI compatibility.

FROM node:20-bookworm-slim AS base
WORKDIR /app

# --- install dependencies ---
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# --- build the Next.js app ---
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# --- runtime ---
FROM base AS runner
ENV NODE_ENV=production
# SQLite database file lives here; mount a volume at /app/data to persist it.
ENV DB_PATH=/app/data/app.db
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY package.json next.config.mjs ./
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["npm", "start"]
