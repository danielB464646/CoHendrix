#!/usr/bin/env bash
# Fail when the generated TypeScript in src/contracts is stale (S1-10).
# The generator is pinned to the version named in the README.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

package="json-schema-to-typescript@15.0.4"
for name in score patch rule; do
  npx --yes --package="$package" json2ts \
    --cwd "$root/src/contracts" \
    -i "$root/src/contracts/${name}.schema.json" \
    -o "$tmp/${name}.ts"
  diff -u "$root/src/contracts/${name}.ts" "$tmp/${name}.ts"
done
