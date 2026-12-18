# backend-php: PHP REST API

The main API of the platform. It handles users and sessions (bearer tokens), stores
prediction records in SQLite, and forwards prediction requests to the internal Python
ML service (`ml-service/`, LightGBM model). The Angular UI only talks to this API.

```
Angular UI  →  backend-php (PHP 8.4, this folder)  →  ml-service (Flask + LightGBM, internal only)
                    └─ SQLite: users, api_tokens, prediction_records
```

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | PHP, database and ML-service status |
| GET | `/api/catalog` | – | Severity levels, deployed model, research summary |
| GET | `/api/catalog/features` | – | Input-feature schema (from the ML service) |
| POST | `/api/auth/register` | – | Create user `{name, email, password}` |
| POST | `/api/auth/login` | – | Returns a bearer token |
| GET | `/api/auth/me` | Bearer | Current user |
| POST | `/api/auth/logout` | Bearer | Revoke the token |
| POST | `/api/predict` | Bearer | Send the 12 at-onset features, get the severity, save a record |
| GET | `/api/records?page=&per_page=` | Bearer | The user's prediction history (newest first) |
| GET | `/api/records/{id}` | Bearer | Record details (input, probabilities) |
| DELETE | `/api/records/{id}` | Bearer | Delete one of the user's records |

Errors are JSON: `{"error": "..."}` with 400, 401, 404, 405, 409, 422, 502 or 503.
Users can only see their own records. Passwords are stored with `password_hash`,
tokens only as SHA-256 hashes.

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `DB_PATH` | `var/app.sqlite` | SQLite file |
| `ML_SERVICE_URL` | `http://127.0.0.1:5000` | Python ML service |
| `ALLOWED_ORIGINS` | `http://localhost:4200,http://127.0.0.1:4200` | CORS allow-list (comma separated) |
| `TOKEN_TTL_HOURS` | `24` | Token lifetime |

## Run locally

```bash
cd backend-php
composer install
composer lint     # php -l on every file
composer stan     # PHPStan (level 6)
composer test     # PHPUnit

# ML service in another terminal (from the repository root):
#   .venv/bin/python ml-service/app.py
php -S 127.0.0.1:8000 -t public public/index.php
```

## Quick demo with curl

```bash
API=http://127.0.0.1:8000/api
curl -s $API/health
curl -s -X POST $API/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Demo User","email":"demo@example.com","password":"secret123"}'
TOKEN=$(curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"secret123"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
curl -s -X POST $API/predict -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  --data @../ml-service/test_payload.json
curl -s $API/records -H "Authorization: Bearer $TOKEN"
curl -s $API/records/1 -H "Authorization: Bearer $TOKEN"
```
