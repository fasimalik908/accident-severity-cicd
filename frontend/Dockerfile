# Angular frontend (development server) for the US accident Severity classifier.
# Node 22 matches the CI and GitHub Pages workflows.
# Build with the extra context "backend" (see compose.yaml): the form is generated
# from backend/feature_schema.json and backend/test_payload.json at build time.
FROM node:22-alpine

ENV NG_CLI_ANALYTICS=false \
    CI=true

WORKDIR /app/frontend
COPY package*.json ./
# Retries make the install robust to short network drops; the cache mount speeds up rebuilds.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

COPY . .
COPY --from=backend feature_schema.json test_payload.json /app/backend/

EXPOSE 4200
# 0.0.0.0 makes the dev server reachable from outside the container.
# proxy.docker.json forwards /api/* to the "backend" service on the Compose network.
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--port", "4200", "--proxy-config", "proxy.docker.json"]
