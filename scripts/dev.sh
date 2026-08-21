#!/usr/bin/env bash
# Try the interactive dev-menu first; if it is not available, fall back to running
# the Vite frontend and the Cloudflare Worker backend side by side.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

# We stand in for dev-menu only when it is unavailable: absent from PATH, or exit 69
# (EX_UNAVAILABLE — installed but unable to run). Every other code is dev-menu's own
# answer and is passed through, so a typo (64) or a failed run does not silently start
# something else instead. See the exit-code table in dev-menu's README.
if command -v dev-menu >/dev/null 2>&1; then
  dev-menu "$@"
  code=$?
  if [ "$code" -ne 69 ]; then
    exit "$code"
  fi
  echo "==> dev-menu cannot run here, falling back to vite + wrangler" >&2
else
  echo "==> dev-menu not found, falling back to vite + wrangler" >&2
fi

pids=()

cleanup() {
  trap - INT TERM EXIT
  for pid in "${pids[@]}"; do
    kill -TERM "$pid" 2>/dev/null
  done
  wait 2>/dev/null
}
trap cleanup INT TERM EXIT

prefix() {
  local label=$1
  shift
  "$@" 2>&1 | sed -u "s/^/[$label] /" &
  pids+=($!)
}

prefix worker pnpm exec wrangler dev --config worker/wrangler.jsonc
prefix vite pnpm exec vite

wait -n
echo "==> a dev process exited, shutting down the other" >&2
