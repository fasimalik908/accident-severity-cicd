#!/usr/bin/env bash
# Deploy / update the platform on the EC2 instance (pull images from GHCR, restart).
#
# Used by .github/workflows/integration-e2e.yml (streamed over SSH with GHCR_USER and
# GHCR_TOKEN exported) and can be run by hand on the server:
#   ~/accident-severity-cicd/infra/ec2/deploy.sh
#
# Optional environment variables:
#   APP_DIR     checkout on the server   (default ~/accident-severity-cicd)
#   BRANCH      branch to deploy         (default main)
#   GHCR_USER / GHCR_TOKEN   registry login (only needed for private images)
#   BUILD_LOCALLY=1          build on the server instead of pulling (slow on t3.micro)
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/accident-severity-cicd}"
BRANCH="${BRANCH:-main}"

log() { printf '\n==> %s\n' "$*"; }

cd "$APP_DIR"

log "Updating the repository ($BRANCH)"
git fetch --prune origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"
git log -1 --oneline

if [[ ! -f .env ]]; then
  log ".env missing: creating it from .env.example with FRONTEND_PORT=80"
  cp .env.example .env
  sed -i 's/^FRONTEND_PORT=.*/FRONTEND_PORT=80/' .env
fi

if [[ -n "${GHCR_TOKEN:-}" ]]; then
  log "Logging in to ghcr.io as ${GHCR_USER:-github}"
  printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "${GHCR_USER:-github}" --password-stdin
fi

if [[ "${BUILD_LOCALLY:-0}" == "1" ]]; then
  log "Building images on the server"
  docker compose up -d --build --wait --wait-timeout 600
else
  log "Pulling images"
  docker compose pull
  log "Starting the stack"
  docker compose up -d --no-build --wait --wait-timeout 300
fi

if [[ -n "${GHCR_TOKEN:-}" ]]; then
  # The CI token expires with the workflow run; do not leave it on the server.
  docker logout ghcr.io >/dev/null 2>&1 || true
fi

log "Removing dangling images"
docker image prune -f

log "Status"
docker compose ps
# </dev/null: when this script is streamed over "ssh ... bash -s", exec must not eat stdin.
docker compose exec -T backend-php curl -fsS http://127.0.0.1/api/health </dev/null && echo
