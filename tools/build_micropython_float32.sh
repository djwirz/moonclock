#!/bin/sh
# Build a MicroPython unix port with single-precision floats (ADR 0002).
# Usage: tools/build_micropython_float32.sh <work-dir>
# Prints the path of the built binary on the last line.
set -eu
TAG=v1.29.0
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${1:?work directory}
mkdir -p "$WORK"
if [ ! -d "$WORK/micropython" ]; then
  git clone -q --depth 1 --branch "$TAG" https://github.com/micropython/micropython "$WORK/micropython"
fi
cd "$WORK/micropython"
make -C mpy-cross -j4 >/dev/null
cd ports/unix
make submodules >/dev/null
mkdir -p variants/float32
cp "$HERE/micropython-float32/mpconfigvariant.h" "$HERE/micropython-float32/mpconfigvariant.mk" variants/float32/
cp variants/manifest.py variants/float32/manifest.py
make -j4 VARIANT=float32 >/dev/null
echo "$PWD/build-float32/micropython"
