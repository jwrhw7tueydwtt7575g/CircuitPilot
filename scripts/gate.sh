#!/bin/sh
set -eu
mkdir -p artifacts
npm run verify >"artifacts/$1.log" 2>&1 || { tail -35 "artifacts/$1.log"; exit 1; }
unzip -t artifacts/circuitpilot.vsix | tail -1
unzip -p artifacts/circuitpilot.vsix extension/dist/main.js | grep -q 'activate'
grep -E 'Tests |DONE' "artifacts/$1.log"
sha256sum artifacts/circuitpilot.vsix
node scripts/inspect.mjs
