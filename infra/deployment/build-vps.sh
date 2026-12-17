#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."

expected_node="v$(tr -d '[:space:]' < .node-version)"
expected_pnpm="$(node -p 'require("./package.json").packageManager.split("@")[1]')"
if [ "$(node --version)" != "$expected_node" ] || [ "$(pnpm --version)" != "$expected_pnpm" ]; then
  printf 'Required toolchain: Node %s, pnpm %s\n' "$expected_node" "$expected_pnpm" >&2
  exit 1
fi

# Build in workspace dependency order so web finds shared declaration files.
pnpm install --frozen-lockfile
pnpm --workspace-concurrency=1 -r --if-present build
test -f apps/api/dist/main.js
test -f apps/web/.next/BUILD_ID
mkdir -p apps/web/.next/cache
