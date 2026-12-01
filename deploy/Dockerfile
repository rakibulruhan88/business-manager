FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
# CPU only: skip the GPU download for invoice OCR.
ENV ONNXRUNTIME_NODE_INSTALL=skip ONNXRUNTIME_NODE_INSTALL_CUDA=skip
WORKDIR /srv/versity
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/contracts/package.json packages/contracts/
# Dev dependencies stay: the API runs with tsx and migrations need the Prisma CLI.
RUN npm ci --workspace @versity/api --workspace @versity/contracts --include=dev --no-audit --no-fund
COPY packages/contracts packages/contracts
COPY apps/api apps/api
# Prisma generate only checks the database name; nothing connects here.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/versity_business_management npm run db:generate \
  && chmod a+r package.json package-lock.json && chmod -R a+rX apps packages \
  && mkdir -p /srv/versity-storage && chown -R node:node /srv/versity-storage
ENV NODE_ENV=production
USER node
WORKDIR /srv/versity/apps/api
EXPOSE 3100
CMD ["node", "--import", "tsx", "src/main.ts"]
