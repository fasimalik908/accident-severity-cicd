# Capstone integration contract (architecture reference)

Repository: `~/Projects/accident-severity-cicd` (GitHub: fasimalik908/accident-severity-cicd), branch `develop`.
Deadline: 19 Dec 2026, 23:59. Brief: `DevOps_Lab_SemesterVII_Project_Final.pdf` (5 modules x 20%).

## Layout (target)

```
backend-php/     PHP 8.4 REST API (DONE: Composer, PHPUnit 19 tests, PHPStan L6, Dockerfile)
ml-service/      Python Flask + LightGBM inference (was backend/), internal only
frontend/        Angular 22 UI, served by nginx (Debian image) in Docker
dataset/         10k-row CSV sample + full 300k Parquet + data dictionary + preprocessing scripts
ansible/         inventory.ini + install_monitoring.yml (+ ansible.cfg)
infra/ec2/       EC2 bootstrap script + notes
tests/e2e/       e2e.sh (curl-based full-stack test)
paper/           Overleaf LaTeX source + Journal_Manuscript.pdf
.github/workflows/ backend-ci.yml, frontend-ci.yml, integration-e2e.yml (old ci.yml, docker-build.yml, pages.yml removed)
compose.yaml, .env.example, README.md
```

## Services (Docker Compose, network `app-net`, driver bridge)

| Service | container_name | Inside port | Published | Image |
|---|---|---|---|---|
| ml-service | research-ml-service | 5000 | none (internal only) | `${IMAGE_PREFIX}/accident-severity-ml-service:${IMAGE_TAG}` |
| backend-php | research-backend-php | 80 (Apache) | `127.0.0.1:${BACKEND_PORT:-8000}:80` | `${IMAGE_PREFIX}/accident-severity-backend-php:${IMAGE_TAG}` |
| frontend | research-frontend | 80 (nginx) | `${FRONTEND_PORT:-8080}:80` | `${IMAGE_PREFIX}/accident-severity-frontend:${IMAGE_TAG}` |

- `IMAGE_PREFIX` default `ghcr.io/fasimalik908`, `IMAGE_TAG` default `v1.0.0` (also pushed as `latest`).
- Start order: ml-service healthy -> backend-php healthy -> frontend.
- backend-php env: `ML_SERVICE_URL=http://ml-service:5000`, `ALLOWED_ORIGINS`, `TOKEN_TTL_HOURS=24`, `DB_PATH=/var/www/data/app.sqlite` (named volume `php-data`).
- frontend nginx: serves the Angular build; `location /api/` proxies to `http://backend-php:80` keeping the `/api` prefix. Same origin in production, so CORS is only needed for local `ng serve` (4200 -> 8000).
- All three runtime images are Debian-based (python:3.14-slim, php:8.4-apache, nginx:stable) so Ansible can use apt in each.
- On EC2: `FRONTEND_PORT=80`, only ports 22 and 80 open in the security group.

## PHP API (implemented in backend-php/, see backend-php/README.md)

All JSON. Errors: `{"error": "..."}` (+ `fields` on 422, ML details on 400).

| Method | Path | Auth | Success |
|---|---|---|---|
| GET | /api/health | – | 200 `{status, service:"backend-php", php_version, database:"ok", ml_service:"ok"|"unavailable"}` |
| GET | /api/catalog | – | 200 `{severity_levels:[{level,label,meaning}x4], deployed_model:{...}|null, research:{title, dataset, base_paper, deployed_model_note, paper_results:{final_model_macro_f1, final_model_accuracy, base_paper_macro_f1}}}` |
| GET | /api/catalog/features | – | 200 feature schema (same as ml-service/feature_schema.json) |
| POST | /api/auth/register | – | 201 `{id,name,email,created_at}`; 409 duplicate; 422 `{error, fields}` (name 2-100, email valid, password >= 8) |
| POST | /api/auth/login | – | 200 `{token, token_type:"Bearer", expires_at, user:{id,name,email,created_at}}`; 401 |
| GET | /api/auth/me | Bearer | 200 user |
| POST | /api/auth/logout | Bearer | 204 |
| POST | /api/predict | Bearer | 201 `{record_id, created_at, prediction, label, classes, probabilities, task, model_version, disclaimer}`; 400 passthrough from model validation; 401; 503 ML down |
| GET | /api/records?page=&per_page= | Bearer | 200 `{items:[{id,prediction,label,model_version,created_at}], page, per_page, total}` newest first |
| GET | /api/records/{id} | Bearer | 200 `{id,input,prediction,label,classes,probabilities,model_version,created_at}`; 404 if not owner |
| DELETE | /api/records/{id} | Bearer | 204; 404 |

Sample valid input: `ml-service/test_payload.json` -> "Severity 3".

## CI/CD

- `backend-ci.yml`: paths `backend-php/**` + itself. setup-php 8.4, composer validate/install, `php -l`, PHPStan, PHPUnit (JUnit report), archive artifacts.
- `frontend-ci.yml`: paths `frontend/**`, `ml-service/feature_schema.json`, `ml-service/test_payload.json` + itself. npm ci, lint (ESLint), `tsc --noEmit`, unit tests, production build, upload dist.
- `integration-e2e.yml`: compose up whole stack -> ml-service API tests in container -> `tests/e2e/e2e.sh` -> (push to main only) publish images to GHCR (`v1.0.0`, `latest`, `sha-<short>`) -> deploy to EC2 over SSH -> live smoke test. Publish/deploy `needs:` the E2E job, so a failing assertion blocks deployment.
- Secrets for deploy: `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`.
- Triggers: branches `main`, `develop`, `feature/**`, PRs to main/develop, `workflow_dispatch`.
