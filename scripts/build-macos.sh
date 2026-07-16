#!/bin/zsh
set -euo pipefail

ROOT="${0:A:h:h}"
APP="$ROOT/dist-mac/mac-arm64/Anime Source.app"
ZIP="$ROOT/dist-mac/Anime-Source-macOS-arm64.zip"
CHECKSUM="$ROOT/dist-mac/Anime-Source-macOS-arm64.sha256"

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  print -u2 "This build currently supports macOS Apple Silicon only."
  exit 1
fi

if [[ ! -x "$ROOT/runtime/python-3.13/bin/python3.13" || ! -f "$ROOT/runtime/rsshub/dist/index.mjs" ]]; then
  "$ROOT/scripts/prepare-runtime.sh"
fi

cd "$ROOT"
npm run pack:dir

codesign --force --deep --sign - --timestamp=none "$APP"
codesign --verify --deep --strict "$APP"

rm -f "$ZIP" "$CHECKSUM"
ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"
shasum -a 256 "$ZIP" > "$CHECKSUM"
unzip -tq "$ZIP"

print "Build complete:"
du -sh "$APP" "$ZIP"
cat "$CHECKSUM"
