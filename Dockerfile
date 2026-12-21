FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY . .
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_PUSHER_KEY
ARG NEXT_PUBLIC_PUSHER_CLUSTER
ARG NEXT_PUBLIC_SENTRY_DSN
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:1/build \
    NEXTAUTH_SECRET=build-only-invalid-at-runtime-secret \
    CSRF_SECRET=build-only-invalid-at-runtime-csrf \
    YAYLAQ_STANDALONE=1 npm run build -- --webpack

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=dependencies /app/node_modules/@next/env ./node_modules/@next/env
COPY --from=dependencies /app/node_modules/bcryptjs ./node_modules/bcryptjs
COPY --from=dependencies /app/node_modules/postgres ./node_modules/postgres
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/docs/migrations ./docs/migrations
COPY --from=build /app/prisma/migrations ./prisma/migrations
COPY --from=build /app/drizzle/manual ./drizzle/manual
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
