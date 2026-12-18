#!/bin/sh
set -eu
base="${SIMAVR_PREFIX:-/usr}"
lib="$base/lib/x86_64-linux-gnu"
gcc -Wall -Wextra -Werror -I"$base/include/simavr" scripts/uno-cycles.c -L"$lib" -Wl,-rpath,"$lib" -lsimavr -o artifacts/uno-cycles
hex=$(node -p 'require(process.env.CP_PROFILE+"/Blink.json").binaries.find(b=>b.file.endsWith(".ino.hex")).file')
sha256sum "$hex"
timeout 20 artifacts/uno-cycles "$hex"
