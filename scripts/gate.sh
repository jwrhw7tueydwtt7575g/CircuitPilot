#!/bin/sh
set -eu
mkdir -p artifacts
npm run verify >"artifacts/$1.log" 2>&1 || { tail -35 "artifacts/$1.log"; exit 1; }
grep -E 'Tests |DONE' "artifacts/$1.log"
node scripts/inspect.mjs --write-checksum
node scripts/inspect.mjs --check
