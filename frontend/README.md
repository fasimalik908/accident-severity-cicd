# Frontend (Angular 22)

User interface of the accident severity platform. It talks only to the PHP REST API
(`backend-php/`), never directly to the ML service.

| Route | Auth | Page |
|---|---|---|
| `/login`, `/register` | – | Sign in / create an account (token stored in localStorage) |
| `/predict` | yes | 12-input form generated from `ml-service/feature_schema.json`; result + link to the saved record |
| `/records` | yes | Prediction history with pagination |
| `/records/:id` | yes | Input table, probability per class, delete |
| `/about` | – | Severity level meanings and research results (`GET /api/catalog`) |

An HTTP interceptor adds `Authorization: Bearer <token>`; a 401 clears the session and opens `/login`.

The form schema and the "Fill sample values" example are imported at build time from
`../ml-service/feature_schema.json` and `../ml-service/test_payload.json`.

## Development

Requires Node 22. Start the PHP API on `127.0.0.1:8000` first (see `backend-php/README.md`), then:

```bash
npm ci
npx ng serve            # http://localhost:4200, /api/* is proxied to http://127.0.0.1:8000 (proxy.conf.json)
```

## Quality checks (same as CI)

```bash
npm run lint                  # ESLint (angular-eslint, flat config: eslint.config.js)
npm run typecheck             # tsc --noEmit -p tsconfig.app.json
npm test -- --watch=false     # Vitest unit tests (services, interceptor, guards, pages)
npm run build                 # production build -> dist/frontend/browser
```

## Docker

`Dockerfile` is a multi-stage build: `node:22-bookworm-slim` runs `npm ci` and `npm run build`,
then `nginx:stable` (Debian) serves `dist/frontend/browser` with an SPA fallback and proxies
`/api/` to `${BACKEND_UPSTREAM}` (default `http://backend-php:80`, `/api` prefix kept).
The nginx config is `nginx/default.conf.template` (rendered by the image's envsubst step).
`GET /healthz` is used by the container HEALTHCHECK.

The build needs the extra context `ml` (the `ml-service/` folder). Compose passes it with
`additional_contexts: { ml: ./ml-service }`; by hand:

```bash
docker build --build-context ml=../ml-service -t accident-severity-frontend .
```
