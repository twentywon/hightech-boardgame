# 인형뽑기's soft toys, sewn in Blender

`toys.py` makes the five soft toys of the claw machine (`src/assets/models/claw/`), all of this game's own design: a
brown bear with a cream muzzle, felt ear linings and paw pads and button eyes; a pale pink bunny with long ears lined in
felt, embroidered eyes and nose and a pompom tail; a yellow chick with a felt beak, a crest, button eyes and thin
orange felt legs; a blue whale with a quilted pale belly, a felt spout, flippers and a fluke; a green frog with eye
bumps (felt and buttons), a stitched smile, a pale belly and webbed feet. It uses `tools/blender/erawar/units/`
(`mammoth.py`, `lib.py`) as they are.

Each toy is pieces of plush, as the game's physics has them (`src/games/claw/sim.ts`):

- **The body**: ellipsoids joined and remeshed (crisp where they meet, as where an ear is sewn on), its seams pressed in
  as grooves; a unit ball facing +z, as the physics takes it.
- **The limbs**: each its own piece, from its joint down along -y as long and as thick as `LIMBS` says, in the frame
  three's `setFromUnitVectors((0,-1,0), rest)` gives it, so the game hangs it on the pivot its physics swings.
- **The fabric**: a dense minky pile (~240,000 strands, lying down along the nap and parted along the seams), felt
  patches with blanket or running stitches, satin-stitched and back-stitched embroidery, sewn-on buttons.

The game draws each piece as a shell (the fabric swollen by its pile; ~15,000 triangles for the body, ~2,200 a limb;
`toyl<k>.glb` about a fifth of that for the processor), onto which Cycles bakes the colour, the relief and the shade
of the pile and the stitching; the buttons stay real, glossy. `TOY=<kind>` picks the kind; `STAGE=skin|fur` renders
previews instead.

```sh
BLENDER=/path/to/blender tools/blender/claw/make.sh [work dir]   # ~6 minutes a kind on two cores
```

The game reads them in `src/games/claw/model.ts` (fetched before the machine is built: `CLAW_FILES`, config
`prepare`); `view.ts` builds the toys from them (`clawLook.sculpted = false` brings back the code's toys). The limbs
keep their physics, the body is still what the claw must grip, and the toys won stand in the case beside the machine.

`look.html` (with `npx vite`: `/tools/blender/claw/look.html?mode=lineup&reflect=1`, `mode=pit|shelf|game`,
`&kind=0..4`, `&old=1`) shows them; `../trapcat/shoot.cjs <port> claw <query> <out.png>` takes a picture.
