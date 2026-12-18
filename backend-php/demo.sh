#!/usr/bin/env bash
# Walks through the PHP API step by step (press Enter between steps).
# Needs: PHP API on http://127.0.0.1:8000 and the ML service on http://127.0.0.1:5000.
API=${API:-http://127.0.0.1:8000/api}
PAYLOAD="$(cd "$(dirname "$0")/.." && pwd)/ml-service/test_payload.json"
EMAIL="demo$(date +%s)@example.com"

step() { echo; echo "=== $1"; read -r -p "(Enter) " _; }
show() { python3 -m json.tool 2>/dev/null || cat; }

step "1. Health: PHP, SQLite database and Python ML service"
curl -s "$API/health" | show

step "2. Catalog: severity levels, deployed model, research results"
curl -s "$API/catalog" | show

step "3. Register a new user ($EMAIL)"
curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Demo User\",\"email\":\"$EMAIL\",\"password\":\"secret123\"}" | show

step "4. Login: PHP returns a bearer token"
LOGIN=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"secret123\"}")
echo "$LOGIN" | show
TOKEN=$(echo "$LOGIN" | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

step "5. Predict WITHOUT a token (must be rejected: 401)"
curl -s -w '\nHTTP %{http_code}\n' -X POST "$API/predict" -H 'Content-Type: application/json' --data @"$PAYLOAD"

step "6. Predict WITH the token: PHP -> Python ML service -> result saved"
echo "Input:"; show < "$PAYLOAD"
curl -s -X POST "$API/predict" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  --data @"$PAYLOAD" | show

step "7. Invalid input: the model's validation error is passed through (400)"
curl -s -X POST "$API/predict" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"State":"PA","Hour":17}' | show

step "8. My saved prediction records"
curl -s "$API/records" -H "Authorization: Bearer $TOKEN" | show

RID=$(curl -s "$API/records" -H "Authorization: Bearer $TOKEN" | python3 -c 'import sys,json;print(json.load(sys.stdin)["items"][0]["id"])')
step "9. Details of record $RID (input + class probabilities)"
curl -s "$API/records/$RID" -H "Authorization: Bearer $TOKEN" | show

step "10. CORS preflight from the Angular origin"
curl -s -i -X OPTIONS "$API/predict" -H 'Origin: http://localhost:4200' | grep -i '^access-control'

echo; echo "Demo finished."
