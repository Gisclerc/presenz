# ============================================================================
# Presenz — Dockerfile
# Target: Production build on Hetzner CX32 (Docker)
# Independence Migration 2026-08-09
# ============================================================================

# Stage 1: Dependencies
FROM node:20-alpine AS deps
WORKDIR /app

# Install build tools for native modules (pg, etc.)
RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json* ./
# Install all deps including devDependencies (tailwindcss, postcss, typescript needed at build time)
RUN npm ci --legacy-peer-deps

# Stage 2: Builder
FROM node:20-alpine AS builder
WORKDIR /app

# Copy deps
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Set production env for build
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Build — DATABASE_URL is needed at build time for type checking
# Use a placeholder; real URL comes from runtime env
ARG DATABASE_URL=postgresql://presenz:placeholder@localhost:5432/presenz
ARG BETTER_AUTH_URL=https://presenz.tech
ARG NEXT_PUBLIC_APP_URL=https://presenz.tech

ENV DATABASE_URL=$DATABASE_URL
ENV BETTER_AUTH_URL=$BETTER_AUTH_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL

RUN npm run build

# Stage 3: Runner
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Security: non-root user
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# Copy built artifacts
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Create uploads directory for resume files (TODO: mount as volume)
RUN mkdir -p /app/uploads/resumes && chown -R nextjs:nodejs /app/uploads

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -q --spider http://localhost:3000/api/health || exit 1

CMD ["node", "server.js"]
