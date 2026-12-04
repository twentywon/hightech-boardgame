# 러시안 룰렛's players in Blender

The four people round the party table (`src/games/rroulette/figure.ts` reads them) are made here from artist-made
models: Quaternius' CC0 **Universal Base Characters** (Standard, free: https://quaternius.itch.io/universal-base-characters),
the man and the woman with their eyes and brows, the hairstyles `Hair_SimpleParted`, `Hair_Long`, `Hair_Buzzed`,
`Hair_Buns` and `Hair_Beard`, and their pictures (credited in `public/models-license.txt`). Everything else is
original and made by script: the suits (from the body itself), the felt hats, the pose, the faces' and hands'
movements, the pictures' colours.

| Seat | Who | Hair | Suit | Hat |
| --- | --- | --- | --- | --- |
| 0 나 | man | parted, dark brown | red jacket, tie | red |
| 1 왼쪽 | woman | long, chestnut | blue jacket, open collar | blue |
| 2 맞은편 | man | buzzed and a beard, black | mustard jacket, bow | yellow |
| 3 오른쪽 | woman | buns, blond | green jacket, open collar | green |

The colours are the ones the code-made figures had (skin, hair, eyes, jacket, shirt, hat), so each seat is still known
by its colour.

## Steps

Blender 4.2, headless; the packs unzipped in one folder (`<packs>`), a scratch folder (`<work>`):

```sh
# 1. The suits' pictures (colour and relief, per seat): suit<seat>.png, suit<seat>_n.png in <work>.
blender -b -t 2 --python-exit-code 1 -P suit.py -- <packs> <work> 2048
# 2. The game's pictures (WebP, tools/blender/erawar/units/webp.py's quality): skin, eyes, hair, hat, suits.
python3 pictures.py <packs> <work> src/assets/models/rroulette/tex
# 3. The players: p<seat>.glb (fine, about 115-130k triangles) and p<seat>l.glb (light, about 18k) per seat.
blender -b -t 2 --python-exit-code 1 -P people.py -- <packs> <work> src/assets/models/rroulette [seat ...]
```

- `suit.py`: the suit is a copy of the body (head and hands cut away), smoothed where cloth hangs (the hollows between
  the muscles bridged, the sleeves drawn in), its edges laid on the skin, and stood off the skin by what lies there
  (jacket, lapels, shirt in the V, cuffs, trousers, shoes). It keeps the body's weights and uvs. Its picture is
  painted where each texel lies on the body (`uniform.py`'s rasteriser and noise, imported from
  `tools/blender/erawar/assets`, not changed): wool twill, lapels with stitching, buttons, pockets, seams, a striped tie,
  a bow or an open collar, the trousers' crease, shoes; the same marks as heights make its relief.
- `pictures.py`: the pack's light skin brought to each seat's skin colour (its shading kept as ratios), the iris
  recoloured, the grey hair pictures as they are (the game tints them), the hat's felt painted (fibres, a stitched
  brim, a ribbed band; white, tinted by the seat's colour), the packs' OpenGL-handed reliefs.
- `people.py`: sits the player on the game's chair (thighs forward, shins down to the floor, arms forward with the
  backs of the hands up, the head 12% larger), presses what the hips' bend drags below the seat up onto it, fits a felt
  hat (an original fedora: a teardrop dent, front pinches, a brim snapped down in front, a band with a bow) to the head
  and hair, bakes ambient occlusion with Cycles into the vertices, and makes the morph targets: `blink`, `wide`,
  `browsUp`, `knit`, `press`, `smile`, `gasp` (the jaw turned about its hinge, a dark mouth behind the lips) and
  `fist0`/`fist1` (the fingers' bones bent). Every vertex carries up to four of the game's eight joints (body, head,
  each arm's shoulder, elbow and wrist). The file's extras hold the joints, each arm's rest, the temple (where the
  toy's muzzle goes) and the hat's place on the head.

The GLB is the game's own compact kind: positions as shorts in a box (the node's extras), normals as bytes, uvs as
shorts over 4096, morph targets as shorts times a scale. The build packs it like every model (`scripts/pack-glb.mjs`).
