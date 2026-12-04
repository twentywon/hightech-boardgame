# 낚시 in Blender

The fish of 낚시 (`src/games/fishing`), every kind its own true shape, made again by script at any time. The
user asked for them at the quality of 시대 전쟁's models (`../erawar`); this borrows that folder's GLB layout and its
WebP `save`, and leaves it as it is.

- `kinds.py`, `kindtable.py`: the sixteen kinds (붕어 `crucian`, 잉어 `carp`, 송어 `trout`, 메기 `catfish`,
  황금 잉어 `golden` in the lake; 전갱이 `hmackerel`, 고등어 `mackerel`, 우럭 `rockfish`, 장어 `eel`, 감성돔
  `porgy`, 광어 `flatfish`, 방어 `yellowtail`, 참치 `tuna`, 청새치 `marlin`, 상어 `shark`, 고래 `whale` at sea).
  Each is a profile from the snout to the tail's base (height above and below, half width, a superellipse's
  squareness, a flatfish's lopsided bulge), its gill cover and mouth, its eyes, its fins (dorsal and anal fins with
  their edges, the tail forked, crescent, rounded or a whale's flukes, paired fins, finlets) and barbels or a bill,
  and its skin: back, flank and belly, scale size and rims, and marks (spots, bars, a mackerel's waves, bands,
  mottle, a horse mackerel's shields, a shark's gill slits, a whale's throat pleats and blowhole). Original designs,
  drawn from what each kind looks like, not from any picture.
- `fishlib.py`: the body (rings along it, a groove at the mouth and a step at the gill cover), fins as ruled
  sheets rippled across their rays, eyes with a cornea, barbels and bills as tubes, the picture's layout (each side
  of the body an island, u along it and v from the back to the belly; fins and eyes packed below), skin weights
  (two of eight joints along the body) and `write_glb` (시대 전쟁's packed layout: quantised positions, normals,
  uvs, joints and weight with the baked light, the picture's colour per vertex).
- `paint.py`: the pictures, worked out texel by texel from where each texel is on the fish: overlapping scales
  in staggered rows (each rim shaded and raised), the lateral line, the gill cover's crease, the lips, the marks,
  the belly's silver; fins with forking, jointed rays and see-through membranes between them (the alpha), spines
  and notches, spots and pale edges; eyes with iris and pupil. The relief becomes a tangent-space normal map.
- `fish.py`: runs it all. In Blender, Cycles bakes the ambient occlusion of the full shape (it darkens the colour
  and goes in the `_m` picture's red; roughness in green, metal in blue).

```
blender -b -t 2 --python-exit-code 1 -P tools/blender/fishing/fish.py -- <out dir> <work dir> [keys...]
python3 tools/blender/fishing/webp.py <work dir>/tex src/assets/models/fishing/tex [keys...]
cp <out dir>/*.glb src/assets/models/fishing/
```

`FISH_TEX` sets the pictures' size (2048; a smaller one for a quick look), `AO_SAMPLES` the bake's samples. Without
Blender (`python3 fish.py -- ...`) the same runs, without the shade.

Each kind gives `<key>.glb` (~36k triangles, drawn where a graphics card draws, with its relief, roughness and
metal) and `<key>l.glb` (~5k triangles, its colour alone, for where the processor draws), and `<key>.webp`,
`_n.webp`, `_m.webp` at 2048 px. The game reads them in `src/games/fishing/catches.ts`, bends them along the body
as they fight and hang on the line (`bendCatch`), and fetches them before the lake is laid (`FISHING_FILES`). The
frog, the crayfish, the starfish, the can and the boot are still built by the view's own code.

`aquarium.html` (served by `npx vite`, at `/tools/blender/fishing/aquarium.html`) shows them in the game's own
view: `mode=lineup` (all of a place's catches; `sea=1` for the sea), `mode=land&kind=N` or `mode=fight&kind=N`,
`cam=close`, `at=<ms>` to hold the moment, `reflect=1` to draw as a graphics card does, `fps=1` to count frames.
`shoot.cjs` takes its pictures with Playwright.
