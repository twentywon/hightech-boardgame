# 시대 전쟁 in Blender

What Blender makes for 시대 전쟁 (the user asked for the game to be redone with Blender, then for the units to be
sculpted anew, then for artist-made models). Everything here is made by scripts, so it can be made again at any time;
the people start from free (CC0) artist-made models, the rest from nothing.

- **The land behind the lane** (`terrain.py` → `src/assets/models/erawar/terrain.glb`, `terrain.webp`): one sheet of
  ground 180 m wide from just behind the woods to 95 m back. Rolling hills rise into a range of ridged, gullied
  peaks (Blender's fractal and ridged noise, seeded), painted by a node material that picks grass, scree, rock and
  snow by height and steepness, every border broken by noise. Cycles bakes that paint and the shade the land throws
  on itself under an even sky into one 2048×1024 picture; the sheet is then thinned to a quarter of its triangles
  where it is flat. The game draws it with one plain paint (`bakedLand` in `src/games/erawar/baked.ts`) in place of
  the instanced hills and cone peaks.
- **The units** (`units/` → `src/assets/models/erawar/units/*.glb`, read by `src/games/erawar/sculpted.ts`): every
  unit modelled anew in Blender by script. `units/lib.py` holds what they share: parts lofted from cross-sections,
  turned, or bent along curves, smoothed by Blender's subdivision, pushed by bumps (muscles) and noise (cloth folds,
  fur, mail), hard parts bevelled by Blender's bevel modifier, open shells turned outward, hard edges split; Cycles
  bakes ambient occlusion into the vertices; `write_glb` writes one primitive per game paint (quantised positions,
  normals, box-projected uvs, and per vertex two joints, the first one's weight and the baked light).
  - `horse.py` → `b1.glb` and `tex/horse.webp`, `horse_n.webp`: the knight's horse, made as the mammoth is (it uses
    `mammoth.py`'s helpers). Its skin is melted from metaballs along a horse's lines (a long head with jowls, eyes,
    deep nostrils and the line of the lips, cupped ears, an arched neck rising from the withers, a deep chest and a
    sloping shoulder, a dipped back and a rounded croup, slim legs with knees, hocks, fetlocks and pasterns on horn
    hooves), muscled where a horse is (crest, shoulder and arm, forearm, quarters, gaskin, the tendons down the
    cannons), coloured a bay (darker along the top, black from the knees and hocks down, a dark muzzle, a white blaze).
    The mane (falling to the near side), the forelock and the tail grow as ~900 locks of black strands. The shell
    (skin and hair melted, ~16k triangles) wears the baked colour, relief and shade at 2048 px. The tack is the
    game's to paint: a caparison of the side's colour draped over the back and hanging in folds, gold-hemmed with a
    gold boss on each flank; a saddle with pommel and cantle; a bridle (noseband, browband, crownpiece,
    throatlatch, cheekpieces) with iron bits. The bits' places go in the GLB; the game draws the reins itself, from
    the bits to the knight's other fist (`reins` in `models.ts`), skinned to the head and the fist.
  - `mammoth.py` → `b0.glb` and `tex/mammoth.webp`, `mammoth_n.webp` (`webp.py` makes the WebPs from its PNGs): the
    woolly mammoth, made the way a game artist would. Its skin is one body melted from Blender's metaballs (a high
    domed skull, a hump over the shoulders, a back sloping to the rump, pillar legs on flat round soles, a trunk
    narrowing to its two-fingered tip, small ears, a short tail), ringed along the trunk and wrinkled at the knees,
    with spiral tusks and toenails. On it grow ~6000 locks (~80,000 strands, ~1M triangles), each a clump of fine
    ribbons spread at the root and drawn together at the tip, bending under their weight, kept out of the skin:
    longest on the flanks, the throat (a beard) and the belly where they hang to a ragged fringe a little above the
    knees, shorter on the legs (the soles bare), a tuft on the crown and at the tail, a little on the upper trunk;
    each lock between a dark brown and a ginger, dark at the root and paler at the tip. The game draws a shell
    instead: the skin swollen by its short hair and a tube round every long lock, melted together (voxel remesh),
    thinned to ~9000 triangles, laid out flat on a much smoothed copy (so its pieces are big), and Cycles bakes the
    hair's colour, its relief (tangent normal map) and the shade the locks throw on one another (AO) from the strands
    onto it, at twice the size and halved. The eyes, a blanket of the side's colour hemmed in gold draped over the
    hair, and the joints' places (where the rider sits too) go in the GLB; the game skins it as the people
    (`skinArtist`), with the relief where a graphics card draws and the picture's colours in the vertices where the
    processor does. No free (CC0) mammoth could be had (Quaternius' animal packs have none, OpenGameArt's one elephant
    is a crude block).
  - `machine.py` → `m2.glb` the field gun and `m3.glb` the tank, and their pictures `units/tex/gun(_n,_m).webp` and
    `tank(_n,_m).webp`, made as an artist makes a game asset. The game's shape is modelled at full detail (no thinning):
    the gun's turned bronze barrel with its mouldings, dolphins, vent and founder's mark, an oak bracket-trail
    carriage with iron bands, cap-squares, bolts, quoin, lunette, rammer, sponge and bucket, wheels of fourteen spokes
    with nave, felloes and a bolted iron tyre; the tank's hull with its glacis, bolted side skirts with rubber flaps,
    mudguards, engine deck grille, louvres, hatches, periscopes, headlights in guards, tow cables, tools and cans, a
    faceted turret with cupola, sights, machine gun, smoke dischargers, stowage, a bustle basket and aerials, a
    sleeved gun with its bore evacuator and muzzle sensor, dual road wheels with rubber tyres, idlers, toothed
    sprockets and return rollers. Small things (bolt heads, rivets, weld beads, nails) are modelled for the pictures
    only. Procedural materials (oak's grain along each piece's length, bronze with verdigris in its hollows and
    polished edges, iron and steel rusting in the corners, an original woodland camouflage chipped at the edges,
    dust and mud low down, grime in the corners) are baked by Cycles from a copy of the shape and the small things
    onto the shape: colour times its own shade (AO), a tangent normal map, roughness (green) and metal (blue), 2048
    px. The tank's track is real links: one link modelled (steel shoe, two rubber pads, guide horn, pin and end
    connectors; a plainer one for the processor) and the path its pins run round (the belt round the wheels) written
    into the GLB with the pitch that fits it; the game draws the link once per pin pair (`trackLinks`/`layLinks` in
    `models.ts`, an `InstancedMesh`) and lays them along the path as the tank rolls, those under the wheels staying
    put on the ground. The pivots' places, the wheels' sizes (each turns by its own) and the muzzle go in the GLB too.
  - `turret.py` (with `machine.py` as its library) → `t0..t3.glb`, the four eras' turrets, and the soldiers' gear
    `pennant.glb`, `stonebag.glb`, `ammobox.glb`; their pictures `units/tex/turret(_n,_m).webp` (2048 px, the four
    turrets on one picture) and `props(_n,_m).webp` (1024). Original designs, made the machines' way (the shape at full
    detail, small things for the pictures only, procedural materials baked): a sling-thrower of lashed logs with a
    torsion skein of twisted rope and a stone in a hide cup; a great crossbow on an iron-banded post, its stock shod
    in iron, steel bow arms, a twisted string, a bolt with iron head and vanes, a windlass and a stirrup; a fortress
    gun of hooped cast iron on a garrison carriage (stepped oak cheeks, iron trucks, cap-squares, a quoin, rammer and
    sponge, a pile of shot); twin cannon in an armoured turret on a bolted ring (extra plates, a hatch, a sight,
    ammunition boxes and their feed chutes). Each turret's body and its barrel (the joint that kicks back when it
    fires) are separate joints; the barrel's place and the muzzle go in the GLB (`sculptedTurret` in `models.ts`, which
    `buildTurret` in `field.ts` asks first). The gear: the knight's swallowtail pennant (the side's colour, a gold edge,
    two ties; skinned to three joints in a chain, each swinging a little behind the last, so that it ripples), the
    slinger's leather bag of stones (drawstring, stones showing, a loop), the gunner's steel ammunition can (ribs,
    hinged lid, latch, handle, painted band, a belt of rounds hanging out) (`sculptedPennant`, `sculptedProp`).
    `machine.py`'s `build_groups` bakes several units onto one picture: each built apart (`OFFSET`) and moved back.
  - `weapon.py` → `w<era><kind>.glb` and `units/tex/arms(_n,_m).webp`, and the shots in flight `s<name>.glb`
    (`sarrow`, `srock`, `sball`, `sshell`, `sbomb`) and `units/tex/shots(_n,_m).webp`: club (knotty ash, leather
    wrap, flint studs), sling (braided cords, a leather cradle, a stone), the mammoth rider's spear (a knapped flint
    leaf, sinew lashing, a team-coloured cloth tie), sword (fullered steel blade with worn edges, a cord grip, a wheel
    pommel) and kite shield (an ash board, a team-painted face, iron edging, a boss, gilt strips, the straps behind),
    longbow (yew heartwood belly and sapwood back, horn nocks, a served string), the knight's lance (fluted shaft, a
    team-painted vamplate and spiral stripe, a square steel point), musket (a walnut stock, a browned octagonal barrel,
    the lock, brass furniture, the ramrod; the fusilier's with a socket bayonet), rifle and machine gun (polymer,
    blued steel, the belt of rounds). Each is modelled in the frame of the pivot that holds it (length along +y, the
    grip at the origin) and built with `machine.py`'s `build_groups` at four times its usual detail (`DETAIL`,
    `EDGE`, `CREVICE`, `AO_REACH`), each piece's uvs cut on its own (`UV_PIECES`: tubes unrolled round their axis,
    the rest smart-projected) and packed tightly. A piece made with `tint=True` goes in a `tint:` part that the game
    paints in the side's colour. `sculptedWeapon`/`sculptedShot` in `models.ts` draw them as plain (unskinned)
    meshes; without the files the code's own weapons and shots are drawn. `lighter.py` thins each to about 2,400
    triangles (a shot to 500), keeping its colours, joints and hard edges, as `w<era><kind>l.glb`/`s<name>l.glb`:
    where the processor draws (`Kit.rich` false) the game takes those.
  The game skins each on its own jointed pivots (`skinOn` in `models.ts`), so poses, weapons in the hands, the rider
  and every animation are as before; `Kit(own, rich, false)` (and `lineup.html?blender=0`) builds the code's own.

- **The people** (`assets/` → `src/assets/models/erawar/people/a<era><kind>.glb`, `a<era><kind>l.glb` and `tex/*.webp`,
  read by `artistPerson` in `sculpted.ts`, skinned by `artistBody`/`skinArtist` in `models.ts`): Quaternius' CC0
  Universal Base Characters (the body, head, eyes, brows, hair, beard) in his Modular Character Outfits - Fantasy
  (the peasant's and the ranger's) or, in the gunpowder and modern eras, in uniforms made from that body (`uniform.py`), credited in `public/models-license.txt`.
  - `tex.py` (plain Python, Pillow): the packs' colour maps at 1024 px, the peasant's dark browns lifted a little,
    his pale shirt and his sleeves (`masks.py` finds where the sleeves are on the picture) dyed in each side's colour
    (`peasant0`/`peasant1`) and in olive drab (`peasantOlive`), the ranger's greens turned to each side's colour, the
    base body's black shorts to hide browns (`skinHide`).
  - `uniform.py` (Blender): the gunpowder era's long coat and the modern era's combat uniform, both original, made
    from the base body itself: a copy with its head (and, under the coat, its hands) cut away, its surface smoothed
    where cloth hangs loose (so no muscle shows through) and its toes run together into shoes and boots, then every
    vertex pushed out along its normal by what covers it (`STANDOFF`: coat, breeches, gaiters and shoes, turned-back
    cuffs; jacket, trousers bloused over the boot tops, boots, gloves). It keeps the body's skin weights (so it bends
    with him at every joint) and his uvs, squeezed into the lower four fifths of one 1024 px picture; the coat's
    skirts (`tails`: open at the front, flaring, lined, swinging with the thighs) take the top fifth. Run alone it
    paints the pictures: the copy's triangles rasterised in uv space into a map of where each texel lies on the body
    (its position, normal and bones), and the paint worked out from that, so seams, pockets, buttons, cuffs and
    camouflage blotches fall where they belong and run on across the uv islands: `coat0`/`coat1` (each side's coat
    with the other side's colour on its cuffs, collar and lapels, a cream waistcoat, white breeches, black gaiters
    with buttons, shoes with buckles; turnbacks, pocket flaps and the back vent on the skirts; `coat0p`/`coat1p`, the
    broad areas alone, are what the processor's figure's vertex colours are sampled from) and `combat` (an original
    four-colour woodland camouflage of warped noise blotches, a buttoned placket, chest, sleeve and cargo pockets with
    flaps, seams, a webbing belt, laced boots, gloves). The cross-belts, the plate vest and the armband are sized to
    the cloth's girth where they sit (`girth`).
  - `people.py` (Blender): per era and kind (`DRESS`) the body, hair and outfit on one armature; the arms posed down
    from the packs' T and applied; under clothes only the head and neck of the body kept; what the packs lack added
    (a hide wrap and band, a sash; a nasal helm with a plume; a tricorn with lace and white cross-belts; a modern
    helmet, a plate vest with pouches and an armband); thinned by decimation to ~10k triangles (`a…glb`, drawn with
    the pictures) and ~3.5k (`a…l.glb`, for the processor's draw: the pictures' colours in the vertices); Cycles' AO
    baked into the vertices. Before the arms come down each hand is closed (`curl_hands`, `DRESS[...]["hands"]`): a fist
    round what it holds, or at rest a little curled; the swordsman's left arm is raised (`SHIELD_ARM`), its forearm
    across the front, and the shield's place and axes on that forearm go into the GLB (`shield`, `shieldBasis`), where
    `artistBody` straps it. The hand pivots are the fists' middles (the four fingers' loops).
    Its bones are mapped onto the game's joints (`JOINT`, `bone_joint`: pelvis → body, thighs → legs, calves, feet and
    toes (`ball_leaf` too) → knees, spine and clavicles → chest, neck and head → head, upper arms → arms, forearms,
    hands and fingers → elbows); each vertex keeps the two strongest. The joints' places (the posed bones' heads, in the game's
    frame, scaled 0.707 so the 1.81 m body stands 1.28 m) go in the GLB, and `artistBody` puts its pivots there.

## The bases

`units/fort.py` (with `units/fortlib.py`) models the four bases as game buildings, at x = 0 facing the lane (+x), the eye
at +z: a cave camp in a rock outcrop behind a stockade (a hide tent, a totem in the side's colour, a fire ring, a
tusk and bones), a stone castle (a keep with a tiled hip roof, a gatehouse with its portcullis, two round towers,
banners), a brick star fort (a battered bastion on a stone foot, cannon in the parapet, gun ports, a sentry box at the
point, a barrack and a powder store on the rampart, gabions), and a concrete bunker (board-marked concrete, stepped
slits, a steel door, sandbags, barbed wire, floodlights, a radar whose dish turns, a camouflage net); each with the
mast before it where the turrets stand (lashed logs, oak on stone or brick piers, steel lattice), its decks at the
turrets' places (`sim.ts` `turretAt`, `field.ts` `MAST_Z`). The stuffs are procedural (`fortlib.kind_material`):
ashlar and brick laid in courses with their mortar by the surface's own coordinates (`grain`: across and up each face,
round each tower), rock with its cracks, lichen and moss, bark, hide, board-marked concrete with its tie holes, tiles,
sacking, wicker, turf; Cycles bakes them onto the base's shape as one 2048 picture (colour × its shade), its relief
and its roughness and metal (`fort<era>(_n,_m)`). Faces that the eye never sees (turned straight away from it, or
lying on the ground) are left out, so the picture is spent on the rest; the game lets both sides of the faces cast
shadows.

Each part has a lot (`fortlib.py`): 0 stands, 2 falls when the base breaks, 3 when it is ablaze, 4 and 5 lie about
from then on (rubble, a fallen roof, a tower's broken stump, charred rafters), 6 turns (the dish). What lies about
often stands where a whole part stood, so the bake is split: what stands is baked from its own parts alone, what lies
from its own, and the two pictures are put together where the lying parts' faces are (`lying_mask`). The GLB has a
primitive per lot (`l<lot>`, `l<lot>t` for the side's colour: tiles, banners, the totem, painted pale and multiplied
by the side's colour in the game) and in `asset.extras` where the fires burn (in the order they are lit), the flags
stand, the scorch marks go, the camp fire, the floodlights' glass, the dish's pivot and the beacon.

## The woods and the distance

`units/woods.py` makes the woods (`scenery/trees.glb`): eight trees (a spruce, a fir, a Scots pine, two oaks, a beech, a
birch, a hazel bush) and a tuft of grass. Their leaves are not painted: twigs are modelled leaf by leaf and needle by
needle (lobed oak leaves in rosettes, toothed beech, birch and hazel leaves along their twigs, a spruce's spray, a
fir's flat spray, a pine's brushes of paired needles, a tuft of grass with seed heads), laid out on one sheet of eight
cells and rendered from straight above by Cycles: their colour, their own shade and the way each leaf faces, into one
picture with its cut-out (`leaves`, its colour carried out past the edges so far cards are not fringed) and its relief
(`leaves_n`). The bark is four tiles (a spruce's scaly plates, an oak's furrows, a beech's smooth grey skin, a birch's
white bark with its black marks) baked round a turned trunk, so they tile round a trunk and, faded over their foot,
along it (`bark<k>(_n)`). Each tree is a trunk and boughs (tubes with their bark's coordinates in whole tiles) and a
crown of leaf cards: a spruce's in whorls of drooping boughs, three cards along each (on edge, tipped, lying) and
sprays set upright round the stem between whorls, a Scots pine's in flat-topped clumps along its boughs, a
broadleaf's in clusters at its boughs' ends and over its crown's shell, their normals turned out from the crown so it
is lit as one mass. Cycles bakes each tree's shade (deep in the crown, under the boughs, at the foot) into its
vertices. Each crown is also a solid (`t<k>h`: blobs or skirts in the leaves' own colour, shaded): without the
lifelike look it is the crown. With the lifelike look where the processor draws, the game keeps its own woods and
tufts (`foliage.ts`, tuned for it): even the solid crowns under every fourth card made the phone's Wi-Fi test fail
twice in two where it passed twice without them. The grass tufts along the lane are `grass`, three cards crossed.

`units/scenery.py` builds each era's distance (`scenery/d<era>.glb`), all original designs, on the game's own land
(it reads `terrain.glb` and stands everything on it): 석기 a volcano with lava down its flank and its crater glowing,
standing stones and a dolmen on a knoll, hide tents round a fire, a drying rack, a cairn; 중세 a castle on a rocky hill
(curtain wall, round towers, a keep with corner turrets, a gatehouse, a road winding up), a tower windmill whose sails
turn, cottages of wattle and daub with their timbers and thatch, a hayrick, wattle fences; 화약 a village round a
church (nave, tower with its belfry and clock, a copper steeple), a redoubt of earth and gabions with its guns and
palisade; 현대 a city of glass and concrete towers, a factory's sawtooth sheds and chimneys, pylons and their wires, a
guyed radio mast. In fortlib's stuffs and its own (volcanic rock, lava, embers, thatch, daub and coloured plasters,
terracotta and slate, copper gone green, curtain walls of glass and concrete facades with their windows lit at
random, a mast's red and white paint, steel), baked by Cycles into one picture per era with its relief, roughness and
metal, and what glows (`scen<era>_e`: lava and embers, lit windows). Each piece's share of the picture is weighted
(`texel`): a building gets more for its size than a hill's broad slope. Faces turned away from the eye are left out.
`asset.extras` says where smoke rises (and its size and colour), where the windmill's hub is (its sails, `l6`, turn
about it) and where the lights blink.

## Making them again

1. Blender 4.2 LTS (headless is enough), e.g. the portable build from download.blender.org unpacked anywhere.
   For the people, the two packs' free "Standard" zips from quaternius.itch.io (`universal-base-characters`,
   `modular-character-outfits-fantasy`), unzipped side by side in one folder (`<packs dir>`).
2. `tools/blender/erawar/bake-all.sh <path to blender> <work dir> [<packs dir>]` (`BAKE_SAMPLES` sets Cycles' samples for the
   units' light, 48 by default; `TERRAIN_KEEP` the share of the land's triangles kept). One unit alone:
   `blender -b --python tools/blender/erawar/units/horse.py -- <out dir> <work dir>` (then `webp.py`); the machines:
   `blender -b --python tools/blender/erawar/units/machine.py -- <out dir> <work dir> [gun|tank]` then
   `python3 tools/blender/erawar/units/webp.py <work dir>/tex src/assets/models/erawar/units/tex` (`MACHINE_TEX` the
   pictures' size, 2048; `BAKE_SAMPLES` their shade's samples, 24; `PREVIEW=1` a Cycles picture of each); the
   turrets and the gear: `blender -b --python tools/blender/erawar/units/turret.py -- <out dir> <work dir>
   [turrets|props]` then `webp.py` as for the machines; one person:
   `blender -b --python tools/blender/erawar/assets/people.py -- <packs dir> <work dir> <out dir> 3 0` (after
   `masks.py` and `tex.py`; `AO_SAMPLES` sets Cycles' samples, 48 by default); the bases:
   `blender -b --python tools/blender/erawar/units/fort.py -- <out dir> <work dir> [0 1 2 3]` then `webp.py` into
   `src/assets/models/erawar/bases/tex` (`FORT_TEX` the pictures' size, 2048; `BAKE_SAMPLES` their shade's, 32).

The joints' names and places are the game's; the people's, the mammoth's, the horse's and the machines' come with them
in their GLBs: change them together. The horse's reins are still drawn by the code (they follow the bit and
the fist); the weapons are still Blender-sculpted (the CC0 packs on Google
Drive could not be fetched: its quota refused every file). Subdivided parts are thinned by Blender's decimation (`DECIMATE`, 0.5 by default) so
that a full lane draws as fast as the code's units did.

`lineup.html` (`?era=0..3`, `?blender=0` for the look without Blender, `?close=1`, `?walk=0`, `?kind=2&cam=head|profile|near|saddle|lance` for the mount close, `cam=far` a soldier's far side, `?turrets=1` the
four turrets in a row, `&era=N&cam=near` one close) shows every unit of an
era side by side, lit as in the game, and `window.fps()` counts its frames; `shoot.cjs <port> <query> <out.png>`
takes its picture.
`bases.html` (`?era=0..3`, `?side=0|1`, `?hurt=0..1` for its wear, `?cam=near|game|side|high|wide`, `?plain=1`,
`?fps=1` to count frames) shows one era's base on the field as the game does.
`scenery.html` (`?era=0..3`, `?cam=game|woods|tree|far`, `?x=` the eye along the lane, `?old=1` the code's woods and
distance, `?plain=1`, `?fps=1`) shows the field with an era's distance and the woods.

## Size in the single-file page

Every GLB the game inlines (`import.meta.glob(..., { query: "?inline" })`) is packed losslessly at build time —
four byte lanes, each byte as its difference from the one before, deflated (`scripts/pack-glb.mjs`, applied by the
`packed-glb` plugin in `vite.config.ts`) — and read back with `unpack` (`src/engine/packed.ts`), about 57% smaller.
A new GLB needs nothing more than reading it with `unpack(url)`. Every WebP is written with `units/webp.py`'s `save`:
colour maps at 75 (the horse 78, the land 80), relief (`_n`) and roughness and metal (`_m`) at 60, which look the
same in the game as at 82; `webp.py --again <dir>` makes a folder's WebPs again at those qualities.
