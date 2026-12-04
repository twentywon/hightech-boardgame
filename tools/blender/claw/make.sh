#!/bin/bash
# Sews 인형뽑기's soft toys again (see README.md): toys.py in Blender for each kind, then their pictures as the game's WebPs.
#
#   BLENDER=/path/to/blender tools/blender/claw/make.sh [work dir]
#
# writes src/assets/models/claw/toy<k>.glb, toyl<k>.glb, toy<k>.webp, toy<k>_n.webp for k = 0..4. About 6 minutes a kind on two cores.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
WORK=${1:-/tmp/claw-work}
ASSETS="$ROOT/src/assets/models/claw"
BLENDER=${BLENDER:-blender}
mkdir -p "$WORK" "$ASSETS"
for k in 0 1 2 3 4; do
  TOY=$k "$BLENDER" -b -t 2 --python-exit-code 1 -P "$HERE/toys.py" -- "$ASSETS" "$WORK" 2>&1 | grep -E "SKIN|PILE|SHELL|TIME|DONE|Error|Traceback" || true
done
python3 "$HERE/../erawar/units/webp.py" "$WORK/tex" "$ASSETS"
