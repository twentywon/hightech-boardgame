#!/bin/bash
# Makes 고양이 가두기's cat again (see README.md): cat.py in Blender, then its pictures as the game's WebPs.
#
#   BLENDER=/path/to/blender tools/blender/trapcat/make.sh [work dir]
#
# writes src/assets/models/trapcat/cat.glb, catl.glb, cat.webp, cat_n.webp, cat_eye.webp. About 10 minutes on two cores.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
WORK=${1:-/tmp/trapcat-work}
ASSETS="$ROOT/src/assets/models/trapcat"
BLENDER=${BLENDER:-blender}
mkdir -p "$WORK" "$ASSETS"
"$BLENDER" -b -t 2 --python-exit-code 1 -P "$HERE/cat.py" -- "$ASSETS" "$WORK" 2>&1 | grep -E "SKIN|COAT|SHELL|TIME|DONE|Error|Traceback" || true
python3 "$HERE/../erawar/units/webp.py" "$WORK/tex" "$ASSETS"
