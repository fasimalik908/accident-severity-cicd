# CI/CD design

Three GitHub Actions workflows live in `.github/workflows/`. Branching model: `main`
(production, deploys), `develop` (integration), `feature/*` (work branches, merged into
`develop` by pull request, then `develop` into `main`).

| Workflow | File | Runs when | What it does |
|---|---|---|---|
| Backend CI (PHP) | `backend-ci.yml` | push to main/develop/feature/** or PR to main/develop **that changes `backend-php/**`** (or the workflow) | setup PHP 8.4 → `composer validate --strict` → `composer install` (cached) → `php -l` on every file → PHPStan (level 6) → PHPUnit (JUnit report) → production bundle (`--no-dev`) as artifact |
| Frontend CI (Angular) | `frontend-ci.yml` | same branches, **only changes to `frontend/**`**, `ml-service/feature_schema.json`, `ml-service/test_payload.json` (the form is generated from them) or the workflow | setup Node 22 (npm cache) → `npm ci` → ESLint → `tsc --noEmit` → unit tests → production build → `dist` artifact |
| Integration & E2E (full stack) | `integration-e2e.yml` | every push to main/develop/feature/**, PRs to main/develop, manual | `docker compose up -d --build --wait` → ml-service pytest inside its container → `tests/e2e/e2e.sh` → *(push to main only)* publish images → deploy to EC2 → live smoke + E2E test |

All workflows also have `workflow_dispatch` (manual "Run workflow" button) and a
`concurrency` group that cancels a superseded run on the same branch (never a running
deployment on `main`).

## Failure isolation (Module 1)

- The two CI workflows are **separate workflow files** with **disjoint path filters**.
  A commit that touches only `backend-php/` does not start Frontend CI at all, and the
  other way round. A commit touching both starts both, as two independent runs: each
  has its own status check, and a failure in one never cancels or fails the other.
- Each workflow has one job with its own runner, dependencies and cache (Composer vs npm).
- Test reports are uploaded with `if: always()`, so a failed run still shows the JUnit file.

## E2E gate blocks deployment (Module 3)

In `integration-e2e.yml` the jobs form a chain with `needs:`:

```
e2e  ──needs──>  publish (matrix: ml-service, backend-php, frontend)  ──needs──>  deploy
```

`tests/e2e/e2e.sh` runs with `set -euo pipefail` and exits with status 1 on the **first**
failed assertion (`FAIL ...` line plus HTTP status and body). A non-zero exit fails the
`e2e` job, so GitHub skips `publish` and `deploy`: no image is pushed and the server is
not touched. `publish` additionally runs only for `push` events on `main`.

What the E2E test covers (through nginx → PHP → ML, i.e. the same path as a browser):

1. frontend `index.html` and SPA route fallback (`/records`)
2. `/api/health` (database ok, ml_service ok), catalog (4 severity levels), feature schema (12 features)
3. registration (201, duplicate 409, invalid 422), login (200 token, wrong password 401), `/api/auth/me`
4. inference: `/api/predict` without token 401, sample payload → 201 "Severity 3" + `record_id`, invalid features → 400
5. result submission/records: list contains the new record, details keep the input and 4 probabilities summing to 1,
   another user gets 404, delete 204 then 404, logout 204 then token rejected (401)

Run it locally after `docker compose up -d --build`:

```bash
tests/e2e/e2e.sh                                  # BASE_URL defaults to http://localhost:8080
BASE_URL=http://127.0.0.1:8000 SKIP_FRONTEND=1 tests/e2e/e2e.sh   # API only
```

## Images and tags (Module 2)

Each service has its own Dockerfile (`ml-service/`, `backend-php/`, `frontend/`).
Images are `ghcr.io/<owner>/accident-severity-<service>` with three tags per push to `main`:

- `v1.0.0` — the semantic release version (`IMAGE_VERSION` in the workflow; bump it for a new release)
- `latest`
- `sha-<short commit>` — traceability to the exact commit

`compose.yaml` uses `${IMAGE_PREFIX}/accident-severity-<service>:${IMAGE_TAG}` (defaults
`ghcr.io/fasimalik908` and `v1.0.0`), so the same file builds locally
(`docker compose up -d --build`) and pulls on the server (`docker compose pull`).
All runtime configuration comes from `.env` (see `.env.example`).

## Deployment (Module 4)

The `deploy` job uses the secrets `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`. If they are not
set, it ends with the notice "Deployment skipped" instead of failing. Otherwise it streams
`infra/ec2/deploy.sh` over SSH (git pull, `docker compose pull`,
`docker compose up -d --no-build --wait`, prune) and then checks `http://<EC2_HOST>/` and
`/api/health` and runs the full E2E script against the live site. Setup guide:
`infra/ec2/README.md`.

## Reading the evidence

- **Actions tab → Backend CI (PHP) / Frontend CI (Angular):** a run per qualifying push;
  open a run for the step log (PHPStan annotations appear inline in the PR "Files changed"
  view thanks to `--error-format=github`). Artifacts: `backend-php-junit`,
  `backend-php-bundle`, `frontend-dist`.
- **Isolation demo:** push a commit that changes only a frontend file → only Frontend CI
  and Integration & E2E start; Backend CI does not appear for that commit.
- **Integration & E2E:** the run graph shows `e2e → publish (3) → deploy`. Artifact
  `e2e-report` contains the `PASS ...` lines. On a failed run, the "Dump container logs"
  step shows `docker compose logs`, and `publish`/`deploy` are marked *skipped*.
- **Packages:** GitHub profile → Packages shows the three images with tags
  `v1.0.0`, `latest`, `sha-…`.
- **Environment:** repository → Environments → `production` lists every deployment with
  its URL.
