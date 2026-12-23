#!/bin/bash
# The class notebook's browser journeys against stand-ins for Firebase, with the app they need: a few minutes.
# Their own step, beside the smoke suite rather than in it.
set -euo pipefail
PORT="${NOTEBOOK_PORT:-5196}"
node node_modules/vite/bin/vite.js --config test/vite.config.ts --port "$PORT" --strictPort > "${TMPDIR:-/tmp}/notebook-vite.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl -sf "http://localhost:$PORT/dev.html" > /dev/null && break; sleep 1; done
SMOKE_BASE_URL="http://localhost:$PORT" node test/notebook.mjs
SMOKE_BASE_URL="http://localhost:$PORT" node test/notebook-lesson.mjs
SMOKE_BASE_URL="http://localhost:$PORT" node test/notebook-more.mjs
