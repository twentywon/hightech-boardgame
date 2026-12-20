"""Render the original miniatures used by the game grid.
From the project root: blender -b -t 3 -P tools/blender/collection.py [-- gomoku chess ...]
"""
import bpy
import math
import json
import re
import sys
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
out = root / "src/assets/miniatures"
out.mkdir(exist_ok=True)
games = [s.lower().replace(" ", "-") for s in re.findall(r'en: "([^"]+)"', (root / "src/core/catalog.ts").read_text())]
# Blender executes -P as a script, so add the sibling modules to its search path.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from miniature_kit import (
    amber, ball, blue, board, box, cam, cos, dice, disc, gold, green, grey, hangul, ice,
    ink, maple, orange, paint, parts, pawn, pi, pink, polygon, purple, red, ring, scene,
    segment, silver, sin, stick, teal, team, text, tiles, walnut, white, wood,
)
from collection_scenes import SCENES


def collision(carrom):
    # A heavy striker and a smaller target at the instant of contact.
    for x, y, c, r, tilt in [(-.52,-.16,"f4ba5c" if carrom else "101824",.62,0),
                              (.56,.24,"ca1a29" if carrom else white,.46,.37)]:
        start = len(parts)
        if carrom:
            disc(c,0,0,0,r,.27,.067)
            for a in [.5,.78]:
                ring(walnut if tilt == 0 else white,0,0,.136,r*a,.022)
            disc(walnut if tilt == 0 else white,0,0,.131,r*.155,.02,.006)
        else:
            ball(c,0,0,0,r,rz=.275)
        for o in parts[start:]:
            from mathutils import Matrix
            o.matrix_world = Matrix.Translation((x,y,.23+tilt*.67)) @ Matrix.Rotation(-tilt,4,"Y") @ o.matrix_basis
    for k in range(3):
        t = -.88 + k*.83
        stick(amber, (.02+cos(t)*.15,-.03,.6+sin(t)*.12),(.12+cos(t)*.33,-.03,.96+sin(t)*.19),.046)
    for k in range(2):
        stick(teal,(-1.55+.14*k,-.11-.29*k,.22),(-1.1+.14*k,-.07-.29*k,.22),.043)

def polygon(c, points, height, base, bevel=.008):
    count = len(points)
    vertices = [(x,y,base+dz) for dz in (0,height) for x,y in points]
    faces = [tuple(reversed(range(count))), tuple(range(count,2*count))]
    for i in range(count):
        j = (i+1) % count
        faces.append((i,j,count+j,count+i))
    mesh = bpy.data.meshes.new("Cutout")
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new("Piece",mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return paint(c,bevel)

def animal(kind, offset, scale):
    # Share the playing pieces' rounded profiles and screen-printed markings.
    data = json.loads((root/"src/games/table/animals.json").read_text())[kind]
    start = len(parts)
    disc(data["rim"],0,0,.06,.395,.12)
    disc(data["wood"],0,0,.132,.345,.043)
    def profile(points, color, base, thickness, edge=0):
        pts = [Vector((x/100,y/100)) for x,y in points]
        curve = []
        for i,p in enumerate(pts):
            a = (pts[i-1]+p)/2
            b = (pts[(i+1)%len(pts)]+p)/2
            for k in range(5):
                u = k/5
                curve.append(tuple((1-u)**2*a+2*(1-u)*u*p+u*u*b))
        obj = polygon(color,curve,thickness,base,edge)
        obj.rotation_euler.x = pi/2
        obj.location.z = .137
    profile(data["shape"],data["wood"],-.155,.31,.018)
    for i,(color,points) in enumerate(data["print"]):
        profile(points,color,.156+i*.004,.003)
    x,y = data["eye"]
    ball("211819",x/100,-.178,.137+y/100,.04)
    for o in parts[start:]:
        o.location = o.location*scale + Vector(offset)
        o.scale *= scale

def designs(g):
    if g == "hare-and-hounds":
        animal("hound",(-.59,.12,0),1.2)
        animal("hare",(.6,-.07,0),1.1)
    elif g == "fox-and-geese":
        animal("goose",(-.54,.03,0),1)
        animal("fox",(.48,0,0),1.16)
    elif g == "janggi":
        for x,y,h,mark,c in [(.54,.42,.17,"漢","c01b22"),(-.43,-.36,.23,"楚","00765d")]:
            disc("b76028",x,y,h,.805,h*1.9,.055,8)
            disc("ffda94",x,y,h*2,.787,.12,.04,8)
            for i in range(8):
                a,b=i*pi/4,(i+1)*pi/4
                stick(c,(x+.68*cos(a),y+.68*sin(a),2*h+.061),(x+.68*cos(b),y+.68*sin(b),2*h+.061),.023)
            o=text(mark,c,x,y,2*h+.064,2.10,yaw=.22)
            o.data.font=hangul
            o.data.extrude=.017
    elif g == "gonu":
        box("a1825b",0,0,.1,2.42,2.42,.21,.09)
        box("dbbc87",0,0,.205,2.4,2.4,.096,.045)
        for a,b in [((-1,1), (1,1)),((-1,-1),(1,-1)),((-1,-1),(-1,1)),((-1,-1),(1,1)),((-1,1),(1,-1))]:
            stick("392820",(a[0]*.8,a[1]*.8,.252),(b[0]*.8,b[1]*.8,.252),.034)
        for k in [-1,1]:
            for j in [-1,1]:
                ball(white if j==1 else ink,k*.8,j*.8,.402,.327,.308,.196)
        ring(walnut,.81,0,.255,.227,.031)
        disc(walnut,0,0,.256,.074,.024)
    elif g == "twist-five":
        box("44201a",0,0,.087,2.68,2.68,.185,.08)
        dark={(0,1),(1,4),(2,3),(4,1),(3,2),(4,4)}
        pale={(2,1),(0,4),(3,3),(5,2),(3,0),(1,2)}
        for i in range(4):
            x,y=(i%2-.5)*1.32,(i//2-.5)*1.32
            z=.23 if i!=3 else .395
            a=.24 if i==3 else 0
            box("ad4421" if i!=3 else "dc6430",x,y,z,1.254,1.254,.205,.084,a)
            for k in range(9):
                dx,dy=(k%3-1)*.39,(k//3-1)*.39
                px,py=x+dx*cos(a)-dy*sin(a),y+dy*cos(a)+dx*sin(a)
                key=(3*(i%2)+k%3,3*(i//2)+k//3)
                disc("6f2015",px,py,z+.103,.155,.013,.002,24)
                if key in dark or key in pale:
                    ball(ink if key in dark else white,px,py,z+.186,.166)
    elif g == "go":
        board("ebb060",8)
        for s in [-1,1]:
            for x,y in [(1,1),(2,1),(3,1),(1,2),(1,3),(0,3),(3,0),(1,4),(4,1),(4,2)]:
                ball(ink if s==1 else white,s*(x-3.5)*1.72/7,s*(y-3.5)*1.72/7,.363,.118,rz=.075)
    elif g=="game-of-the-amazons":
        pawn("412779",-.5,.14,1.13,True)
        # Gold recurve bow, bracer and nocked arrow on a crowned queen.
        grip=(.72,-.21,1.05)
        segment(gold,[(.25,-.2,.16),(.52,-.2,.28),(.78,-.2,.67),grip,(.78,-.2,1.43),(.52,-.2,1.82),(.25,-.2,1.96)],.072)
        segment("e18e26",[(.25,-.2,.16),(-.31,-.23,1.05),(.25,-.2,1.96)],.023)
        stick("412779",(-.5,.14,1.01),grip,.1)
        ball("ffca68",*grip,.148)
        stick(red,(-.34,-.34,1.08),(1.26,-.34,1.08),.046)
        bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.176,radius2=0,depth=.4,location=(1.32,-.34,1.08),rotation=(0,pi/2,0))
        paint(red,.016)
    elif g in ("alkkagi","carrom"):
        collision(g=="carrom")
    elif g=="chinese-checkers":
        # Triangular lattice with six coloured home triangles.
        disc("582618",0,0,.114,1.695,.24,.077)
        disc("6b3722",0,0,.239,1.62,.079)
        star = [((1.68 if i%2 else 1)*cos(i*pi/6),(1.68 if i%2 else 1)*sin(i*pi/6)) for i in range(12)]
        polygon("ffd386",star,.063,.278,.014)
        for u in range(-4,5):
            for v in range(-4,5):
                coord=(u,v,-u-v)
                if sorted(abs(x) for x in coord)[1]>2: continue
                x,y=(u+.5*v)*.35,v*.303
                if max(abs(x) for x in coord)<=2:
                    disc("633624",x,y,.342,.101,.012,.002,24)
                else:
                    k=round(math.atan2(y,x)*3/pi-.5)%6
                    ball([green,purple,amber,red,teal,blue][k],x,y,.414,.168)
    elif g=="hnefatafl":
        tiles(5,["bd763c","eebc76"],side=2.4)
        for x,y in [(1,0),(0,1),(-1,0),(0,-1),(2,0),(-2,0),(0,2),(0,-2),(2,1),(-2,-1)]:
            c=white if abs(x)+abs(y)==1 else ink
            disc(c,x*.48,y*.48,.426,.193,.198,.047)
            ball(c,x*.48,y*.48,.514,.161,rz=.103)
        disc(walnut,0,0,.483,.219,.35)
        disc(gold,0,0,.756,.272,.264)
        for i in range(6):
            a=i*pi/3
            ball(gold,.21*cos(a),.21*sin(a),.923,.083,rz=.148)
        for k in [-1,1]:
            for j in [-1,1]:
                for a in [-1,1]: box(white,.96*k,.96*j,.327,.4,.059,.032,.012,a*pi/4)
    elif g=="nim":
        box(wood,0,0,.119,3,.96,.237,.079)
        for s in (-1,1):
            box(maple,1.39*s,0,.53,.208,.861,1.04,.083)
        stick("a84b21",(-1.46,0,.673),(1.46,0,.673),.071)
        for i in range(9):
            x=1.157-i*.197 if i<7 else -1.174+(i-7)*.194
            ring(white if (i//3)%2==0 else "502313",x,0,.673,.289,.096,pi/2).rotation_euler.z=pi/2
        ring(white,-.37,-.931,.093,.31,.102)
        ring("562a19",.301,-.834,.093,.31,.102)
    elif g=="laser-chess":
        tiles(4,["1a2439","324158"],side=2.35,base=ink)
        for i,(x,y,c,t) in enumerate([(-.88,.88,gold,-1),(.31,.88,blue,1),(.31,-.3,silver,-1)]):
            box(c,x,y,.448,.53,.53,.293)
            box("cfedf8",x,y,.71,.627,.117,.42,.036,t*pi/4)
        box(white,-.88,-.88,.494,.47,.47,.345)
        disc(ink,-.88,-.88,.671,.16,.118)
        for c,r in [("ed0019",.065),("ffcab6",.023)]:
            segment(c,[(-.88,-.88,.721+r*.01),(-.88,.83,.721),(.31,.83,.721),(.31,-.3,.721),(1.27,-.3,.721)],r)
        ball(red,1.27,-.3,.721,.125)
    else:
        return False
    return True


def model(g):
    if designs(g):
        return True
    if g == "gomoku":
        board()
        for xi, yi, t in [(-2,-1,0),(-1,-1,0),(0,-1,0),(1,-1,0),(-1,0,1),(0,1,1),(0,0,1),(1,0,1),(-2,1,0),(1,2,0)]:
            ball(white if t else ink,xi*.43,yi*.43,.377,.196,rz=.105)
    elif g == "reversi":
        tiles(4,[teal],base=ink)
        for i in [1,4,5,6,7,8,9,10,14]:
            x=(i%4-1.5)*.462
            y=(i//4-1.5)*.462
            disc(ink if i in (5,7,10,14) else white, x,y,.405,.197,.101)
    elif g in ("chess","queens-on-the-board","ludo","wall-race"):
        if g in ("ludo","wall-race"):
            pawn(blue,-.54,.28,.9)
            pawn(red,.37,.3,1.06)
            pawn(amber,.02,-.52,.7)
            if g == "wall-race":
                box(wood,.2,-.1,.43,1.75,.1,.82)
            elif g == "ludo":
                dice(.75,-.62,.27,white,.54)
        else:
            pawn(ink if g=="chess" else purple,-.43,.1,1.24,True)
            pawn(white,.53,-.16,.87,g != "chess")
    elif g == "four-in-a-row":
        box(blue, 0, 0, .9, 2.49, .28, 1.78, .09)
        for x in (-1.12, 1.12):
            box(ink, x, 0, .083, .24, 1.12, .16)
        for i, row in enumerate(["RRRRB", "BBRBB", ".RBR.", "..B.."]):
            for j, color in enumerate(row):
                c = {"R": red, "B": amber, ".": ink}[color]
                stick(c, ((j-2)*.464, -.137, .29+i*.41), ((j-2)*.464, -.184, .29+i*.41), .177)
    elif g == "nine-men's-morris":
        box(teal, 0, 0, .108, 2.28, 2.28, .226, .093)
        for r in (.948, .622, .298):
            for t in (-r, r):
                box(walnut, 0, t, .232, 2*r, .031, .023)
                box(walnut, t, 0, .232, .031, 2*r, .023)
        for k in (-1, 1):
            for j in (0, 1):
                box(walnut, 0 if j else k*.609, k*.609 if j else 0, .232,
                    .031 if j else .66, .66 if j else .031, .022)
        for i,(x,y) in enumerate([(-3,-3),(3,0),(0,-2),(-2,2),(1,1),(3,3),(-2,0)]):
            disc(ink if i%2 == 0 else white, x*.31, y*.31, .303, .169, .129)
    elif g == "checkers":
        for i,(x,y,h) in enumerate([(-.53,.32,3),(.5,.4,2),(.16,-.54,1)]):
            for k in range(h):
                disc(blue if not i else red,x,y,.127+k*.249,.489,.235,.04)
            ring(gold if i==0 else walnut,x,y,h*.249,.35,.019)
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
    elif g=="battleship":
        ball(blue,0,0,0,1.52,.78,.14)
        for i,c in enumerate([ink,grey,silver]):
            box(c,0,0,.2+i*.12,2+i*.22,.77+i*.08,.2,.09)
        for i in range(3):
            box([grey,ice,ink][i],-.17,0,.58+i*.2,.85-i*.17,.58-i*.09,.21)
        for d in (-1,1):
            disc(grey,.83*d,0,.59,.2,.23)
            stick(ink,(.83*d,0,.67),(1.38*d,0,.92),.066)
        stick(wood,(-.45,0,.5),(-.45,0,1.73),.035)
        box(red,-.17,0,1.55,.56,.05,.33)
    elif g in ("trap-the-cat","frog-hop"):
        c=ink if g=="trap-the-cat" else green
        ball(c,0,0,.79,.91,.8,.84)
        for i in (-1,1):
            if g=="trap-the-cat":
                bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.48,radius2=.04,depth=.81,location=(i*.56,0,1.52))
                paint(c,.04)
            h=1.4 if g=="frog-hop" else 1.05
            ball(white,i*.38,-.6,h,.245)
            ball(ink,i*.38,-.781,h,.137)
            ball(white,i*.38+.049,-.88,h+.067,.041)
            ball(white if g!="frog-hop" else amber,i*.21,-.729,.72,.32,.17,.23)
            ball(c,i*.76,-.48,.4,.242,.31,.23)
        ball(pink if c==wood else ink,0,-.9,.79,.13,.1,.101)
    elif g in ("pocket-ball","carom-billiards"):
        colors=[red,amber,ink] if g=="pocket-ball" else [red,white,amber]
        for i,(x,y) in enumerate([(-.63,.2),(.51,.4),(.14,-.69)]):
            ball(colors[i],x,y,.57,.57)
            if g=="pocket-ball":
                disc(white,x,y,.57*1.948,.22,.044)
                text("138"[i],ink,x,y,1.14,.32)
    elif g in ("number-baseball","basketball","bowling"):
        c={"number-baseball":white,"basketball":orange,"bowling":purple}[g]
        ball(c,0,0,1,1)
        if g=="basketball":
            ring(ink,0,0,1,1,.027)
            ring(ink,0,0,1,1,.027,pi/2).rotation_euler.z=1.1
        if g in ("basketball","number-baseball"):
            for i in (-1,1):
                ring(ink if c==orange else red,i*.62,0,1,.781,.028,pi/2).rotation_euler.z=pi/2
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
    elif g in ("darts","archery","shooting"):
        colors={"darts":[ink,green,ink,white,red],"shooting":[grey,white,ink,white,red],"archery":[blue,white,blue,red,amber]}[g]
        for i,c in enumerate(colors):
            disc(c,0,-i*.057,1,1-i*.204,.112).rotation_euler.x=pi/2
        stick(wood,(0,-.26,1),(.72,-1.53,1.559),.044)
        for a in [0,1.57]:
            box(red if g!="darts" else blue,.72,-1.53,1.559,.11,.491,.25).rotation_euler=(.0,a,.5)
    elif g in ("mini-golf","peg-solitaire"):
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
                    if (i in (0,4) and j in (0,4) or i==j==2):
                        continue
                    ball(ice,(i-2)*.39,(j-2)*.39,.296,.161)
    elif g in ("parking-escape","slot-car","train-tracks"):
        c={"parking-escape":red,"slot-car":blue,"train-tracks":green}[g]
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
    elif g=="tower-of-hanoi":
        disc(wood,0,0,.14,1,.24)
        disc(maple,0,0,1,.103,2)
        for i in range(5):
            disc(team[4-i],0,0,.39+i*.295,.93-i*.15,.29,.102)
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
    elif g in ("telescope-push","pipes","laser-reflection"):
        c={"telescope-push":gold,"pipes":green,"laser-reflection":blue}[g]
        if g == "telescope-push":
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
    elif g=="meat-grill":
        disc(red,0,0,.28,1.05,.514)
        disc(ink,0,0,.565,1,.11)
        for j in range(-5,6):
            box(silver,0,j*.162,.655,1.98*math.sqrt(1-(j*.162)**2),.045,.055)
        for x,y in [(-.37,.157),(.29,-.18)]:
            box(pink,x,y,.755,.532,1.02,.142,.068,-.185)
            for j in range(3):
                box(white,x,y+(j-1)*.237,.832,.49,.064,.021,.01,-.198)
    elif g in ("balance-quiz","hashi"):
        if g=="balance-quiz":
            disc(wood,0,0,.121,.519,.223)
            stick(gold,(0,0,0),(0,0,1.644),.062)
            stick(wood,(-.83,0,1.46),(.83,0,1.46),.079)
        for i in (-1,1):
            h=0 if g!="balance-quiz" else .5
            disc(gold if g!="hashi" else blue,i*.73,0,h+.07,.5,.135)
            if g=="balance-quiz":
                for d in (-1,1):
                    stick(ink,(i*.73,0,1.46),(i*.73,d*.46,h+.074),.023)
            if g=="hashi":
                text(str(3+i),white,i*.73,0,.154,.643)
        if g=="hashi":
            for i in (-1,1):
                stick(wood,(-.25,.13*i,.074),(.25,.13*i,.074),.036)
    elif g in ("glide-cube","tents"):
        for i in range(3):
            if g=="tents":
                bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.597,radius2=.03,depth=.98,location=((i-1)*.772,.39 if i==1 else -.21,.5))
                paint(team[(len(g)+i)%7],.035)
            else:
                for j in range([2,3,1][i]):
                    box(team[(len(g)+i+j)%7],(i-1)*.599,0,.336+j*.595,.586,.588,.586,.065)
    elif g in ("sliding-puzzle","tic-tac-toe","star-battle"):
        colors,marks={
            "sliding-puzzle":([blue,teal,blue,teal,blue,teal,blue,teal,"-"],"12345678 "),
            "tic-tac-toe":([red,teal,red,teal,red,teal,white,teal,red],"XOXOXO OX"),
            "star-battle":([ink,blue,blue,purple],"★  ★"),
        }[g]
        tiles(int(math.sqrt(len(marks))),colors,marks)

    else:
        return False
    return True


def render(g):
    for obj in parts:
        bpy.data.objects.remove(obj,do_unlink=True)
    parts.clear()
    bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
    angle = {"janggi": 1.05, "chinese-checkers":1.13, "twist-five":.76, "go":.85,
             "hare-and-hounds":.32, "fox-and-geese":.33, "laser-chess":.81, "gonu":.81,
             "alkkagi":.41, "carrom":.44, "nim":.37, "game-of-the-amazons":.36}.get(g)
    axis = Vector((3,-8.5,5.6)) if angle is None else Vector((.24,-1,math.tan(angle)))
    if g in SCENES:
        tilt, yaw = SCENES[g][0]
        axis = Vector((sin(yaw), -cos(yaw), math.tan(tilt)))
    cam.rotation_euler = (-axis).to_track_quat("-Z", "Y").to_euler()
    if g in SCENES:
        SCENES[g][1]()
    elif not model(g):
        raise ValueError(f"Missing miniature for {g}")
    bpy.context.view_layer.update()
    rotation = cam.rotation_euler.to_matrix()
    bounds = [rotation.transposed() @ (o.matrix_world @ Vector(p)) for o in parts for p in o.bound_box]
    lo, hi = (Vector([fn(v[i] for v in bounds) for i in range(3)]) for fn in [min,max])
    cam.location = rotation @ ((hi+lo)*.5 + Vector((0,0,10)))
    cam.data.ortho_scale = max(hi.x-lo.x,hi.y-lo.y)*1.07
    scene.render.filepath = str(out/(g+".webp"))
    bpy.ops.render.render(write_still=True)


for name in (sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else games):
    render(name)
