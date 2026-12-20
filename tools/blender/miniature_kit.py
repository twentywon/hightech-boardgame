"""Blender studio, materials and reusable components for the collection."""
import bpy
import math
from pathlib import Path
from contextlib import contextmanager
from mathutils import Euler, Vector

pi = math.pi
cos, sin = math.cos, math.sin
root = Path(__file__).resolve().parents[2]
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


def dice(x, y, z, c, size=1, number=5, fronts=3, right=2):
    box(c, x, y, z, size, size, size, .14*size)
    pip = ink if c == white else white
    for face, count in enumerate([number, fronts, right]):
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


def board(c=maple, count=5):
    box(wood, 0, 0, .12, 2.1, 2.1, .26, .105)
    box(c, 0, 0, .24, 2.03, 2.03, .11, .047)
    for i in range(count):
        u = (i/(count-1)-.5)*1.72
        box(walnut, u, 0, .298, .015, 1.74, .009, 0)
        box(walnut, 0, u, .298, 1.74, .015, .009, 0)


def segment(c, pts, radius):
    for a, b in zip(pts, pts[1:]):
        stick(c, a, b, radius)
    for point in pts[1:-1]:
        ball(c, *point, radius)

def soccer_ball(x, y, z, r):
    ball("fffdf2", x, y, z, r)
    for i in range(10):
        axis = Vector((cos(i*pi/5), sin(i*pi/5), (-1)**i*.57)).normalized()
        o = disc(ink, *(axis*r*.94 + Vector((x,y,z))), .33*r,.16*r,.022,5)
        o.rotation_euler = axis.to_track_quat("Z","Y").to_euler()
    disc(ink,x,y,z+.94*r,.34*r,.165*r,.025,5)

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

hangul = bpy.data.fonts.load("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc")
for f in [font,hangul]:
    f.use_fake_user = True

@contextmanager
def pose(x=0, y=0, z=0, scale=1, pitch=0, roll=0, yaw=0):
    """Place a local group, preserving the rotations of the individual pieces."""
    start = len(parts)
    rotation = Euler((pitch, roll, yaw)).to_matrix()
    for_origin = Vector((x, y, z))
    yield
    for obj in parts[start:]:
        obj.location = rotation @ (obj.location * scale) + for_origin
        obj.rotation_euler = (rotation @ obj.rotation_euler.to_matrix()).to_euler()
        obj.scale *= scale


def cord(c, points, radius, taper=None):
    """A continuous rounded path, optionally tapering from point to point."""
    path = bpy.data.curves.new("Cord", "CURVE")
    path.dimensions = "3D"
    path.resolution_u = 12
    path.bevel_depth = radius
    path.bevel_resolution = 4
    path.use_fill_caps = True
    spline = path.splines.new("BEZIER")
    spline.bezier_points.add(len(points)-1)
    for i, (node, point) in enumerate(zip(spline.bezier_points, points)):
        node.co = point
        node.handle_left_type = node.handle_right_type = "AUTO"
        if taper:
            node.radius = taper[i]
    obj = bpy.data.objects.new("Cord", path)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return paint(c)
