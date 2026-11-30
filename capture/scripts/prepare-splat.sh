#!/usr/bin/env bash
# Turn a Spirula Studio export into the web splats in web/public/3d/.
#   bash capture/scripts/prepare-splat.sh path/to/splat_edited.ply
#
# 1. Level the ground and turn Spirula's Z-up export into Y-up (single-axis
#    rotations so the order is unambiguous; splat-transform rotates SH too).
#    The two small angles come from a plane fit of the ground for this capture
#    (normal ≈ (0.070, 0.029, -0.997)). Re-fit them for a new capture.
# 2. Crop floaters to the club box (splat units; the scene scales to metres
#    with SPLAT_TO_METRES in web/src/three/shots.ts).
# 3. Write SOG: desktop = every splat, SH0 (~13.5 MB); mobile = 45% most
#    visible splats (~6.2 MB). SH bands are dropped because SOG's SH palette
#    needs a GPU to compress in reasonable time; add -H 1 on a GPU machine.
set -euo pipefail
IN="${1:?usage: prepare-splat.sh input.ply}"
OUT="$(cd "$(dirname "$0")/../.." && pwd)/web/public/3d"
TMP="${TMPDIR:-/tmp}/lp-splat"; mkdir -p "$TMP" "$OUT"
ST="npx -y @playcanvas/splat-transform@1.5.0"

$ST -w "$IN" --rotate=-1.64,0,0 --rotate=0,4.02,0 --rotate=-90,0,0 \
  --filter-box=-3,-0.5,-3,3,1.6,3 "$TMP/level.ply"

BOX="--filter-box=-2.6,-0.2,-2.6,2.6,1.4,2.6"
$ST -w -g cpu "$TMP/level.ply" $BOX --filter-harmonics=0 "$OUT/club.sog"
$ST -w -g cpu "$TMP/level.ply" $BOX --filter-harmonics=0 --filter-visibility=45% "$OUT/club-mobile.sog"
ls -la "$OUT"
