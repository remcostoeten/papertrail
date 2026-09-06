#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

manager=${PAPERTRAIL_PACKAGE_MANAGER:-}

case "${1:-}" in
  --bun)
    manager=bun
    shift
    ;;
  --pnpm)
    manager=pnpm
    shift
    ;;
esac

if [ "$#" -ne 0 ]; then
  echo "Usage: scripts/deploy.sh [--bun|--pnpm]" >&2
  exit 64
fi

if [ -z "$manager" ]; then
  case "${npm_config_user_agent:-}" in
    bun/*) manager=bun ;;
    *) manager=pnpm ;;
  esac
fi

case "$manager" in
  bun)
    build=(bun run build)
    wrangler=(bunx --no-install wrangler)
    ;;
  pnpm)
    build=(pnpm build)
    wrangler=(pnpm exec wrangler)
    ;;
  *)
    echo "PAPERTRAIL_PACKAGE_MANAGER must be bun or pnpm" >&2
    exit 64
    ;;
esac

echo "==> Building Papertrail"
"${build[@]}"

echo "==> Applying production D1 migrations"
"${wrangler[@]}" d1 migrations apply papertrail --remote --env production --config worker/wrangler.jsonc

echo "==> Deploying production Worker"
"${wrangler[@]}" deploy --env production --config worker/wrangler.jsonc
