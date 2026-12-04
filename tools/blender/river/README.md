# 강 건너기's company in Blender

Everyone who crosses the river in 강 건너기 is a Blender model here, made the way 시대 전쟁's soldiers and mammoth
are (`tools/blender/erawar`, whose tools these import and never change):

- `people.py` — the farmer, the husbands and the wives from Quaternius' CC0 packs (Universal Base Characters, Modular
  Character Outfits - Fantasy; `public/models-license.txt`), dressed by erawar's `assets/people.py`: the farmer in
  the peasant's own colours under a straw hat with a red band (modelled here), each husband in a shirt and each wife
  in a blouse of the family's colour (`peasant<k>`, so "the same colour is a couple" reads at a glance). Under the
  clothes only the head, neck and the top of the chest are kept (seen through the open collar).
- `tex.py` (plain Python, Pillow) — the people's pictures: the packs' colour maps at 1024 px, the pale linen dyed
  in the four families' colours, the relief packed.
- `beasts.py` — the animals, sculpted from metaballs (ears, horns, hooves, a beak and a comb added as shapes), their
  coats grown as strands (lengths, colours, flow, curl and clumping per species) and baked, as `mammoth.py` does, onto a
  shell that wears them: its colour, relief and shade as pictures. Wolf, fox, cat, mouse, goat, sheep (a lumpy fleece
  of crimped wool) and hen (flat feathers). Each GLB has the joints `body`, `tail` (wagged) and `head`.
- `loads.py` — the farmer's loads: a cabbage (leaves with their ribs, veins and ruffled edges), a burlap sack of grain
  (woven threads, a rope tie, a stencilled sheaf) and a wedge of cheese (rind and holes), each baked the same way.

## Making them

With Blender 4.2 (`-b -t 2`), the packs unzipped side by side in `<packs>` and a work folder `<work>`:

    python3 tools/blender/river/tex.py <packs> <work> src/assets/models/river/tex
    blender -b --python tools/blender/river/people.py -- <packs> <work> src/assets/models/river
    blender -b --python tools/blender/river/beasts.py -- <out> <work> [wolf fox cat mouse goat sheep hen]
    blender -b --python tools/blender/river/loads.py -- <out> <work> [cabbage grain cheese]
    blender -b --python tools/blender/erawar/units/lighter.py -- <out> 3500 wolf.glb fox.glb ...
    python3 tools/blender/erawar/units/webp.py <work>/tex src/assets/models/river/tex

then copy `<out>/*.glb` into `src/assets/models/river`. `STAGE=skin` / `STAGE=hair` stop `beasts.py` at a picture of
the sculpted skin or of the strands (in `<work>`), `STAGE=preview` stops `loads.py` and `people.py` at a picture.

## In the game

`src/games/river/figures.ts` lists every file (`RIVER_FILES`, preloaded by the game's `prepare`) and reads the GLBs
with `unpack`; `view.ts` (`sculpted`) builds each figure from its model: with a graphics card the full one, its
pictures, relief and a sheen on the coats; where the processor draws, the lighter copy (`<name>l`, the family's own
for a husband or a wife) with its pictures' colours in its vertices, in one draw. The code's own shapes stay as the
fallback for a role with no model.
