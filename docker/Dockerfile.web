FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages ./packages
COPY vendor/picomatch ./vendor/picomatch
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci --ignore-scripts

COPY apps/web ./apps/web
RUN npm run build

FROM node:24-alpine AS runtime

RUN apk upgrade --no-cache

WORKDIR /app

RUN addgroup -g 1001 -S appgroup && adduser -u 1001 -S appuser -G appgroup

COPY --from=builder --chown=appuser:appgroup /app/apps/web/.next/standalone ./
COPY --from=builder --chown=appuser:appgroup /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=appuser:appgroup /app/apps/web/public ./apps/web/public

USER appuser

EXPOSE 3000

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV HOST=0.0.0.0

CMD ["node", "apps/web/server.js"]
