#!/usr/bin/env bash
# Smoke test of auth and the SSE probe through the web app's /api rewrite.
# Usage: scripts/smoke.sh [web-base-url]   (default http://localhost:3000)
set -euo pipefail

BASE=${1:-http://localhost:3000}
JAR=$(mktemp)
HEADERS=$(mktemp)
trap 'rm -f "$JAR" "$HEADERS"' EXIT

EMAIL="smoke-$(date +%s)-$RANDOM@example.com"
PASSWORD='smoke-password-1'
JSON=(-H "Origin: $BASE" -H 'Content-Type: application/json')

# expect <status> <label> <curl args...>: prints status and body, fails on a mismatch.
expect() {
  local want=$1 label=$2 out status body
  shift 2
  out=$(curl -sS -w '\n%{http_code}' "$@")
  status=${out##*$'\n'}
  body=${out%$'\n'*}
  printf '%-34s %s %s\n' "$label" "$status" "$body"
  [[ $status == "$want" ]] || { echo "FAIL: expected $want" >&2; exit 1; }
  LAST_BODY=$body
}

credentials() { printf '{"email":"%s","password":"%s"}' "$1" "$2"; }

echo "== auth through $BASE/api"
expect 200 'register' -c "$JAR" -D "$HEADERS" "${JSON[@]}" -d "$(credentials "$EMAIL" "$PASSWORD")" "$BASE/api/auth/register"
grep -i '^set-cookie' "$HEADERS" | sed 's/sid=[^;]*/sid=<redacted>/'
expect 200 'me' -b "$JAR" "$BASE/api/auth/me"
expect 204 'logout' -b "$JAR" -c "$JAR" "${JSON[@]}" -d '{}' "$BASE/api/auth/logout"
expect 401 'me after logout' -b "$JAR" "$BASE/api/auth/me"
expect 200 'login' -b "$JAR" -c "$JAR" "${JSON[@]}" -d "$(credentials "$EMAIL" "$PASSWORD")" "$BASE/api/auth/login"
expect 200 'me after login' -b "$JAR" "$BASE/api/auth/me"

echo "== login errors do not reveal whether the email exists"
expect 401 'wrong password' "${JSON[@]}" -d "$(credentials "$EMAIL" 'wrong-password-1')" "$BASE/api/auth/login"
wrong_password=$LAST_BODY
expect 401 'unknown email' "${JSON[@]}" -d "$(credentials "nobody-$RANDOM@example.com" "$PASSWORD")" "$BASE/api/auth/login"
[[ $wrong_password == "$LAST_BODY" ]] || { echo 'FAIL: responses differ' >&2; exit 1; }
echo 'identical responses'

echo "== CSRF guard"
expect 403 'bad Origin' -b "$JAR" -H 'Origin: https://evil.example' -H 'Content-Type: application/json' -d '{}' "$BASE/api/auth/logout"
expect 400 'form content type' -b "$JAR" -H "Origin: $BASE" -d 'a=b' "$BASE/api/auth/logout"

echo "== stream probe: ms since request for each SSE line"
start=$(date +%s%N)
curl -sS -N -b "$JAR" "$BASE/api/health/stream" | {
  first='' last=''
  while IFS= read -r line; do
    [[ -z $line ]] && continue
    ms=$((($(date +%s%N) - start) / 1000000))
    printf '%6d ms  %s\n' "$ms" "$line"
    [[ $line == data:* ]] && { first=${first:-$ms}; last=$ms; }
  done
  spread=$((last - first))
  echo "first-to-last data spread: ${spread} ms"
  ((spread >= 1500)) || { echo 'FAIL: events arrived together, stream is buffered' >&2; exit 1; }
}

echo 'SMOKE OK'
