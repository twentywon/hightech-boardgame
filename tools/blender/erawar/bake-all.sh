#!/usr/bin/env bash
# Rebuilds what Blender makes for 시대 전쟁 (see README.md here):
#   tools/blender/erawar/bake-all.sh <blender> <work dir> [<packs dir>]
# 1. units/weapon.py (and webp.py): the weapons and the shots in flight, their pictures baked ->
#    src/assets/models/erawar/units/w<era><kind>.glb, s<name>.glb and units/tex/arms*.webp, shots*.webp, and
#    units/lighter.py their lighter copies for the processor -> w<era><kind>l.glb, s<name>l.glb; units/machine.py, mammoth.py and horse.py (and webp.py): the field gun and the tank, the woolly
#    mammoth and the knight's horse, their pictures baked -> units/m2.glb, m3.glb, b0.glb, b1.glb and
#    units/tex/gun*.webp, tank*.webp, mammoth(_n).webp, horse(_n).webp; units/turret.py (and webp.py): the four
#    turrets and the soldiers' gear -> units/t0..t3.glb, pennant.glb, stonebag.glb, ammobox.glb and
#    units/tex/turret*.webp, props*.webp; units/fort.py: the four bases ->
#    src/assets/models/erawar/bases/f<era>.glb and bases/tex/fort<era>(_n,_m).webp;
#    units/woods.py: the trees and grass of the woods -> src/assets/models/erawar/scenery/trees.glb and
#    scenery/tex/leaves(_n).webp, bark<k>(_n).webp; units/scenery.py: each era's distance -> scenery/d<era>.glb and
#    scenery/tex/scen<era>(_n,_m,_e).webp;
# 2. terrain.py: the land behind the lane -> src/assets/models/erawar/terrain.glb and terrain.webp;
# 3. with <packs dir> (Quaternius' two CC0 packs unzipped, see README.md): assets/masks.py, tex.py, uniform.py,
#    people.py: the people -> src/assets/models/erawar/people/a<era><kind>(l).glb and tex/*.webp.
set -euo pipefail
BLENDER="$1"; WORK="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../../.."
ASSETS="$ROOT/src/assets/models/erawar"
mkdir -p "$WORK/units" "$WORK/land" "$ASSETS/units"
PYTHONDONTWRITEBYTECODE=1 MACHINE_TEX=2048 "$BLENDER" -b --python "$HERE/units/weapon.py" -- "$WORK/units" "$WORK/weapon" 2>&1 | grep -E "DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/weapon/tex" "$ASSETS/units/tex"
(cd "$WORK/units" && "$BLENDER" -b --python "$HERE/units/lighter.py" -- "$WORK/units" 2400 w??.glb 2>&1 | grep -E "LIGHTER|Error|Traceback" || true)
(cd "$WORK/units" && "$BLENDER" -b --python "$HERE/units/lighter.py" -- "$WORK/units" 500 sarrow.glb srock.glb sball.glb sshell.glb sbomb.glb 2>&1 | grep -E "LIGHTER|Error|Traceback" || true)
"$BLENDER" -b --python "$HERE/units/machine.py" -- "$WORK/units" "$WORK/machine" 2>&1 | grep -E "TRACK|DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/machine/tex" "$ASSETS/units/tex"
PYTHONDONTWRITEBYTECODE=1 "$BLENDER" -b --python "$HERE/units/turret.py" -- "$WORK/units" "$WORK/turret" 2>&1 | grep -E "DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/turret/tex" "$ASSETS/units/tex"
"$BLENDER" -b --python "$HERE/units/mammoth.py" -- "$WORK/units" "$WORK/mammoth" 2>&1 | grep -E "SHELL|DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/mammoth/tex" "$ASSETS/units/tex"
"$BLENDER" -b --python "$HERE/units/horse.py" -- "$WORK/units" "$WORK/horse" 2>&1 | grep -E "SHELL|DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/horse/tex" "$ASSETS/units/tex" 78
cp "$WORK/units/"*.glb "$ASSETS/units/"
# (The bases: their GLBs and pictures.)
mkdir -p "$WORK/bases" "$ASSETS/bases/tex"
"$BLENDER" -b --python "$HERE/units/fort.py" -- "$ASSETS/bases" "$WORK/bases" 2>&1 | grep -E "BAKING|DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/bases/tex" "$ASSETS/bases/tex"
TERRAIN_KEEP="${TERRAIN_KEEP:-0.25}" "$BLENDER" -b --python "$HERE/terrain.py" -- "$WORK/land" 2048 2>&1 | grep -E "TRIANGLES|DONE|Error|Traceback" || true
cp "$WORK/land/terrain.glb" "$ASSETS/terrain.glb"
python3 -c "import sys; sys.path.insert(0, sys.argv[1]); import webp; from PIL import Image; webp.save(Image.open(sys.argv[2]), sys.argv[3], 80)" "$HERE/units" "$WORK/land/terrain.png" "$ASSETS/terrain.webp"
# (The woods and each era's distance, set on that land: their GLBs and pictures, the leaves' with their cut-out.)
mkdir -p "$WORK/woods" "$WORK/scenery" "$ASSETS/scenery/tex"
PYTHONDONTWRITEBYTECODE=1 "$BLENDER" -b --python "$HERE/units/woods.py" -- "$ASSETS/scenery" "$WORK/woods" 2>&1 | grep -E "TREE|DONE|Error|Traceback" || true
python3 -c "import sys; sys.path.insert(0, sys.argv[1]); import webp; from PIL import Image; webp.save(Image.open(sys.argv[2]), sys.argv[3], alpha=True)" "$HERE/units" "$WORK/woods/tex/leaves.png" "$ASSETS/scenery/tex/leaves.webp"
rm "$WORK/woods/tex/leaves.png"
python3 "$HERE/units/webp.py" "$WORK/woods/tex" "$ASSETS/scenery/tex"
PYTHONDONTWRITEBYTECODE=1 "$BLENDER" -b --python "$HERE/units/scenery.py" -- "$ASSETS/scenery" "$WORK/scenery" 2>&1 | grep -E "BAKING|DONE|Error|Traceback" || true
python3 "$HERE/units/webp.py" "$WORK/scenery/tex" "$ASSETS/scenery/tex"
if [ $# -ge 3 ]; then
  PACKS="$3"; mkdir -p "$WORK/people" "$WORK/pictures" "$ASSETS/people/tex"
  "$BLENDER" -b --python "$HERE/assets/masks.py" -- "$PACKS" "$WORK/pictures" 2>&1 | grep -E "MASK|Error|Traceback" || true
  python3 "$HERE/assets/tex.py" "$PACKS" "$WORK/pictures" "$ASSETS/people/tex"
  # (The gunpowder and modern eras' uniforms: their pictures painted, then made WebPs for the game.)
  PYTHONDONTWRITEBYTECODE=1 "$BLENDER" -b --python "$HERE/assets/uniform.py" -- "$PACKS" "$WORK/pictures" "$WORK/people" 2>&1 | grep -E "PAINTED|Error|Traceback" || true
  for n in coat0 coat1 combat; do
    python3 -c "import sys; sys.path.insert(0, sys.argv[1]); import webp; from PIL import Image; webp.save(Image.open(sys.argv[2]), sys.argv[3])" "$HERE/units" "$WORK/pictures/$n.png" "$ASSETS/people/tex/$n.webp"
  done
  PYTHONDONTWRITEBYTECODE=1 "$BLENDER" -b --python "$HERE/assets/people.py" -- "$PACKS" "$WORK/pictures" "$WORK/people" 2>&1 | grep -E "DONE|Error|Traceback" || true
  cp "$WORK/people/"*.glb "$ASSETS/people/"
fi
