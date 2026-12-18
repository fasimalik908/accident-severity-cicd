#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 / 26.04 EC2 instance for the platform.
# Run as the default "ubuntu" user (it uses sudo):
#
#   curl -fsSL https://raw.githubusercontent.com/fasimalik908/accident-severity-cicd/main/infra/ec2/bootstrap.sh | bash
#   # or, after copying the file:  bash bootstrap.sh
#
# What it does:
#   1. installs Docker Engine + the Docker Compose plugin from Docker's official apt repo
#   2. adds the current user to the "docker" group
#   3. creates a 2 GB swapfile if there is no swap (t3.micro has only 1 GB RAM)
#   4. clones the repository and creates .env (FRONTEND_PORT=80, ALLOWED_ORIGINS=http://<public-ip>)
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/fasimalik908/accident-severity-cicd.git}"
APP_DIR="${APP_DIR:-$HOME/accident-severity-cicd}"
BRANCH="${BRANCH:-main}"

log() { printf '\n==> %s\n' "$*"; }

if [[ "$(id -u)" -eq 0 ]]; then
  echo "Run this as the normal 'ubuntu' user (not root); it calls sudo when needed." >&2
  exit 1
fi

log "Installing base packages"
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl git gnupg jq

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  log "Installing Docker Engine and the Compose plugin (official Docker apt repository)"
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  codename="$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")"
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${codename} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  log "Docker is already installed"
fi
sudo systemctl enable --now docker

if ! grep -qw docker <<< "$(id -nG "$USER")"; then
  log "Adding $USER to the docker group"
  sudo usermod -aG docker "$USER"
fi

if [[ -z "$(swapon --show --noheadings)" ]]; then
  log "Creating a 2 GB swapfile"
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
else
  log "Swap already configured"
fi

if [[ -d "$APP_DIR/.git" ]]; then
  log "Repository already cloned in $APP_DIR"
else
  log "Cloning $REPO_URL into $APP_DIR"
  git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

log "Detecting the public IPv4 address (IMDSv2)"
PUBLIC_IP=""
if IMDS_TOKEN="$(curl -fsS -m 5 -X PUT http://169.254.169.254/latest/api/token \
      -H 'X-aws-ec2-metadata-token-ttl-seconds: 300')"; then
  PUBLIC_IP="$(curl -fsS -m 5 -H "X-aws-ec2-metadata-token: $IMDS_TOKEN" \
      http://169.254.169.254/latest/meta-data/public-ipv4 || true)"
fi
PUBLIC_IP="${PUBLIC_IP:-$(curl -fsS -m 5 https://checkip.amazonaws.com || echo localhost)}"
PUBLIC_IP="$(printf '%s' "$PUBLIC_IP" | tr -d '[:space:]')"
echo "Public IP: $PUBLIC_IP"

cd "$APP_DIR"
if [[ -f .env ]]; then
  log ".env already exists, leaving it unchanged"
else
  log "Creating .env from .env.example"
  cp .env.example .env
  sed -i "s|^FRONTEND_PORT=.*|FRONTEND_PORT=80|" .env
  sed -i "s|^ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=http://${PUBLIC_IP}|" .env
fi
grep -E '^(IMAGE_PREFIX|IMAGE_TAG|FRONTEND_PORT|ALLOWED_ORIGINS)=' .env

cat <<EOF

============================================================
Bootstrap finished.

Next steps:
  1. Log out and back in (or run: newgrp docker) so the docker group applies.
  2. Start the platform:
       cd $APP_DIR
       ./infra/ec2/deploy.sh                 # pulls the images from GHCR
     (or build on the server: BUILD_LOCALLY=1 ./infra/ec2/deploy.sh)
  3. Open http://${PUBLIC_IP}/ in a browser.
  4. Check: docker compose ps
============================================================
EOF
