# 고양이 가두기's cat, sculpted in Blender

`cat.py` makes the ginger tabby the game shows (`src/assets/models/trapcat/`), the way 시대 전쟁's mammoth and horse
were made (`tools/blender/erawar/units/mammoth.py`, whose helpers it imports; nothing there is changed):

1. **Skin.** Metaball ellipsoids along a cat's lines (skull and cheekbones, muzzle and whisker pads, neck, chest, back,
   haunches, the legs with their knees, hocks and toes, a long tail carried in a curve), cupped ears joined before a
   voxel remesh, then sculpted: almond eye openings with lids, a nose leather with nostrils, the line of the mouth.
2. **Fur.** ~240,000 strands (ribbons of four segments) grown over the skin, each lying the way a cat's coat runs and
   kept out of the skin, long at the cheeks, chest and tail, short on the face; coloured as a ginger mackerel tabby
   (stripes, the forehead's M, cream chin, chest and toes, pink inside the ears).
3. **Shell.** The skin swollen by its fur and thinned to ~40,000 triangles (`catl.glb`: ~7,000 for the processor),
   laid out on a smoothed copy, and Cycles bakes the strands onto it (selected to active): their colour, their relief
   (a tangent normal map) and the shade they throw on one another, at twice the picture's size, then halved.
4. **Eyes and whiskers.** Eyeballs with their own picture (green-gold iris, slit pupil) and tapered whiskers.
5. **Joints.** Every vertex carries the two joints that move it, which are the pivots the game's code moves (torso, the
   chest that breathes, head, eyes that blink, ears, four legs, seven joints of the tail); their places go in the GLB.

```sh
BLENDER=/path/to/blender tools/blender/trapcat/make.sh [work dir]   # ~10 minutes on two cores
```

The pictures are saved as the game's WebPs by `tools/blender/erawar/units/webp.py`. The game reads them in
`src/games/trapcat/model.ts` (fetched before the garden is laid: `TRAP_CAT_FILES`, config `prepare`) and skins the
shell on its pivots in `view.ts` (`sculptedCat`; `trapCatLook.sculpted = false` brings back the code's cat).

`look.html` (with `npx vite`: `/tools/blender/trapcat/look.html?pose=trapped&cam=close&reflect=1`) shows the cat in the
garden in any pose; `shoot.cjs` takes a picture of it, or counts frames with `fps=1`.
