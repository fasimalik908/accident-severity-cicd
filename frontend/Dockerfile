# Angular frontend for the US accident severity platform, served by nginx.
#
# Build (compose.yaml passes the extra context):
#   additional_contexts:
#     ml: ./ml-service
# The form is generated at build time from ml-service/feature_schema.json and
# ml-service/test_payload.json, imported via ../../../ml-service/ from src/app.

# ---- Stage 1: build the production bundle (Debian-based Node 22) ----
FROM node:22-bookworm-slim AS build

ENV NG_CLI_ANALYTICS=false \
    CI=true

WORKDIR /app/frontend
COPY package.json package-lock.json ./
# Retries make the install robust to short network drops; the cache mount speeds up rebuilds.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000

COPY --from=ml feature_schema.json test_payload.json /app/ml-service/
COPY . .
RUN npm run build

# ---- Stage 2: serve with nginx (Debian, so Ansible can use apt) ----
FROM nginx:stable

# curl for the HEALTHCHECK (installed only if the base image does not ship it).
RUN if ! command -v curl >/dev/null 2>&1; then \
      apt-get update \
      && apt-get install -y --no-install-recommends curl \
      && rm -rf /var/lib/apt/lists/*; \
    fi

# Where /api/ is proxied to (the PHP service on the Compose network).
ENV BACKEND_UPSTREAM=http://backend-php:80

COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist/frontend/browser /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD curl -fsS http://127.0.0.1/healthz || exit 1
