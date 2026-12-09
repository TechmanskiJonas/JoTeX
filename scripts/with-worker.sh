#!/usr/bin/env bash
# Runs a command against a local Worker (wrangler dev) and always shuts the Worker down afterwards.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8792}"
WRANGLER_SEND_METRICS=false npx wrangler dev --port "$PORT" --local --var FEEDBACK_TOKEN:local-test-token > /tmp/jotex-wrangler.log 2>&1 &
PID=$!
trap 'kill "$PID" 2>/dev/null || true; pkill -f "wrangler dev --port $PORT" 2>/dev/null || true' EXIT
for _ in $(seq 1 90); do curl -fs -o /dev/null "http://127.0.0.1:$PORT/embed" && break; sleep 2; done
curl -fs -o /dev/null "http://127.0.0.1:$PORT/embed" || { echo "Worker did not start"; cat /tmp/jotex-wrangler.log; exit 1; }
BASE="http://127.0.0.1:$PORT" "$@"
