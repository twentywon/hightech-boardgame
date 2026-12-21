"""Small tabletop scenes for the game selector."""
import bpy
from miniature_kit import (
    amber, ball, box, cos, disc, gold, ink, maple, paint, pi, polygon,
    pose, ring, silver, sin, walnut, white,
)


def king():
    # Spaced, splayed points leave the centre of the crown open.
    ring(gold, 0, 0, .035, .236, .049)
    ring(amber, 0, 0, .112, .24, .042)
    ball("c30727", .064, -.265, .092, .057)
    for i in range(5):
        with pose(yaw=2*pi*i/5+.21):
            with pose(0, -.219, .092, pitch=1.92):
                polygon(gold, [(-.149, 0), (.149, 0), (.03, .287), (-.03, .287)], .059, 0, .019)
            ball("ffce3e", 0, -.349, .349, .058)


def pencil():
    # Tip, exposed wood, hexagonal barrel, ferrule and eraser.
    for r1, r2, z, length, colour in [(0, .046, .063, .126, ink), (.046, .153, .269, .286, "ffe2a6")]:
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r1, radius2=r2, depth=length, location=(0, 0, z))
        paint(colour)
    disc("ffa30c", 0, 0, 1.34, .173, 1.877, .013, 6)
    disc(silver, 0, 0, 2.348, .175, .184, .019)
    for z in (2.277, 2.405):
        ring(ink, 0, 0, z, .17, .016)
    disc("ff5678", 0, 0, 2.515, .166, .195, .049)


def register(scene):
    @scene("checkers", .81, .209)
    def checkers():
        box(walnut, 0, 0, -.17, 3.26, 3.26, .32, .129)
        box(gold, 0, 0, -.029, 3.098, 3.098, .058)
        for x in range(-1, 2):
            for y in range(-1, 2):
                box("10644d" if (x+y)%2 == 0 else "fdd796", x, y, .027, 1, 1, .057, .008)
        for x, y, colour in [(-1, 1, white), (1, 1, white), (-1, -1, "d41a23"), (0, 0, "d41a23")]:
            height = 2 if not x else 1
            for k in range(height):
                with pose(x, y, .057+k*.245):
                    disc(colour, 0, 0, .124, .457, .248, .064)
                    ring(colour, 0, 0, .235, .396, .029)
                    ring(maple if colour == white else "8b0918", 0, 0, .248, .328, .012)
        with pose(0, 0, .548, scale=1.17):
            king()

    @scene("dots-and-boxes", 1.085, .157)
    def dots():
        box("115183", 0, 0, .033, 2.69, 2.781, .223, .107)
        box(white, 0, 0, .156, 2.55, 2.639, .132, .053)
        for i in range(-2, 3):
            ring(ink, i*.465, 1.257, .206, .152, .037, pi/2).rotation_euler.z = pi/2
        with pose(y=-.095, z=.228):
            for x, y, colour, fill in [(-.5, .5, "e92c27", "ff9893"), (-.5, -.5, "126bdd", "89d8ff")]:
                box(fill, x, y, 0, 1, 1, .014)
                for k in (-.5, .5):
                    box(colour, x+k, y, .014, .099, 1, .033)
                    if y+k != 0 or y < 0:  # Draw the shared edge once.
                        box(colour, x, y+k, .014, 1, .099, .033)
            box("e92c27", .5, 1, .014, 1, .099, .033)
            box("126bdd", .189, -1, .014, .379, .099, .033)
            for x in range(-1, 2):
                for y in range(-1, 2):
                    ball(ink, x, y, .047, .111, rz=.058)
            with pose(.379, -1, .037, pitch=-.57, roll=.58, yaw=-.1):
                pencil()

    @scene("hex", .794, .874)
    def hex_board():
        # Two pairs of matching rails. Blue has just joined its two edges.
        line = {(-2, 0), (-1, 0), (0, 1), (1, 1), (2, 1)}
        reds = {(0, -2), (0, -1), (1, 0), (-1, 1), (-1, 2)}
        for i in range(-2, 3):
            for j in range(-2, 3):
                with pose(i-j*.5, j*.866):
                    edge = "155dec" if abs(i)==2 else "cf1521" if abs(j)==2 else ink
                    disc(edge, 0, 0, .147, .583, .302, .028, 6)
                    c = "1261d5" if (i, j) in line else "ef292c" if (i, j) in reds else "dbe3ec"
                    height = .133 if c == "dbe3ec" else .373
                    disc(c, 0, 0, .35, .519, height, .043, 6)

    @scene("mancala", .838, .752)
    def mancala():
        box(walnut, 0, 0, -.344, 8.29, 2.971, .522, .233)
        box("b45d24", 0, 0, -.195, 8.398, 3.028, .483, .221)
        stones = ["098c9e", "ffb917", "e62f18", "6ec943", "266ccd", "fff5d9"]
        for side in (-1, 1):
            for i, n in enumerate([3, 0, 2, 3, 1, 3]):
                with pose((i-2.5)*side, .625*side, .052):
                    disc("5c2511", 0, 0, 0, .481, .021)
                    ring("d68739", 0, 0, .003, .481, .023)
                    for k in range(n):
                        a = 2*pi*k/n + i*1.95
                        r = .221 if n > 1 else 0
                        ball(stones[(i+k+side)%len(stones)], r*cos(a), r*sin(a), .164, .214, rz=.196)
            with pose(side*3.481, 0, .052):
                disc("532114", 0, 0, 0, .448, .021).scale.y = 2.627
                ring("d68739", 0, 0, .003, .454, .028).scale.y = 2.627
                for k in range(5):
                    ball(stones[(k+side)%len(stones)], (-1)**k*.154, (k-2)*.339, .139, .21, rz=.176)
            for x in range(-2, 3):
                box("ffcf65", x, side*1.279, .042, .17, .17, .029, .011, pi/4)
