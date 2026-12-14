FROM node:24-bookworm-slim AS workspace
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/cli/package.json apps/cli/
COPY packages/client/package.json packages/client/
COPY packages/contracts/package.json packages/contracts/

FROM workspace AS build
RUN pnpm install --frozen-lockfile
COPY apps/web/index.html apps/web/tsconfig.json apps/web/vite.config.ts apps/web/
COPY apps/web/src/ apps/web/src/
COPY packages/client/src/ packages/client/src/
COPY packages/contracts/src/ packages/contracts/src/
COPY examples/purchase-review.json examples/
RUN pnpm build

FROM workspace AS dependencies
RUN pnpm --filter @askflow/server... install --prod --frozen-lockfile

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production ASKFLOW_HOST=0.0.0.0 ASKFLOW_DB_PATH=/data/askflow.sqlite
RUN mkdir /data && chown node:node /data
COPY --from=dependencies /app/node_modules/ node_modules/
COPY --from=dependencies /app/apps/server/node_modules/ apps/server/node_modules/
COPY --from=dependencies /app/packages/contracts/node_modules/ packages/contracts/node_modules/
COPY --from=build /app/apps/web/dist/ apps/web/dist/
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY apps/server/src/ apps/server/src/
COPY packages/contracts/package.json packages/contracts/
COPY packages/contracts/src/ packages/contracts/src/
USER node
EXPOSE 3000
CMD ["node", "apps/server/src/main.ts"]
