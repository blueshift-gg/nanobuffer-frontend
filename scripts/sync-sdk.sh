#!/usr/bin/env bash
# Copies the TypeScript SDK and the built nanobuffer program from a checkout of
# blueshift-gg/nanobuffer into sdk/. Run after changing the SDK there:
#   scripts/sync-sdk.sh [path/to/nanobuffer]   (default: ../nanobuffer)
# Once @blueshift-gg/nanobuffer and @blueshift-gg/sigmabuffer are on npm, this
# can be replaced by depending on them.
set -euo pipefail
src="${1:-../nanobuffer}"
here="$(cd "$(dirname "$0")/.." && pwd)"
test -f "$src/sdk/ts/core.ts" || { echo "no nanobuffer checkout at $src" >&2; exit 1; }
rm -rf "$here/sdk"
mkdir -p "$here/sdk/nanobuffer" "$here/sdk/sigmabuffer"
cp "$src/sdk/ts/core.ts" "$src/sdk/ts/index.ts" "$here/sdk/"
cp "$src"/sdk/ts/nanobuffer/*.ts "$here/sdk/nanobuffer/"
cp "$src"/sdk/ts/sigmabuffer/*.ts "$here/sdk/sigmabuffer/"
cp "$src/deploy/nanobuffer.so" "$here/sdk/nanobuffer.so"
echo "sdk/ synced from $src ($(git -C "$src" rev-parse --short HEAD 2>/dev/null || echo 'not a git checkout'))"
