#!/bin/sh
# Assemble the static site in dist/: the page, the Python core, and a pinned
# MicroPython WebAssembly build, so a viewer's browser fetches only our files.
# Usage: tools/build_site.sh
set -eu
PKG=@micropython/micropython-webassembly-pyscript
VERSION=1.29.0-6
INTEGRITY=sha512-kLwGPJFsLY/2aUPmzZxpvauFSmKc0SlJWVvvEttULR0poVQ6W9HV//1fUJyxrGWAxCVDw9aYqJ0LAog0ZLjYVA==
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT="$ROOT/dist"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

cd "$TMP"
npm pack --silent --json "$PKG@$VERSION" > pack.json
GOT=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("pack.json"))[0].integrity)')
if [ "$GOT" != "$INTEGRITY" ]; then
  echo "integrity mismatch for $PKG@$VERSION: $GOT" >&2
  exit 1
fi
tar xzf ./*.tgz

rm -rf "$OUT"
mkdir -p "$OUT/vendor" "$OUT/py/moonclock_core"
cp package/micropython.mjs package/micropython.wasm "$OUT/vendor/"
cp package/README.md "$OUT/vendor/MICROPYTHON-README.md"
cp "$ROOT"/site/index.html "$ROOT"/site/app.js "$ROOT"/site/engine.js "$ROOT"/site/tz.js \
   "$ROOT"/site/draw.js "$ROOT"/site/moon.js "$ROOT"/site/dial.js "$ROOT"/site/scene.js "$ROOT"/site/playback.js "$ROOT"/site/style.css "$ROOT"/site/moon-map.jpg "$OUT/"
cp "$ROOT/site/bridge.py" "$OUT/py/"
cp "$ROOT"/moonclock_core/*.py "$OUT/py/moonclock_core/"
(cd "$OUT/py" && ls bridge.py moonclock_core/*.py | node -e '
  const files = require("fs").readFileSync(0, "utf8").trim().split("\n");
  console.log(JSON.stringify(files));' > files.json)
echo "built $OUT"
