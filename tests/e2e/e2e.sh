#!/usr/bin/env bash
# End-to-end test of the whole platform through the public entry point:
#   curl -> frontend (nginx + Angular) -> /api/ proxy -> backend-php -> ml-service
#
# Usage:
#   tests/e2e/e2e.sh                               # BASE_URL=http://localhost:8080
#   BASE_URL=http://<ec2-public-ip> tests/e2e/e2e.sh
#
# Optional: SKIP_FRONTEND=1 (API only), PAYLOAD_FILE, CURL_TIMEOUT.
# Needs: bash, curl, jq. Exits non-zero on the first failed assertion, which is
# what blocks the publish/deploy jobs in .github/workflows/integration-e2e.yml.
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
BASE_URL="${BASE_URL%/}"
API="${BASE_URL}/api"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD_FILE="${PAYLOAD_FILE:-${SCRIPT_DIR}/../../ml-service/test_payload.json}"
CURL_TIMEOUT="${CURL_TIMEOUT:-30}"

for tool in curl jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "FAIL: '$tool' is required" >&2; exit 2; }
done
[[ -r "$PAYLOAD_FILE" ]] || { echo "FAIL: payload file not found: $PAYLOAD_FILE" >&2; exit 2; }

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
BODY_FILE="$TMP_DIR/body"

PASSED=0
STATUS=""
BODY=""

pass() { PASSED=$((PASSED + 1)); printf 'PASS  %s\n' "$1"; }
fail() {
  printf 'FAIL  %s\n' "$1" >&2
  printf '      HTTP status: %s\n' "${STATUS:-n/a}" >&2
  printf '      Body: %.600s\n' "${BODY:-}" >&2
  printf '\n%d assertion(s) passed before the failure. E2E FAILED.\n' "$PASSED" >&2
  exit 1
}

# request METHOD URL [JSON_BODY|@file] [TOKEN]  -> sets STATUS and BODY
request() {
  local method="$1" url="$2" data="${3:-}" token="${4:-}"
  local args=(-sS -o "$BODY_FILE" -w '%{http_code}' -X "$method" --max-time "$CURL_TIMEOUT"
              -H 'Accept: application/json')
  if [[ -n "$data" ]]; then
    args+=(-H 'Content-Type: application/json' --data-binary "$data")
  fi
  if [[ -n "$token" ]]; then
    args+=(-H "Authorization: Bearer $token")
  fi
  rm -f "$BODY_FILE"
  # On a connection error curl prints 000 for %{http_code} and exits non-zero.
  STATUS="$(curl "${args[@]}" "$url" || true)"
  STATUS="${STATUS:-000}"
  BODY="$(cat "$BODY_FILE" 2>/dev/null || true)"
}

expect_status() { # expect_status CODE DESCRIPTION
  [[ "$STATUS" == "$1" ]] || fail "$2 (expected HTTP $1)"
}

expect_jq() { # expect_jq FILTER DESCRIPTION  (filter must evaluate to true)
  jq -e "$1" >/dev/null 2>&1 <<<"$BODY" || fail "$2 (jq: $1)"
}

json_get() { jq -r "$1" <<<"$BODY"; }

echo "E2E target: $BASE_URL"
echo "------------------------------------------------------------"

# --- Frontend (nginx + Angular) ------------------------------------------------
# SKIP_FRONTEND=1 runs only the API assertions (e.g. directly against backend-php).
if [[ "${SKIP_FRONTEND:-0}" == "1" ]]; then
  echo "SKIP  frontend checks (SKIP_FRONTEND=1)"
else
request GET "$BASE_URL/"
expect_status 200 "frontend index.html is served"
grep -qi '<app-root' <<<"$BODY" || fail "frontend index.html contains <app-root>"
pass "GET / -> 200, Angular index.html (<app-root>)"

request GET "$BASE_URL/records"
expect_status 200 "SPA route fallback /records"
grep -qi '<app-root' <<<"$BODY" || fail "SPA route /records falls back to index.html"
pass "GET /records -> 200, SPA fallback to index.html"
fi

# --- Health and catalog -----------------------------------------------------------
request GET "$API/health"
expect_status 200 "GET /api/health"
expect_jq '.status == "ok" and .database == "ok" and .ml_service == "ok"' "health reports php, database and ml_service ok"
pass "GET /api/health -> ok (database ok, ml_service ok)"

request GET "$API/catalog"
expect_status 200 "GET /api/catalog"
expect_jq '(.severity_levels | length) == 4' "catalog has 4 severity levels"
pass "GET /api/catalog -> 4 severity levels"

request GET "$API/catalog/features"
expect_status 200 "GET /api/catalog/features"
expect_jq '(.features | length) == 12' "feature schema has 12 features"
pass "GET /api/catalog/features -> 12 input features"

# --- Registration and login -----------------------------------------------------
STAMP="$(date +%s)-$$-${RANDOM}"
EMAIL="e2e-${STAMP}@example.com"
EMAIL2="e2e-other-${STAMP}@example.com"
PASSWORD="E2e-secret-123"
REGISTER_BODY="$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" '{name:"E2E User", email:$e, password:$p}')"

request POST "$API/auth/register" "$REGISTER_BODY"
expect_status 201 "register a new user"
expect_jq '.id != null and .email != null' "register returns the user"
pass "POST /api/auth/register -> 201 ($EMAIL)"

request POST "$API/auth/register" "$REGISTER_BODY"
expect_status 409 "duplicate registration is rejected"
pass "POST /api/auth/register (duplicate) -> 409"

request POST "$API/auth/register" '{"name":"A","email":"not-an-email","password":"short"}'
expect_status 422 "invalid registration is rejected"
expect_jq '.fields != null' "422 response lists invalid fields"
pass "POST /api/auth/register (invalid) -> 422 with field errors"

request POST "$API/auth/login" "$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" '{email:$e, password:$p}')"
expect_status 200 "login with correct password"
expect_jq '(.token | type) == "string" and (.token | length) > 0 and .token_type == "Bearer"' "login returns a bearer token"
TOKEN="$(json_get '.token')"
pass "POST /api/auth/login -> 200, bearer token"

request POST "$API/auth/login" "$(jq -nc --arg e "$EMAIL" '{email:$e, password:"wrong-password"}')"
expect_status 401 "login with wrong password"
pass "POST /api/auth/login (wrong password) -> 401"

request GET "$API/auth/me" "" "$TOKEN"
expect_status 200 "GET /api/auth/me with token"
[[ "$(json_get '.email')" == "$EMAIL" ]] || fail "/api/auth/me returns the logged-in user"
pass "GET /api/auth/me -> 200, $EMAIL"

# --- Inference (research model) and result submission --------------------------
PAYLOAD="$(jq -c . "$PAYLOAD_FILE")"

request POST "$API/predict" "$PAYLOAD"
expect_status 401 "predict without token"
pass "POST /api/predict (no token) -> 401"

request POST "$API/predict" "$PAYLOAD" "$TOKEN"
expect_status 201 "predict with the sample payload"
expect_jq '.label == "Severity 3"' "sample payload is classified as Severity 3"
expect_jq '(.record_id | type) == "number"' "prediction is saved as a record (record_id)"
expect_jq '(.probabilities | length) == 4' "prediction returns 4 class probabilities"
RECORD_ID="$(json_get '.record_id')"
pass "POST /api/predict -> 201, Severity 3, record_id=$RECORD_ID"

request POST "$API/predict" '{"State":"PA"}' "$TOKEN"
expect_status 400 "invalid input features are rejected by the model service"
pass "POST /api/predict (invalid features) -> 400"

# --- Records (listing and details) ------------------------------------------------
request GET "$API/records?page=1&per_page=50" "" "$TOKEN"
expect_status 200 "GET /api/records"
expect_jq '.total >= 1' "record list total >= 1"
expect_jq "any(.items[]; .id == ${RECORD_ID})" "record list contains the new record"
pass "GET /api/records -> 200, total >= 1, contains record $RECORD_ID"

request GET "$API/records/$RECORD_ID" "" "$TOKEN"
expect_status 200 "GET /api/records/{id}"
expect_jq '.input.State == "PA"' "record details keep the submitted input"
expect_jq '(.probabilities | length) == 4' "record details have 4 probabilities"
expect_jq '((.probabilities | add) - 1 | fabs) < 0.001' "probabilities sum to 1"
pass "GET /api/records/$RECORD_ID -> 200, input.State=PA, 4 probabilities summing to 1"

# --- Ownership: a second user must not see the first user's record --------------
request POST "$API/auth/register" "$(jq -nc --arg e "$EMAIL2" --arg p "$PASSWORD" '{name:"E2E Other", email:$e, password:$p}')"
expect_status 201 "register a second user"
request POST "$API/auth/login" "$(jq -nc --arg e "$EMAIL2" --arg p "$PASSWORD" '{email:$e, password:$p}')"
expect_status 200 "second user login"
TOKEN2="$(json_get '.token')"
request GET "$API/records/$RECORD_ID" "" "$TOKEN2"
expect_status 404 "another user's record is hidden"
pass "GET /api/records/$RECORD_ID as another user -> 404"

# --- Delete and logout -------------------------------------------------------------
request DELETE "$API/records/$RECORD_ID" "" "$TOKEN"
expect_status 204 "DELETE /api/records/{id}"
request GET "$API/records/$RECORD_ID" "" "$TOKEN"
expect_status 404 "deleted record is gone"
pass "DELETE /api/records/$RECORD_ID -> 204, then GET -> 404"

request POST "$API/auth/logout" "" "$TOKEN"
expect_status 204 "logout"
request GET "$API/auth/me" "" "$TOKEN"
expect_status 401 "token is revoked after logout"
pass "POST /api/auth/logout -> 204, then /api/auth/me -> 401"

request POST "$API/auth/logout" "" "$TOKEN2"

echo "------------------------------------------------------------"
echo "All $PASSED E2E assertions passed against $BASE_URL"
