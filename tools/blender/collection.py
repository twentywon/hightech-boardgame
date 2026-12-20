"""Render the original miniatures used by the horizontal game picker.
From the project root: blender -b -t 3 -P tools/blender/collection.py [-- gomoku chess ...]
"""
import bpy
import math
import re
import sys
from pathlib import Path
from mathutils import Vector

pi = math.pi
cos, sin = math.cos, math.sin
root = Path(__file__).resolve().parents[2]
out = root / "src/assets/miniatures"
out.mkdir(exist_ok=True)
games = [s.lower().replace(" ", "-") for s in re.findall(r'en: "([^"]+)"', (root / "src/core/catalog.ts").read_text())]
white, ink, red, amber, orange = "fff7dd", "1c2838", "e9423b", "ffb931", "fa6c2a"
green, blue, teal, pink, purple, ice = "58b562", "3479e3", "15a895", "ed6488", "864fc7", "7adef7"
wood, maple, walnut, gold, grey, silver = "aa5426", "eba956", "572921", "e6a544", "667282", "bfced7"
team = [red, amber, green, blue, purple, teal, orange]
metal = {silver, gold, grey}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = 384
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 91
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.world = bpy.data.worlds.new("Softbox")
scene.world.color = (0.65, 0.68, 0.74)
bpy.ops.object.camera_add(location=(3, -8.5, 5.6))
cam = scene.camera = bpy.context.object
cam.data.type = "ORTHO"
cam.rotation_euler = (-cam.location).to_track_quat("-Z", "Y").to_euler()
for pos, power, size in [((-4, -5, 7), 660, 4), ((4, 2, 6), 780, 3), ((0, -4, 0), 48, 3)]:
    bpy.ops.object.light_add(type="AREA", location=pos)
    lamp = bpy.context.object
    lamp.data.shape = "DISK"
    lamp.data.size = size
    lamp.data.energy = power
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
font = bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
mats = {}
parts = []


def paint(c, bevel=0, smooth=False):
    o = bpy.context.object
    parts.append(o)
    if c not in mats:
        m = mats[c] = bpy.data.materials.new(c)
        m.use_nodes = True
        m.use_fake_user = True
        bs = m.node_tree.nodes.get("Principled BSDF").inputs
        bs["Base Color"].default_value = [pow(int(c[i:i+2], 16)/255, 2.2) for i in [0, 2, 4]] + [1]
        bs["Roughness"].default_value = .27 if c not in (wood, maple, white) else .41
        bs["Metallic"].default_value = .69 if c in metal else .06
    o.data.materials.append(mats[c])
    if smooth:
        for f in o.data.polygons:
            f.use_smooth = True
    if bevel:
        mod = o.modifiers.new("Round", "BEVEL")
        mod.width = bevel
        mod.segments = 4
        o.modifiers.new("Normals", "WEIGHTED_NORMAL")
    return o


def box(c, x, y, z, a, b, h, r=.04, yaw=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    o = bpy.context.object
    o.scale = (a, b, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.z = yaw
    return paint(c, min(r, a*.48, b*.48, h*.48))


def ball(c, x, y, z, r, ry=None, rz=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=20, location=(x, y, z))
    obj = paint(c, smooth=True)
    obj.scale = (r, ry or r, rz or r)
    return obj


def disc(c, x, y, z, r, h, bevel=.035, n=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=(x, y, z))
    return paint(c, min(r*.5, h*.42, bevel))


def ring(c, x, y, z, r, t=.03, angle=0):
    bpy.ops.mesh.primitive_torus_add(location=(x, y, z), major_radius=r, minor_radius=t, major_segments=48)
    obj = paint(c, smooth=True)
    obj.rotation_euler.x = angle
    return obj


def stick(c, a, b, radius):
    a, b = Vector(a), Vector(b)
    obj = disc(c, *((a+b)*.5), radius, (b-a).length, .012, 16)
    obj.rotation_euler = (b-a).to_track_quat("Z", "Y").to_euler()
    return obj


def text(s, c, x, y, z, size, front=False, yaw=0):
    bpy.ops.object.text_add(location=(x, y, z))
    o = paint(c)
    o.data.font = font
    o.data.align_x = o.data.align_y = 'CENTER'
    o.data.size, o.data.body, o.data.extrude = size, s, .009
    o.rotation_euler = (pi/2 if front else 0, 0, yaw)
    return o


def pawn(c, x, y, h=1, queen=False):
    base = len(parts)
    disc(c, 0, 0, .11, .48, .22, .08)
    disc(c, 0, 0, .26, .405, .16)
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=.36, radius2=.19, depth=.6, location=(0, 0, .61))
    paint(c, .045)
    disc(c, 0, 0, .94, .34, .12)
    if queen:
        ring(gold, 0, 0, .95, .33)
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=.23, radius2=.39, depth=.4, location=(0, 0, 1.18))
        paint(c, .04)
        for i in range(8):
            ball(gold, .33*cos(i*pi/4), .33*sin(i*pi/4), 1.39, .072)
        ball(c, 0, 0, 1.39, .24)
        ball(gold, 0, 0, 1.67, .085)
    else:
        ball(c, 0, 0, 1.25, .315)
    for o in parts[base:]:
        o.location = o.location*h + Vector((x, y, 0))
        o.scale *= h


def dice(x, y, z, c, size=1, number=5):
    box(c, x, y, z, size, size, size, .14*size)
    pip = ink if c == white else white
    for face, count in enumerate([number, 3, 2]):
        for i in {1:[4], 2:[0,8], 3:[0,4,8], 4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8]}[count]:
            a, b = (i%3-1)*size*.263, (i//3-1)*size*.263
            k = size*.491
            v = [(a, b, k), (a, -k, b), (k, a, b)][face]
            ball(red if count == 1 else pip, x+v[0], y+v[1], z+v[2], size*(.147 if count == 1 else .08))


def tiles(n, cols, text0="", side=1.85, base=walnut):
    box(base, 0, 0, .1, side+.19, side+.19, .24, .09)
    step = side/n
    for i in range(n*n):
        c = cols[i%len(cols)]
        if c == "-":
            continue
        x, y = ((i%n-(n-1)*.5)*step, ((n-1)*.5-i//n)*step)
        box(c, x, y, .27, step*.965, step*.965, .16, .035)
        if text0 and text0[i] != " ":
            text(text0[i], white if c != white else ink, x, y, .361, step*.66)


def cards(rank, symbol, c):
    for i, (angle, col, face) in enumerate([(.48, ink, "K"), (.08, red, "7"), (-.33, c, rank)]):
        o = len(parts)
        box(white, 0, 0, .91, 1.15, .092, 1.68, .044)
        text(face, col, -.34, -.051, 1.49, .36, True)
        text(symbol if i == 2 else "♦", col, 0, -.052, .91, 1.06, True)
        text(face, col, .34, -.051, .3, .34, True)
        for obj in parts[o:]:
            obj.location.rotate(__import__('mathutils').Euler((0, -angle, 0)))
            obj.location += Vector(((i-1)*.35, -i*.134, .1))
            obj.rotation_euler.y = -angle


def board(c=maple, count=5):
    box(wood, 0, 0, .12, 2.1, 2.1, .26, .105)
    box(c, 0, 0, .24, 2.03, 2.03, .11, .047)
    for i in range(count):
        u = (i/(count-1)-.5)*1.72
        box(walnut, u, 0, .298, .015, 1.74, .009, 0)
        box(walnut, 0, u, .298, 1.74, .015, .009, 0)


def model(g):
    if g in ("gomoku", "go", "twist-five"):
        board(maple if g == "gomoku" else ("ca8945" if g == "go" else wood))
        for xi, yi, t in [(-2,-1,0),(-1,-1,0),(0,-1,0),(1,-1,0),(-1,0,1),(0,1,1),(0,0,1),(1,0,1),(-2,1,0),(1,2,0)]:
            ball((white if t else ink) if g != "twist-five" else (red if t else white), xi*.43, yi*.43, .377, .196, rz=.105)
        if g == "twist-five":
            for i in (-1,1):
                box(gold, i*.212, 0, .305, .029, 2, .024)
    elif g == "reversi":
        tiles(4,[teal],base=ink)
        for i in [1,4,5,6,7,8,9,10,14]:
            x=(i%4-1.5)*.462
            y=(i//4-1.5)*.462
            disc(ink if i in (5,7,10,14) else white, x,y,.405,.197,.101)
    elif g in ("chess","queens-on-the-board","game-of-the-amazons","ludo","wall-race","chinese-checkers"):
        if g in ("ludo","wall-race","chinese-checkers"):
            pawn(blue,-.54,.28,.9)
            pawn(red,.37,.3,1.06)
            pawn(amber,.02,-.52,.7)
            if g == "wall-race":
                box(wood,.2,-.1,.43,1.75,.1,.82)
            elif g == "ludo":
                dice(.75,-.62,.27,white,.54)
        else:
            pawn(ink if g=="chess" else (red if g=="game-of-the-amazons" else purple),-.43,.1,1.24,True)
            pawn(white,.53,-.16,.87,g != "chess")
    elif g in ("yacht-dice","snakes-and-ladders","continent-conquest","backgammon"):
        dice(-.54,.04,.55,white,1.1,5)
        dice(.52,-.33,.5,red if g != "backgammon" else ink,1,1)
        dice(.37,.61,.64,blue if g != "snakes-and-ladders" else green,1,4)
        if g == "continent-conquest":
            dice(-.54,.04,1.5,teal,.8,6)
    elif g == "four-in-a-row":
        box(blue, 0, 0, .9, 2.49, .28, 1.78, .09)
        for x in (-1.12, 1.12):
            box(ink, x, 0, .083, .24, 1.12, .16)
        for i, row in enumerate(["RRRRB", "BBRBB", ".RBR.", "..B.."]):
            for j, color in enumerate(row):
                c = {"R": red, "B": amber, ".": ink}[color]
                stick(c, ((j-2)*.464, -.137, .29+i*.41), ((j-2)*.464, -.184, .29+i*.41), .177)
    elif g in ("gonu", "nine-men's-morris"):
        box(maple if g == "gonu" else teal, 0, 0, .108, 2.28, 2.28, .226, .093)
        for r in (.948, .622, .298):
            for t in (-r, r):
                box(walnut, 0, t, .232, 2*r, .031, .023)
                box(walnut, t, 0, .232, .031, 2*r, .023)
        for k in (-1, 1):
            for j in (0, 1):
                box(walnut, 0 if j else k*.609, k*.609 if j else 0, .232,
                    .031 if j else .66, .66 if j else .031, .022)
        if g == "gonu":
            for i in (-1,1):
                box(walnut, 0, 0, .232, 2.69, .031, .021, .005, i*pi/4)
        for i,(x,y) in enumerate([(-3,-3),(3,0),(0,-2),(-2,2),(1,1),(3,3),(-2,0)]):
            disc((red if g == "gonu" else ink) if i%2 == 0 else white, x*.31, y*.31, .303, .169, .129)
    elif g in ("janggi", "checkers", "alkkagi", "carrom"):
        for i,(x,y,h) in enumerate([(-.53,.32,3),(.5,.4,2),(.16,-.54,1)]):
            c = (ink if i==0 else white) if g=="alkkagi" else (blue if not i else red)
            if g == "carrom":
                c = (wood, white, red)[i]
                h = 1
            for k in range(h):
                disc(maple if g=="janggi" else c,x,y,.127+k*.249,.489,.235,.04,8 if g=="janggi" else 48)
            z = h*.249
            ring(c if g=="janggi" else (gold if i==0 else walnut),x,y,z,.35,.019)
            if g=="janggi":
                text(["王","車","馬"][i],c,x,y,z+.001,.55).data.font=hangul
    elif g=="yut-nori":
        for i in range(4):
            x=(i-1.5)*.425
            y=.22*sin(i*1.7)
            box(wood,x,y,.16,.39,2,.31,.148)
            if i!=1:
                box(maple,x,y,.298,.35,1.87,.046,.02)
                for j in [-.54,0,.54]:
                    for t in [-1,1]:
                        box(walnut,x,y+j,.325,.034,.306,.013,.004,t*.77)
    elif g=="hexa-germ-war":
        for i in range(7):
            a=i*pi/3
            x,y=(.69*cos(a),.69*sin(a)) if i<6 else (0,0)
            disc(ice if i%2 else red,x,y,.21,.39,.25,.025,6)
            ball(blue if i%2 else orange,x,y,.33,.234,rz=.155)
    elif g=="dots-and-boxes":
        tiles(3,[white,ice,white,pink,white,pink,white,ice,white],base=blue)
        for x in range(4):
            for y in range(4):
                ball(ink,(x-1.5)*.62,(y-1.5)*.62,.35,.054)
        stick(amber,(.75,-1,.38),(1.15,.8,.89),.097)
        stick(pink,(1.15,.8,.89),(1.19,.98,.94),.1)
    elif g=="hex":
        for x in range(4):
            for y in range(4):
                disc(red if (x+y*2)%3==0 else (blue if (x*2-y)%3==1 else white), (x-1.5)*.48+(y-1.5)*.24,(y-1.5)*.427,.19,.27,.2,.019,6)
    elif g=="mancala":
        box(wood,0,0,.19,2.74,1.58,.43,.19)
        for i in range(4):
            for j in range(2):
                x,y=(i-1.5)*.633,(j-.5)*.699
                disc(walnut,x,y,.412,.281,.034)
                for k in range(3):
                    ball(team[(i*3+j+k)%7],x+cos(k*2.1)*.119,y+sin(k*2.1)*.119,.5,.116)
    elif g in ("spider","old-maid","one-card","indian-poker","hula","klondike","freecell"):
        ranks = {"spider":("A","♠",ink),"freecell":("K","♣",teal),"klondike":("Q","♥",red),"indian-poker":("9","♠",ink),"hula":("7","♦",red),"one-card":("2","♥",red),"old-maid":("J","★",purple)}
        cards(*ranks[g])
    elif g=="world-tour":
        disc(walnut,0,0,.1,.69,.2,.08)
        disc(gold,0,0,.215,.55,.05)
        disc(wood,0,0,.38,.14,.37)
        ring(gold,0,0,1.6,1.08,.046,pi/2)
        ball("1688d6",0,0,1.6,.96)
        for lat,lon,a,b in [(32,-18,.47,.32),(13,-6,.27,.24),(-18,-1,.19,.39),(54,56,.48,.23),(27,65,.26,.33),(-30,69,.31,.16),(55,-55,.15,.13),(48,12,.12,.12)]:
            v = Vector((sin(math.radians(lon))*cos(math.radians(lat)), -cos(math.radians(lon))*cos(math.radians(lat)), sin(math.radians(lat))))
            o=ball("75bf56",*(v*.89+Vector((0,0,1.6))),a,b,.128)
            o.rotation_euler=v.to_track_quat("Z","Y").to_euler()
    elif g in ("battleship","river-crossing"):
        navy=g=="battleship"
        ball(blue if navy else ice,0,0,0,1.52,.78,.14)
        for i,c in enumerate([ink,grey,silver] if navy else [walnut,wood,maple]):
            box(c,0,0,.2+i*.12,2+i*.22,.77+i*.08,.2,.09)
        if navy:
            for i in range(3):
                box([grey,ice,ink][i],-.17,0,.58+i*.2,.85-i*.17,.58-i*.09,.21)
            for d in (-1,1):
                disc(grey,.83*d,0,.59,.2,.23)
                stick(ink,(.83*d,0,.67),(1.38*d,0,.92),.066)
        else:
            stick(wood,(-.5,0,.5),(.37,-.86,.06),.045)
            box(wood,.32,-.82,.1,.52,.2,.07,.04,-.78)
            pawn(green,.56,0,.69)
        stick(wood,(-.45,0,.5),(-.45,0,1.73),.035)
        box(red,-.17,0,1.55,.56,.05,.33)
    elif g in ("hare-and-hounds","fox-and-geese","whack-a-mole","trap-the-cat","frog-hop","snake","claw-machine"):
        c={"hare-and-hounds":white,"fox-and-geese":orange,"trap-the-cat":ink,"whack-a-mole":wood,"claw-machine":maple}.get(g,green)
        if g=="whack-a-mole":
            disc(ink,0,0,.1,1.06,.2)
            ring(amber,0,0,.22,1.02,.13)
        if g=="snake":
            for i in range(5):
                ball(teal if i%2 else green,-.57+i*.29,.45*cos(i*1.2),.0,.37)
        ball(c,0,0,.79,.91,.8,.84)
        for i in (-1,1):
            if g=="hare-and-hounds":
                for y,r,k in [(0,.24,c),(-.09,.145,pink)]:
                    ball(k,i*.44,y,1.96,r,r*.8,.78).rotation_euler.y=i*.23
            if g in ("trap-the-cat","fox-and-geese"):
                bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.48,radius2=.04,depth=.81,location=(i*.56,0,1.52))
                paint(c,.04)
            if g in ("whack-a-mole","claw-machine"):
                ball(c,.74*i,0,1.24,.32)
                ball(pink,.74*i,-.16,1.24,.20)
            h=1.4 if g=="frog-hop" else 1.05
            ball(white,i*.38,-.6,h,.245)
            ball(ink,i*.38,-.781,h,.137)
            ball(white,i*.38+.049,-.88,h+.067,.041)
            ball(white if g!="frog-hop" else amber,i*.21,-.729,.72,.32,.17,.23)
            ball(c,i*.76,-.48,.4,.242,.31,.23)
        ball(pink if c==wood else ink,0,-.9,.79,.13,.1,.101)
        if g=="claw-machine":
            for i in (-1,1):
                stick(silver,(0,0,1.94),(i,0,1.63),.097)
                stick(grey,(i,0,1.63),(i*.94,0,.87),.071)
            disc(red,0,0,2.03,.24,.44)
    elif g in ("pocket-ball","carom-billiards","marble-shot","marble-push"):
        colors={"pocket-ball":[red,amber,ink],"carom-billiards":[red,white,amber],"marble-shot":[ice,pink,green],"marble-push":[ink,ink,white]}[g]
        for i,(x,y) in enumerate([(-.63,.2),(.51,.4),(.14,-.69)]):
            ball(colors[i],x,y,.57,.57)
            if g=="pocket-ball":
                disc(white,x,y,.57*1.948,.22,.044)
                text("138"[i],ink,x,y,1.14,.32)
            if g=="marble-shot":
                ring([blue,red,teal][i],x,y,.57,.54,.043,1-i*.4)
    elif g in ("number-baseball","soccer","basketball","bowling"):
        c={"number-baseball":white,"soccer":white,"basketball":orange,"bowling":purple}[g]
        ball(c,0,0,1,1)
        if g=="basketball":
            ring(ink,0,0,1,1,.027)
            ring(ink,0,0,1,1,.027,pi/2).rotation_euler.z=1.1
        if g in ("basketball","number-baseball"):
            for i in (-1,1):
                ring(ink if c==orange else red,i*.62,0,1,.781,.028,pi/2).rotation_euler.z=pi/2
        if g=="soccer":
            for j in range(10):
                v=Vector((cos(j*pi/5),sin(j*pi/5),(-1)**j*.57)).normalized()
                disc(ink,*(v*.937+Vector((0,0,1))),.322,.161,.03,5).rotation_euler=v.to_track_quat("Z","Y").to_euler()
            disc(ink,0,0,1.94,.336,.161,.03,5)
        if g=="bowling":
            for x,y in [(.1,-.4),(-.27,-.14),(.21,.02)]:
                ball(ink,x,y,1+math.sqrt(1-x*x-y*y),.123)
            for x in (-1.1,-.44):
                ball(white,x,.79,.68,.352,.352,.68)
                disc(red,x,.79,1.36,.18,.8)
                ball(white,x,.79,1.77,.245,.245,.35)
    elif g=="badminton":
        ball(white,0,0,.37,.353)
        disc(green,0,0,.505,.37,.19)
        for i in range(16):
            a=i*pi/8
            o=ball("fffef6",.541*cos(a),.541*sin(a),1.197,.058,.173,.699)
            o.rotation_euler=(0,.36,a)
            stick(white,(.26*cos(a),.26*sin(a),.61),(.72*cos(a),.72*sin(a),1.72),.031)
        ring(teal,0,0,.95,.44,.035)
        ring(amber,0,0,1.15,.52,.032)
    elif g=="table-tennis":
        for i,c in enumerate([ink,maple,red]):
            disc(c,0,.23,.15+i*.089,.82,.095)
        box(wood,0,-1,.24,.326,1.33,.21,.064)
        box(blue,0,-1.19,.352,.21,.84,.04)
        ball(amber,.76,-.48,.47,.36)
    elif g in ("air-hockey","curling"):
        disc(ink,.71,-.57,.12,.466,.234)
        for i,c in enumerate([ink,red if g=="air-hockey" else grey,silver if g=="curling" else red]):
            disc(c,-.33,.19,.136+i*.162,.84-i*.06,.21,.079)
        if g=="air-hockey":
            disc(red,-.33,.19,.823,.359,.978,.146)
        else:
            disc(red,-.33,.19,.612,.585,.183,.084)
            box(red,-.42,.19,.85,.255,.211,.501)
            box(red,-.13,.19,1.07,.889,.211,.14)
    elif g in ("darts","archery","shooting","archer-duel"):
        colors={"darts":[ink,green,ink,white,red],"shooting":[grey,white,ink,white,red],"archery":[blue,white,blue,red,amber],"archer-duel":[wood,maple,red,white,red]}[g]
        for i,c in enumerate(colors):
            disc(c,0,-i*.057,1,1-i*.204,.112).rotation_euler.x=pi/2
        stick(wood,(0,-.26,1),(.72,-1.53,1.559),.044)
        for a in [0,1.57]:
            box(red if g!="darts" else blue,.72,-1.53,1.559,.11,.491,.25).rotation_euler=(.0,a,.5)
    elif g in ("mini-golf","peg-solitaire","territory"):
        if g=="mini-golf":
            disc(green,0,0,.08,1.06,.16)
            disc(ink,-.38,.11,.163,.19,.03)
            disc(white,-.38,.11,1.09,.028,1.92)
            box(red,-.04,.11,1.76,.66,.053,.484)
            ball(white,.538,-.432,.38,.234)
        else:
            board(wood,5)
            for i in range(5):
                for j in range(5):
                    if g=="peg-solitaire" and (i in (0,4) and j in (0,4) or i==j==2):
                        continue
                    ball((ice if g=="peg-solitaire" else team[(i+j)%3]),(i-2)*.39,(j-2)*.39,.296,.161)
    elif g in ("parking-escape","slot-car","valet-parking","train-tracks","tactical-battle"):
        c={"parking-escape":red,"slot-car":blue,"valet-parking":amber,"train-tracks":green,"tactical-battle":teal}[g]
        box(c,0,0,.55,2.6,1.25,.71,.21)
        box(ink,-.24,0,1.07,1.34,1.11,.698,.22)
        box(c,-.24,0,1.374,1.29,1.096,.185,.09)
        for i in (-1,1):
            for j in (-1,1):
                stick(ink,(i*.77,j*.51,.413),(i*.77,j*.78,.413),.365)
                stick(silver,(i*.77,j*.78,.413),(i*.77,j*.808,.413),.204)
            stick(white,(1.209,i*.344,.587),(1.321,i*.344,.587),.126)
        if g=="train-tracks":
            disc(ink,.79,0,1.35,.238,.96)
            disc(gold,.79,0,1.81,.31,.113)
        if g=="tactical-battle":
            stick(grey,(0,0,1.22),(1.82,0,1.28),.091)
        if g=="slot-car":
            box(red,-1.28,0,1.13,.27,1.56,.129)
    elif g=="table-soccer":
        stick(silver,(-1.2,0,.85),(1.2,0,.85),.06)
        for d,c in [(-1,red),(1,blue)]:
            box(ink,d*.57,0,.386,.247,.199,.731)
            box(c,d*.57,0,.866,.437,.311,.6,.117)
            ball(maple,d*.57,0,1.33,.192)
            box(c,d*.57,-.04,.12,.33,.325,.19)
        ball(white,0,-.41,.24,.23)

    elif g in ("dominoes","tile-rummy","number-code","mahjong-solitaire"):
        for i in range(3):
            x=(i-1)*.754
            c=ink if g=="number-code" and i%2==0 else white
            box(green if g=="mahjong-solitaire" else walnut,x,0,.13,.739,1.29,.24,.058)
            box(c,x,0,.311,.737,1.3,.306,.073)
            if g=="dominoes":
                box(ink,x,0,.472,.57,.034,.021)
                for j in (-1,1):
                    for k in range(i+2+(j==1)):
                        ball(ink,x+[-.17,.17,0,.17,-.17][k],j*.32+[-.165,.165,0,-.165,.165][k],.467,.063)
            else:
                o=text(("中發東" if g=="mahjong-solitaire" else "357")[i],white if c==ink else [red,green,blue][i],x,0,.47,.803)
                if g=="mahjong-solitaire":
                    o.data.font=hangul
    elif g in ("water-pouring","tuho"):
        if g=="tuho":
            ball(red,0,0,.556,.625,.625,.73)
            disc(wood,0,0,1.19,.371,.6)
            ring(gold,0,0,1.5,.389,.079)
            disc(ink,0,0,1.502,.339,.048)
            for k in (-1,1):
                stick(amber,(0,0,1.42),(.63*k,0,2.8),.044)
                ball(blue if k<0 else red,.607*k,0,2.78,.105,.072,.25).rotation_euler.y=.434*k
        else:
            for i in range(3):
                x, h=(i-1)*.77,[1.12,1.73,.83][i]
                disc(ice,x,0,h*.5,.354,h,.086)
                disc([teal,blue,"23b5d3"][i],x,0,h*.374,.36,h*.707)
                ring(white,x,0,h,.35,.049)
                for j in range(1,int(h/.2)):
                    box(white,x,-.352,j*.2,.192 if j%2 else .128,.038,.026)
    elif g in ("tower-of-hanoi","nim"):
        if g=="tower-of-hanoi":
            disc(wood,0,0,.14,1,.24)
            disc(maple,0,0,1,.103,2)
            for i in range(5):
                disc(team[4-i],0,0,.39+i*.295,.93-i*.15,.29,.102)
        else:
            for i in range(7):
                stick(maple,(-1,(i-3)*.22,.1),(1,(i-3)*.22,.1),.077)
                ball(red,1,(i-3)*.22,.1,.112)
    elif g in ("lights-on","light-cable","bulb-link"):
        for i in range(1 if g=="lights-on" else 2):
            x=i*1.352
            for k in range(4):
                disc([ink,silver,grey,silver][k],x,0,.147+k*.104,.328,.101)
            disc(gold,x,0,.568,.36,.361)
            ball([amber,ice if g=="bulb-link" else green][i],x,0,1.123,.662,.662,.689)
            for k in range(5):
                a=k*pi/4
                stick(orange,(x+.772*cos(a),0,1.12+.772*sin(a)),(x+.973*cos(a),0,1.12+.973*sin(a)),.041)
    elif g in ("telescope-push","pipes","laser-reflection","laser-chess"):
        c={"telescope-push":gold,"pipes":green,"laser-reflection":blue,"laser-chess":red}[g]
        if g in ("laser-chess","telescope-push"):
            for x,y in [(-.68,-.3),(-.77,.65),(.555,-.05)]:
                stick(walnut,(x,y,0),(-.293,0,.84),.074)
        else:
            disc(c,-.476,0,.48,.328,.96)
            disc(ink,-.476,0,.129,.438,.173)
        for i in range(4):
            stick(c if i%2==0 else ink,(-.88+i*.52,0,.9),(-.342+i*.52,0,.9),.271+i*.041)
        stick(ice if g!="pipes" else grey,(1.2,0,.9),(1.232,0,.9),.294)
    elif g in ("minesweeper","russian-roulette"):
        if g=="minesweeper":
            ball(ink,0,0,.87,.82)
            for i in range(12):
                a=i*pi/6
                stick(grey,(0,0,.88),(cos(a),sin(a),.9+(-1)**i*.493),.088)
            stick(red,(.0,-.78,.935),(.13,-1.06,1.053),.169)
            disc(red,0,0,1.69,.25,.228)
        else:
            disc(grey,0,0,.69,.938,1.373)
            disc(silver,0,0,1.37,.924,.104)
            for i in range(6):
                disc(gold if i==4 else ink,.6*cos(i*pi/3),.6*sin(i*pi/3),1.43,.23,.045)
    elif g in ("fruit-merge","meat-grill","fishing"):
        if g=="fruit-merge":
            for i,(x,y) in enumerate([(-.47,0),(.493,.029),(.127,-.604)]):
                r=[.522,.443,.371][i]
                ball([red,amber,green][i],x,y,r,r)
                stick(wood,(x,y,r*2),(x+.04,y,r*2+.136),.033)
                ball(teal,x-.131,y,2*r+.065,.17,.07,.061).rotation_euler.y=.406
        elif g=="fishing":
            ball(orange,0,0,.61,.888,.411,.579)
            ball(red,-.853,0,.61,.278,.141,.452)
            for x in (-.41,.05):
                ball(white,x,0,.61,.104,.423,.583)
            ball(ink,.53,-.342,.73,.084)
        else:
            disc(red,0,0,.28,1.05,.514)
            disc(ink,0,0,.565,1,.11)
            for j in range(-5,6):
                box(silver,0,j*.162,.655,1.98*math.sqrt(1-(j*.162)**2),.045,.055)
            for x,y in [(-.37,.157),(.29,-.18)]:
                box(pink,x,y,.755,.532,1.02,.142,.068,-.185)
                for j in range(3):
                    box(white,x,y+(j-1)*.237,.832,.49,.064,.021,.01,-.198)
    elif g in ("gold-raid","balance-quiz","hashi"):
        if g=="balance-quiz":
            disc(wood,0,0,.121,.519,.223)
            stick(gold,(0,0,0),(0,0,1.644),.062)
            stick(wood,(-.83,0,1.46),(.83,0,1.46),.079)
        for i in (-1,1):
            h=0 if g!="balance-quiz" else .5
            for k in range((5+i*2) if g=="gold-raid" else 1):
                disc(gold if g!="hashi" else blue,i*.73,0,h+.07+k*.121,.5,.135)
            if g=="balance-quiz":
                for d in (-1,1):
                    stick(ink,(i*.73,0,1.46),(i*.73,d*.46,h+.074),.023)
            if g=="hashi":
                text(str(3+i),white,i*.73,0,.154,.643)
        if g=="hashi":
            for i in (-1,1):
                stick(wood,(-.25,.13*i,.074),(.25,.13*i,.074),.036)
    elif g in ("building-puzzle","falling-blocks","brick-breaker","glide-cube","hex-conquest","tents"):
        for i in range(3):
            for j in range([2,3,1][i]):
                c=team[(len(g)+i+j)%7]
                if g=="hex-conquest":
                    disc(c,(i-1)*.66,0,j*.266+.157,.375,.255,.021,6)
                elif g=="tents":
                    if j==0:
                        bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.597,radius2=.03,depth=.98,location=((i-1)*.772,.39 if i==1 else -.21,.5))
                        paint(c,.035)
                else:
                    box(c,(i-1)*.599,0,.336+j*.595,.586,.588,.586,.065)
        if g=="brick-breaker":
            ball(white,.73,0,1.39,.24)
    elif g in ("2048","sliding-puzzle","tic-tac-toe","star-battle","royal-game-of-ur","knight-tour","turning-maze","haunted-mirrors","hnefatafl"):
        colors,marks={
            "2048":([amber,orange,red,purple],"2484"),
            "sliding-puzzle":([blue,teal,blue,teal,blue,teal,blue,teal,"-"],"12345678 "),
            "tic-tac-toe":([red,teal,red,teal,red,teal,white,teal,red],"XOXOXO OX"),
            "star-battle":([ink,blue,blue,purple],"★  ★"),
            "royal-game-of-ur":([white,wood,blue],"✿●✿●✿●✿●✿"),
            "knight-tour":([white,walnut],"♞  ♞"),
            "turning-maze":([blue,teal,amber],"┌┐┐└┘│ ─┘"),
            "haunted-mirrors":([purple,ink,teal],"◉╱ ╱ ◉◉╲ "),
            "hnefatafl":([white,wood],"●●●●♛●●●●")}[g]
        tiles(int(math.sqrt(len(marks))),colors,marks)

    else:
        return False
    return True


def render(g):
    for obj in parts:
        bpy.data.objects.remove(obj,do_unlink=True)
    parts.clear()
    bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
    if not model(g):
        raise ValueError(f"Missing miniature for {g}")
    bpy.context.view_layer.update()
    rotation = cam.rotation_euler.to_matrix()
    bounds = [rotation.transposed() @ (o.matrix_world @ Vector(p)) for o in parts for p in o.bound_box]
    lo, hi = (Vector([fn(v[i] for v in bounds) for i in range(3)]) for fn in [min,max])
    cam.location = rotation @ ((hi+lo)*.5 + Vector((0,0,10)))
    cam.data.ortho_scale = max(hi.x-lo.x,hi.y-lo.y)*1.07
    scene.render.filepath = str(out/(g+".webp"))
    bpy.ops.render.render(write_still=True)


hangul = bpy.data.fonts.load("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc")
for f in [font,hangul]:
    f.use_fake_user = True
for name in (sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else games):
    render(name)
