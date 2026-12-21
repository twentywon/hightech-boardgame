"""The cutaway boards, domino tiles and badminton gear in the collection."""
from math import sqrt
from miniature_kit import (
    amber, ball, box, cord, cos, dice, disc, gold, ink, maple, pi, polygon, pose,
    ring, sin, stick, walnut, white,
)


def counter(c, x, y, z, scale=1):
    """A turned playing piece with a rounded foot and a narrow neck."""
    with pose(x, y, z, scale):
        disc(c, 0, 0, .064, .288, .128, .042)
        cord(c, [(0, 0, h) for h in (.10, .18, .36, .51, .63)], .263,
             [1, .89, .57, .43, .48])
        ring(c, 0, 0, .528, .134, .034)
        ball(c, 0, 0, .735, .231, .231, .241)


def domino(top, bottom, dark=False):
    """A two-layer tile. Its low-profile pips sit on either side of a brass pivot."""
    face, pips = (ink, white) if dark else (white, "171923")
    box(walnut, 0, .104, 0, .886, .148, 1.758, .052)
    box(face, 0, -.078, 0, .886, .244, 1.758, .078)
    box(pips, 0, -.198, 0, .734, .014, .022)
    ball(gold, 0, -.205, 0, .064, .035, .064)
    patterns = {1: [4], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]}
    for center, n in ((.433, top), (-.433, bottom)):
        for i in patterns[n]:
            x, z = (i % 3 - 1) * .21, center + (i // 3 - 1) * .21
            ball(pips, x, -.199, z, .088, .017, .088)


def racket():
    # The shaft runs directly to the oval frame, with no tennis-style fork.
    stick(ink, (0, 0, -1.86), (0, 0, .028), .045)
    disc("eb2432", 0, 0, -.144, .048, .234)
    disc("f3c640", 0, 0, -.276, .05, .041)
    with pose(z=-.28):
        disc(ink, 0, 0, -1.218, .106, .737)
        for i in range(8):
            ring("314862", 0, 0, -.92 - i*.084, .101, .012).rotation_euler.y = .19
        disc("ed2331", 0, 0, -1.57, .127, .087)
        disc("ed2331", 0, 0, -.867, .115, .078)
        disc(white, 0, 0, -.794, .064, .075)
    w, h = .589, .736
    ring("e61b29", 0, 0, h, w, .054, pi/2).scale.y = h/w
    for a in (0, pi):
        for start, end, c in ((-.518, .518, ink), (-.615, -.518, amber), (.518, .615, amber)):
            angles = [a + start + (end-start)*i/8 for i in range(9)]
            cord(c, [(w*cos(t), 0, h+h*sin(t)) for t in angles], .058)
    for i in range(-4, 5):
        s = i/5
        reach = sqrt(1-s*s)
        stick("30415f", (s*w, 0, h-h*reach), (s*w, 0, h+h*reach), .012)
        stick("30415f", (-w*reach, 0, h+s*h), (w*reach, 0, h+s*h), .012)


def shuttle():
    ball(white, 0, 0, 0, .229)
    disc("136155", 0, 0, .08, .237, .157, .023)
    disc("ffcc50", 0, 0, .157, .238, .03)
    # Individual overlapping vanes flare out from the bare shafts above the cork.
    for i in range(16):
        with pose(yaw=i*pi/8):
            with pose(0, -.163, .119, pitch=.339):
                stick("c1cace", (0, 0, 0), (0, 0, .946), .019)
                ball("d5e2f0", 0, 0, .726, .114, .039, .312).rotation_euler.z = .22
                stick("f3f7ff", (0, -.032, .423), (0, -.032, .934), .012)
    for z in (.315, .496):
        ring("9eb2c1", 0, 0, z, .163+(z-.119)*.353, .024)


def register(scene):
    @scene("wall-race", .615, .297)
    def wall_race():
        box("482420", 0, 0, .099, 2.595, 2.595, .215, .081)
        for x in (-.96, -.32, .32, .96):
            for y in (-.96, -.32, .32, .96):
                box("a0512c", x, y, .23, .541, .541, .173, .031)
        for x, y, a in ((0, 0, 0), (-.64, -.64, pi/2), (.64, .64, pi/2)):
            with pose(x, y, yaw=a):
                box("ffe5aa", 0, 0, .526, 1.216, .103, .648, .031)
                box(maple, 0, 0, .768, 1.217, .11, .033)
        counter("104bc5", -.32, .32, .317, 1.036)
        counter("d81326", .32, -.32, .317, 1.036)

    @scene("dominoes", .409, .275)
    def dominoes():
        with pose(-.502, .237, .879, yaw=-.102):
            domino(5, 1, dark=True)
        with pose(.517, .245, .879, yaw=.337):
            domino(6, 1)
        with pose(.072, -.654, .179, pitch=-pi/2, yaw=1.501):
            domino(3, 4)

    @scene("ludo", .873, .171)
    def ludo():
        # Each quarter repeats around the central four-color finishing square.
        box("1d3255", 0, 0, .08, 2.73, 2.73, .185, .066)
        for i, c in enumerate(("f63728", "206de2", "009951", "ffbf0f")):
            with pose(yaw=i*pi/2):
                box(c, -.84, -.84, .186, .95, .95, .063)
                disc(white, -.84, -.84, .215, .387, .029)
                polygon(c, [(-.36, -.36), (.36, -.36), (0, 0)], .05, .16)
                for row in range(4):
                    for col in (-1, 0, 1):
                        box(c if col == 0 and row < 3 else white,
                            .24*col, -.48-.24*row, .186, .233, .233, .051)
                counter(c, -.84, -.84, .23, .981)
        with pose(.004, -.045, .681, yaw=.196):
            dice(0, 0, 0, white, .92, 5, 3, 1)

    @scene("badminton", .231, .055)
    def badminton():
        with pose(x=-.012, pitch=-.19, roll=.673, yaw=.11):
            racket()
        with pose(-.592, -.207, .413, scale=1.203, pitch=-.554, roll=-.605):
            shuttle()
