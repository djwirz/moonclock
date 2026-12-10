#!/bin/sh
# Assemble the static site in dist/: the pages, the Python core and the clock's
# program, and a pinned
# MicroPython WebAssembly build, so a viewer's browser fetches only our files.
# The 3D model is built from cad/ (ADR 0004): with $CAD_PYTHON if set (an
# interpreter with cad/requirements.txt installed), otherwise through uv.
# Usage: tools/build_site.sh
set -eu
PKG=@micropython/micropython-webassembly-pyscript
VERSION=1.29.0-6
INTEGRITY=sha512-kLwGPJFsLY/2aUPmzZxpvauFSmKc0SlJWVvvEttULR0poVQ6W9HV//1fUJyxrGWAxCVDw9aYqJ0LAog0ZLjYVA==
THREE_VERSION=0.187.0
THREE_INTEGRITY=sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==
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
mkdir -p "$OUT/vendor" "$OUT/py/moonclock_core" "$OUT/py/firmware"
cp package/micropython.mjs package/micropython.wasm "$OUT/vendor/"
cp package/README.md "$OUT/vendor/MICROPYTHON-README.md"
# Three.js for the model page, keeping its folder layout so its imports resolve.
mkdir three && cd three
npm pack --silent --json "three@$THREE_VERSION" > pack.json
GOT=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("pack.json"))[0].integrity)')
if [ "$GOT" != "$THREE_INTEGRITY" ]; then
  echo "integrity mismatch for three@$THREE_VERSION: $GOT" >&2
  exit 1
fi
tar xzf ./*.tgz
for f in LICENSE build/three.module.js build/three.core.js \
         examples/jsm/loaders/GLTFLoader.js examples/jsm/controls/OrbitControls.js \
         examples/jsm/utils/BufferGeometryUtils.js examples/jsm/utils/SkeletonUtils.js; do
  mkdir -p "$OUT/vendor/three/$(dirname "$f")"
  cp "package/$f" "$OUT/vendor/three/$f"
done
cd "$TMP"

cp "$ROOT"/site/model.html "$ROOT"/site/model.js "$ROOT"/site/model-pose.js "$ROOT"/site/zones.js "$OUT/"
cp "$ROOT"/site/index.html "$ROOT"/site/app.js "$ROOT"/site/engine.js "$ROOT"/site/tz.js \
   "$ROOT"/site/draw.js "$ROOT"/site/moon.js "$ROOT"/site/dial.js "$ROOT"/site/scene.js "$ROOT"/site/playback.js "$ROOT"/site/style.css "$ROOT"/site/moon-map.jpg "$OUT/"
cp "$ROOT/site/bridge.py" "$OUT/py/"
cp "$ROOT"/moonclock_core/*.py "$OUT/py/moonclock_core/"
cp "$ROOT"/firmware/*.py "$OUT/py/firmware/"
(cd "$OUT/py" && ls bridge.py moonclock_core/*.py firmware/*.py | node -e '
  const files = require("fs").readFileSync(0, "utf8").trim().split("\n");
  console.log(JSON.stringify(files));' > files.json)
if [ -n "${CAD_PYTHON:-}" ]; then
  "$CAD_PYTHON" "$ROOT/tools/build_cad.py" "$OUT"
else
  uv run --quiet --no-project --python 3.12 --with-requirements "$ROOT/cad/requirements.txt" \
    python "$ROOT/tools/build_cad.py" "$OUT"
fi
echo "built $OUT"
