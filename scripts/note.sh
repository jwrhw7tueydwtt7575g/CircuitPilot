#!/bin/sh
set -eu
grep -q 'DONE  Packaged' artifacts/"$1".log
printf '\n## Done with Prompt %s · %s\n%s\n\nAutomated PASS via `sh scripts/gate.sh %s` (typecheck, lint, Vitest, build, package, archive inspection). %s. VSIX at artifacts/circuitpilot.vsix, replaced on next build. Log artifacts/%s.log. GUI BLOCKED pending confirmed profile. Physical NOT_RUN. Next %s.\n' "$1" "$2" "$3" "$1" "$(grep 'Tests ' artifacts/"$1".log | xargs)" "$1" "$4" >> docs/PROGRESS.md
