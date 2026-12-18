#!/bin/sh
set -eu
cd artifacts
echo '1e009f3c720092e6fae4e71809e0b755058e8c5d59eac7548b288d4f42b5e9b1  ide.zip' | sha256sum -c -
unzip -Z1 ide.zip | grep -E 'arduino-api.*package.json|/arduino-cli$|plugin-ext-vscode/package.json' | head
unzip -p ide.zip '*/backend/resources/arduino-cli' > arduino-cli
chmod u+x arduino-cli
./arduino-cli version
for tool in 'board list' 'board details' 'core list' 'core search' 'core install' 'lib list' 'lib search' 'lib install' 'monitor' 'compile' 'upload';do ./arduino-cli $tool --help > "$tool.help";done
