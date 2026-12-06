#!/bin/sh
# Make site/moon-map.jpg: a 1024x512 greyscale version of NASA's lunar colour
# map, equirectangular and centred on 0 degrees longitude (the near side is in
# the middle). macOS only (uses sips); the output is committed, so this runs
# once, not in CI.
#
# Source: NASA's Scientific Visualization Studio, "CGI Moon Kit" (SVS 4720),
# visualizer Ernie Wright, from Lunar Reconnaissance Orbiter data.
# https://svs.gsfc.nasa.gov/4720/ file lroc_color_2k.jpg (about 450 KB)
# Usage: tools/prepare_moon_map.sh path/to/lroc_color_2k.jpg
set -eu
SRC=${1:?path to lroc_color_2k.jpg}
OUT="$(cd "$(dirname "$0")/.." && pwd)/site/moon-map.jpg"
sips -s format jpeg -s formatOptions 80 --resampleWidth 1024 \
  -m "/System/Library/ColorSync/Profiles/Generic Gray Profile.icc" \
  "$SRC" --out "$OUT" >/dev/null
sips -g pixelWidth -g pixelHeight -g space "$OUT"
ls -l "$OUT"
