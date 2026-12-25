#!/usr/bin/env bash
# Copies the TypeScript SDK (common/, nanobuffer/, sigmabuffer/) and the built
# nanobuffer program from a checkout of blueshift-gg/nanobuffer into sdk/.
# The site imports @blueshift-gg/nanobuffer and @blueshift-gg/sigmabuffer, which
# vite.config.ts and tsconfig.json point here. Run after changing the SDK there:
#   scripts/sync-sdk.sh [path/to/nanobuffer]   (default: ../nanobuffer)
set -euo pipefail
src="${1:-../nanobuffer}"
here="$(cd "$(dirname "$0")/.." && pwd)"
test -f "$src/sdk/ts/common/client.ts" || { echo "no nanobuffer checkout at $src" >&2; exit 1; }
rm -rf "$here/sdk"
for dir in common nanobuffer sigmabuffer; do
    mkdir -p "$here/sdk/$dir"
    cp "$src/sdk/ts/$dir"/*.ts "$here/sdk/$dir/"
done
cp "$src/deploy/nanobuffer.so" "$here/sdk/nanobuffer.so"
echo "sdk/ synced from $src ($(git -C "$src" rev-parse --short HEAD 2>/dev/null || echo 'not a git checkout'))"
