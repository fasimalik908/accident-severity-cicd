# US-Accidents Severity: Multi-Technology DevOps & Reproducible Research Platform

[![Backend CI (PHP)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/backend-ci.yml/badge.svg?branch=develop)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/backend-ci.yml)
[![Frontend CI (Angular)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/frontend-ci.yml/badge.svg?branch=develop)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/frontend-ci.yml)
[![Integration & E2E (full stack)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/integration-e2e.yml/badge.svg?branch=develop)](https://github.com/fasimalik908/accident-severity-cicd/actions/workflows/integration-e2e.yml)

Semester research project turned into a containerised, multi-technology system: an **Angular** UI talks to a **PHP REST API**, which handles users, sessions and prediction records and calls the **Python/LightGBM** research model as an internal microservice. Everything runs with **Docker Compose**, is checked by **three GitHub Actions pipelines**, is deployed to **AWS EC2**, and is configured at runtime with **Ansible**.

| | |
|---|---|
| Student | Muhammad Fasihullah · 233138 · BSSE-F23-A · Department of Creative Technologies, FCAI, Air University |
| Course | DevOps Lab, Semester VII (Fall 2026) |
| Repository | https://github.com/fasimalik908/accident-severity-cicd |
| Branches | `main` (release), `develop` (integration), `feature/*` (one per work package) |

> **Teaching/research prototype only.** Predictions are not reliable enough for operational, safety, emergency-response or insurance decisions. See [Limitations](#limitations).

## Contents

1. [Research contribution & dataset](#1-research-contribution--dataset)
2. [Multi-technology architecture](#2-multi-technology-architecture)
3. [Local & Docker Compose guide](#3-local--docker-compose-guide)
4. [Decoupled & combined CI/CD](#4-decoupled--combined-cicd)
5. [AWS EC2 & Ansible](#5-aws-ec2--ansible)
6. [Research manuscript & citation](#6-research-manuscript--citation)
7. [Repository structure](#repository-structure) · [Limitations](#limitations) · [Versions](#versions)

---

## 1. Research contribution & dataset

**Title.** *Leakage-Aware, Cost-Sensitive Prediction of Accident Severity at Onset with Temporal Validation: Revisiting WCFR Feature Selection on the US-Accidents Dataset* (M. Fasihullah, A. J. Peerzada; prepared for MDPI *Electronics*).

**Problem.** Predict the traffic-impact severity (1–4) of a US road accident from information available when it is first reported. Published results on US-Accidents are often optimistic because they use post-event fields, ignore the strong class imbalance and evaluate on random splits of data that drift over time.

**Baseline paper.** Alobidan, Y.A.; Li, A.; Soh, B.; Almudayni, Z. *Feature Selection for Accident Severity Modeling: A WCFR-Based Analysis on the U.S. Accidents Dataset.* Electronics 2026, 15(6), 1308. https://doi.org/10.3390/electronics15061308

**Novel contribution (approved).**
- **Leakage control:** only at-onset features (end time, end coordinates, distance and duration removed); WCFR re-run under this setting, with zero-aware discretisation for zero-inflated features such as precipitation.
- **Cost-sensitive decisions:** per-class decision thresholds tuned on validation data, combined with a tuned class-weight strength.
- **New at-onset features:** road type parsed from the street name and out-of-fold location target encoding, with an ablation study.
- **Temporal validation:** train 2016–2020, validate 2021, test 2022–2023, showing how much random splits overestimate performance (label drift).

**Results from the paper** (300,000-record sample, test set, five seeds):

| Model | Macro-F1 (%) | Accuracy (%) |
|---|---:|---:|
| Base paper, WCFR + XGBoost (uses post-event features, cross-validation) | 54.76 | 83.70 |
| At-onset LightGBM, untuned (our baseline) | 43.41 | 84.40 |
| + per-class thresholds | 50.19 | 82.13 |
| + hyper-parameter tuning | 53.22 ± 0.24 | 83.69 ± 0.30 |
| **+ road-type and location features (final)** | **58.44 ± 0.32** | **87.27 ± 0.30** |
| Temporal split (train 2016–2020, test 2022–2023), temporal-tuned | 44.87 ± 0.18 | 89.24 ± 0.53 |

**Model deployed in this system.** The containerised service runs the smaller **12-input at-onset LightGBM model** from the course project (`ml-service/models/model_bundle.joblib`, `class_weight="balanced"`). Test split of 60,000 rows: accuracy 0.5681, Macro-F1 0.3826, balanced accuracy 0.6509 ([`docs/evidence/model_metrics.txt`](docs/evidence/model_metrics.txt)). Deploying the final 58.44 % model is future work.

**Dataset** ([`dataset/`](dataset/README.md)): US-Accidents 2016–2023 (Moosavi et al.; Kaggle `sobhanmoosavi/us-accidents`; CC BY-NC-SA 4.0). The research sample has 300,000 records drawn at random (seed 42) with equal draws from each of the seven data shards.

| File | Content |
|---|---|
| `dataset/us_accidents_300k_sample.parquet` | Full 300k sample used in the paper (46 columns, 35 MB) |
| `dataset/us_accidents_sample_10k.csv` | 10,000-row CSV sample, stratified by severity (seed 42), same class shares |
| `dataset/DATA_DICTIONARY.md` | All 46 columns: type, meaning, missing %, post-event flags, model inputs |
| `dataset/scripts/` | Sampling and preprocessing scripts (provenance headers) |

Class distribution: Severity 1 0.87 %, 2 79.64 %, 3 16.87 %, 4 2.62 %.

## 2. Multi-technology architecture

```text
 Browser ──HTTP──► frontend  (nginx:stable + Angular 22 build)          port 8080 local / 80 on EC2
                     │  /api/* reverse proxy (same origin, no CORS needed in production)
                     ▼
                   backend-php  (php:8.4-apache, Composer)                127.0.0.1:8000 only
                     │  users, bearer tokens, prediction records ──► SQLite (volume php-data)
                     │  HTTP on the internal network: http://ml-service:5000
                     ▼
                   ml-service  (python:3.14-slim, Flask + LightGBM)       no published port
                                 all three on the Docker bridge network "app-net"
```

- **Angular → PHP:** the UI calls only `/api/...`. In Docker, nginx forwards `/api/` to `http://backend-php:80`. During development (`ng serve` on 4200), `proxy.conf.json` forwards to PHP on 8000, and PHP also has a CORS allow-list (`ALLOWED_ORIGINS`).
- **PHP → Python:** `POST /api/predict` checks the bearer token, forwards the 12 input features to `ml-service` with cURL, stores the result as a record of the user and returns it. If the ML service is down, PHP answers 503 instead of failing.
- **Single contract:** `ml-service/feature_schema.json` drives the Flask validation and the Angular form (imported at build time); PHP exposes it at `/api/catalog/features`.

PHP API (details in [`backend-php/README.md`](backend-php/README.md)):

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | PHP, database and ML-service status |
| GET | `/api/catalog` · `/api/catalog/features` | – | Severity levels, model and research summary · input schema |
| POST | `/api/auth/register` · `/api/auth/login` | – | Create user · get bearer token |
| GET / POST | `/api/auth/me` · `/api/auth/logout` | Bearer | Current user · revoke token |
| POST | `/api/predict` | Bearer | Predict severity and save a record (201) |
| GET / DELETE | `/api/records`, `/api/records/{id}` | Bearer | Own prediction history, details, delete |

Security: bcrypt password hashes, random 256-bit tokens stored only as SHA-256 hashes (24 h expiry), prepared statements everywhere, records scoped to their owner (404 for other users), generic login error messages.

## 3. Local & Docker Compose guide

**Prerequisites:** Docker Desktop (Engine + Compose v2). For running without Docker: PHP ≥ 8.3 with Composer, Node.js 22, Python 3.14.

### Docker Compose (one command)

```bash
git clone https://github.com/fasimalik908/accident-severity-cicd.git
cd accident-severity-cicd
cp .env.example .env              # optional: every variable has a default
docker compose up -d --build      # builds the three images and starts them in order
docker compose ps                 # research-ml-service, research-backend-php, research-frontend: (healthy)
```

Open http://localhost:8080 → **Register** → **Log in** → **Fill sample values** → **Predict** (sample input gives *Severity 3*) → **History**. Stop with `docker compose down` (add `-v` to delete the database volume).

| Variable (`.env`) | Default | Meaning |
|---|---|---|
| `IMAGE_PREFIX`, `IMAGE_TAG` | `ghcr.io/fasimalik908`, `v1.0.0` | Image names and semantic version tag (CI also pushes `latest`, `sha-<commit>`) |
| `FRONTEND_PORT` | `8080` | Public port of nginx (80 on EC2) |
| `BACKEND_PORT` | `8000` | PHP API on 127.0.0.1 (debugging only) |
| `ML_SERVICE_URL` | `http://ml-service:5000` | Where PHP finds the model service |
| `ALLOWED_ORIGINS` | `http://localhost:4200,…` | CORS allow-list for `ng serve` |
| `TOKEN_TTL_HOURS`, `DB_PATH` | `24`, `/var/www/data/app.sqlite` | Token lifetime, SQLite file in the `php-data` volume |
| `BACKEND_UPSTREAM` | `http://backend-php:80` | nginx `/api/` target |

All values are documented in [`.env.example`](.env.example); no secrets are committed.

### Without Docker (three terminals)

```bash
# 1. ML service (port 5000)
python -m venv .venv && . .venv/bin/activate && pip install -r ml-service/requirements.txt
python ml-service/app.py

# 2. PHP API (port 8000)
cd backend-php && composer install
php -S 127.0.0.1:8000 -t public public/index.php

# 3. Angular (port 4200, proxies /api to PHP)
cd frontend && npm ci && npx ng serve
```

### Tests

```bash
cd backend-php && composer lint && composer stan && composer test     # php -l, PHPStan L6, PHPUnit (19 tests)
cd frontend && npm run lint && npm run typecheck && npm test -- --watch=false && npm run build   # 48 tests
python -m pytest -q ml-service/tests                                    # 14 tests
BASE_URL=http://localhost:8080 bash tests/e2e/e2e.sh                     # 19 E2E assertions on the running stack
```

## 4. Decoupled & combined CI/CD

| Pipeline | File | Runs when | Steps |
|---|---|---|---|
| 1. Backend CI (PHP) | [`backend-ci.yml`](.github/workflows/backend-ci.yml) | only `backend-php/**` changes | setup PHP 8.4 → `composer validate` → `composer install` → `php -l` → PHPStan → PHPUnit (JUnit report) → production bundle artifact |
| 2. Frontend CI (Angular) | [`frontend-ci.yml`](.github/workflows/frontend-ci.yml) | only `frontend/**` (and the two schema files) change | Node 22 → `npm ci` → ESLint → `tsc --noEmit` → unit tests → production build → dist artifact |
| 3. Integration & E2E | [`integration-e2e.yml`](.github/workflows/integration-e2e.yml) | every push / PR | `docker compose up --build --wait` → ml-service tests in its container → `tests/e2e/e2e.sh` → **on `main` only:** push images to GHCR → deploy to EC2 → live E2E |

- **Failure isolation:** pipelines 1 and 2 are separate workflows with path filters, so a PHP failure never runs, blocks or marks the frontend pipeline (and the reverse).
- **Quality gate:** `publish` and `deploy` have `needs:` on the E2E job; one failed assertion stops the run before any image is pushed or the server is touched.
- Details: [`docs/capstone/CICD.md`](docs/capstone/CICD.md). Evidence (green runs, logs): [`docs/evidence/`](docs/evidence/).

## 5. AWS EC2 & Ansible

**EC2 deployment** (step-by-step guide: [`infra/ec2/README.md`](infra/ec2/README.md)): Ubuntu instance with Docker Engine and the Compose plugin (`infra/ec2/bootstrap.sh`), the stack pulled from GHCR and started with `docker compose up -d` (`infra/ec2/deploy.sh`), publicly reachable on port 80. Deployment from GitHub Actions uses the secrets `EC2_HOST`, `EC2_USER` and `EC2_SSH_KEY`.

Security group inbound rules (least privilege):

| Type | Port | Source | Why |
|---|---|---|---|
| SSH | 22 | 0.0.0.0/0 (key-only login) | Administration and the GitHub Actions deploy job |
| HTTP | 80 | 0.0.0.0/0 | Public web interface (nginx); PHP and Python are not exposed |

**Live deployment:** http://3.110.84.204

| Item | Value |
|---|---|
| Instance | t3.micro, region `ap-south-1` (Mumbai), Ubuntu 26.04 LTS x86_64, 2 vCPU, 908 MiB RAM + 2 GiB swap, 20 GiB disk |
| Runtime | Docker 29.10.2, Docker Compose v5.8.1; images `ghcr.io/fasimalik908/accident-severity-*:v1.0.0` |
| Container memory (idle) | frontend 9.5 MiB · backend-php 43.9 MiB · ml-service 67.8 MiB |
| Image sizes | frontend 251 MB · backend-php 756 MB · ml-service 744 MB |
| Response time from Islamabad (mean of 10) | `/` 0.14 s · `/api/health` 0.17 s |
| Live E2E (from outside AWS) | 19/19 assertions passed; ports 5000, 8000 and 8080 unreachable from the internet |

Evidence: [`docs/evidence/capstone/`](docs/evidence/capstone/) (`ec2_status.txt`, `e2e_live_ec2.txt`, `ansible_ec2_runs.txt`).

**Ansible** ([`ansible/`](ansible/README.md)): `inventory.ini` targets the three running containers with the `community.docker.docker` connection plugin; `install_monitoring.yml` installs and verifies `curl`, `htop`, `net-tools` and `procps` in every container in one run and is idempotent.

```bash
cd ansible
ansible-playbook install_monitoring.yml      # run 1: installs (changed=2 per container)
ansible-playbook install_monitoring.yml      # run 2: changed=0 (idempotent)
```

Recorded runs (18 Dec 2026), the same result locally on Docker Desktop and on EC2 (`DOCKER_HOST=ssh://ubuntu@3.110.84.204`, full log in `docs/evidence/capstone/ansible_ec2_runs.txt`):

```text
Run 1   research-backend-php : ok=6 changed=2 failed=0 skipped=1
        research-frontend    : ok=6 changed=2 failed=0 skipped=1
        research-ml-service  : ok=6 changed=2 failed=0 skipped=1
Run 2   research-backend-php : ok=6 changed=0 failed=0 skipped=1
        research-frontend    : ok=6 changed=0 failed=0 skipped=1
        research-ml-service  : ok=6 changed=0 failed=0 skipped=1
```

## 6. Research manuscript & citation

The LaTeX source (Overleaf, official MDPI template) and the compiled PDF are in [`paper/`](paper/). Target journal: **MDPI *Electronics*** (the journal of the baseline paper). The manuscript includes a *System Architecture, DevOps Pipeline & Reproducibility* section describing this repository.

```bibtex
@unpublished{fasihullah2026leakage,
  author = {Fasihullah, Muhammad and Peerzada, Ali Javed},
  title  = {Leakage-Aware, Cost-Sensitive Prediction of Accident Severity at Onset with
            Temporal Validation: Revisiting {WCFR} Feature Selection on the {US-Accidents} Dataset},
  note   = {Manuscript prepared for Electronics (MDPI)},
  year   = {2026}
}
```

---

## Repository structure

```text
accident-severity-cicd/
├── backend-php/            PHP REST API (Composer, PHPUnit, PHPStan, Dockerfile, .dockerignore)
├── ml-service/             Python Flask + LightGBM inference microservice (internal only)
├── frontend/               Angular 22 UI, nginx config, Dockerfile, ESLint, unit tests
├── dataset/                10k CSV sample, 300k Parquet sample, data dictionary, scripts
├── ansible/                inventory.ini, install_monitoring.yml, ansible.cfg
├── infra/ec2/              bootstrap.sh, deploy.sh, AWS guide
├── tests/e2e/e2e.sh        full-stack E2E test (curl)
├── .github/workflows/      backend-ci.yml, frontend-ci.yml, integration-e2e.yml
├── paper/                  LaTeX manuscript + compiled PDF
├── docs/                   capstone notes, evidence, troubleshooting
├── notebooks/              training script of the deployed model
├── compose.yaml            three services on the app-net bridge network
└── .env.example            documented configuration (no secrets)
```

## Limitations

- The deployed 12-input model favours recall on rare classes (`class_weight="balanced"`): its accuracy (0.568) is below always predicting Severity 2 (0.796), and Severity 1 and 4 precision is low. The paper's final model performs much better but is not deployed yet.
- Severity in US-Accidents measures traffic impact, not injury, and labels drift strongly over time and between data providers (see the paper).
- `State` and `Weather_Condition` accept only values seen in training.
- Prototype hardening still missing: HTTPS, login rate limiting, refresh tokens (the token is kept in browser localStorage), and SQLite limits the API to one server.

## Versions

| Component | Version |
|---|---|
| PHP / Composer / PHPUnit / PHPStan | 8.4 (Docker) / 2 / 12.5 / 2.1 |
| Angular / Node.js / ESLint | 22.2 / 22 / 10 |
| Python / Flask / scikit-learn / LightGBM | 3.14 / 3.1.3 / 1.9.1 / 4.7.0 |
| nginx / Apache | nginx:stable / php:8.4-apache |
| Docker Engine / Compose | 29 / v2 |
| Ansible core / community.docker | 2.22 / 5.4 |

Earlier lab notes: [`docs/troubleshooting.md`](docs/troubleshooting.md), [`docs/demo_cheatsheet.md`](docs/demo_cheatsheet.md).
