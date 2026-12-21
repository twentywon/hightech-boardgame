
"""Small, individually staged scenes for the collection. Each view uses the same studio."""
import board_scenes
import piece_scenes
from miniature_kit import (
    amber, ball, blue, box, cord, cos, dice, disc, gold, green, grey, ice, ink, maple,
    orange, pi, pink, polygon, pose, purple, red, ring, segment, silver, sin, soccer_ball,
    stick, teal, text, walnut, white, wood,
)

SCENES = {}


def scene(name, elevation, azimuth=.19):
    def register(draw):
        SCENES[name] = ((elevation, azimuth), draw)
        return draw
    return register


board_scenes.register(scene)
piece_scenes.register(scene)


def eyes(dx, y, z, r, x=0):
    for s in (-1, 1):
        ball(ink, x+s*dx, y, z, r, r*.72, r*1.14)
        ball("ffffff", x+s*dx+r*.19, y-r*.69, z+r*.4, r*.29)


def serpent(c, tail, x, y, z):
    cord(c, tail + [(x, y, z)], .181, [.18, .59]+[1]*(len(tail)-1))
    with pose(x, y, z, yaw=.6):
        ball(c, 0, 0, 0, .397, .414, .321)
        ball("e0ed86", 0, -.182, -.105, .35, .312, .182)
        for s in (-1, 1):
            ball(white, s*.191, -.23, .16, .147)
            ball(ink, s*.091, -.483, -.054, .026)
            stick("d31541", (0,-.602,-.15), (s*.08,-.724,-.131), .024)
        eyes(.18, -.357, .168, .083)
        stick("d31541", (0,-.408,-.142), (0,-.617,-.15), .029)


@scene("snakes-and-ladders", .32, .09)
def snakes():
    with pose(0, .29, 1.18, roll=.39):
        for s in (-1,1):
            stick("a44917", (.39*s,0,-1.23), (.39*s,0,1.23), .095)
        for i in range(-2, 3):
            stick(maple, (-.39,0,i*.445), (.39,0,i*.445), .067)
    serpent("32ac49", [(-1.18,.18,.13),(-.51,.44,.49),(-.98,-.19,.88),(-.69,-.35,1.39),
                        (-.08,.65,1.69),(-.78,.37,1.96)], -.83,-.24,2.04)
    with pose(.575, -.32, .503, yaw=.16):
        dice(0,0,0,"d9242a",1.09,5,right=1)


@scene("snake", .36, .06)
def snake():
    serpent("11ae68", [(-1.28,.28,.35),(-.86,-.46,.21),(.03,-.44,.18),(.3,.28,.23),
                        (-.72,.39,.61),(-.76,.19,1.17)], -.41,-.24,1.46)
    for x,y in [(-.24,-.514),(-.56,-.542),(-.86,-.486)]:
        ball("afe445",x,y,.318,.063,.079,.05)
    with pose(1.025,-.18,.482,roll=.12):
        for s in (-1,1):
            ball("e61729", s*.139,0,0,.385,.46,.467)
        stick(walnut,(0,0,.337),(.035,0,.714),.047)
        ball("6cb420",.193,0,.59,.231,.107,.095).rotation_euler.y=-.43


@scene("yacht-dice", .668, -.035)
def yacht():
    # A turned leather cup with a rolled rim and a recessed, dark lining.
    with pose(.984, .39):
        disc("83432a",0,0,.71,.642,1.408,.081)
        disc("281619",0,0,1.42,.569,.028)
        ring("ac6030",0,0,1.44,.613,.077)
        for z in (.151,1.279):
            ring("f3b245",0,0,z,.633,.028)
        for i in range(3):
            text("★","ffe2a5",(i-1)*.247,-.645+.042*abs(i-1),.743,.21 if i!=1 else .36,True)
    for i,(x,y,a) in enumerate([(-1.19,.443,.16),(-.35,.43,-.11),(-1.381,-.52,-.14),(-.476,-.614,.121),(.403,-.697,-.161)]):
        with pose(x,y,.37,yaw=a):
            dice(0,0,0,white,.721,[5,3,1,4,6][i], fronts=[3,2,3,5,3][i], right=[1,6,2,1,5][i])


@scene("whack-a-mole", .285, .046)
def mole():
    with pose(-.358,0):
        disc("763518",0,0,.086,.874,.191)
        disc("291c2a",0,0,.2,.81,.13)
        ring("faa727",0,0,.219,.822,.082)
        ball("80412a",0,0,.593,.663,.555,.831)
        ball("f1b474",0,-.414,.737,.446,.234,.387)
        for s in (-1,1):
            ball("973e24",s*.485,0,1.117,.201)
            ball(pink,s*.485,-.134,1.122,.109)
            ball("b15b31",s*.523,-.445,.383,.194,.176,.186)
            box(white,s*.084,-.65,.61,.15,.091,.171,.029)
        eyes(.254,-.477,1.038,.081)
        ball("ea4873",0,-.626,.865,.226,.173,.138)
    with pose(.71,-.16,1.699,roll=-.56):
        stick(wood,(0,0,-1.594),(0,0,.117),.096)
        stick(ink,(0,0,-1.66),(0,0,-1.18),.142)
        stick("df202a",(-.494,0,0),(.494,0,0),.344)
        for s in (-1,1):
            stick("b91928",(s*.39,0,0),(s*.565,0,0),.42)
            stick(amber,(s*.21,0,0),(s*.273,0,0),.356)
    for i in range(3):
        a=1.5+i*.546
        stick(amber,(-.531+.214*cos(a),0,1.421+.214*sin(a)),(-.531+.47*cos(a),0,1.421+.47*sin(a)),.047)

@scene("claw-machine", .174, .263)
def claw():
    casing = "5638a5"
    box(casing,0,0,.346,2,1.39,.712,.137)
    box("281d51",0,.627,1.523,1.94,.139,1.77)
    for i in (-1,1):
        box("5263ae",.917*i,0,1.519,.111,1.23,1.73)
        box("f074b8",.903*i,-.59,1.42,.127,.121,1.78)
        box("9beaf7",.91*i,-.661,1.51,.07,.037,1.52)
    box(casing,0,0,2.467,2.113,1.516,.448,.131)
    box("ea4f91",0,-.734,2.466,1.932,.108,.348,.052)
    for i in range(-2,3):
        text("★","ffea6c" if i%2==0 else "fffce0",i*.347,-.795,2.477,.319 if i else .468,True)
    box("ea4f91",0,-.23,.68,2.101,1.439,.24,.065)
    box("291e4e",-.241,-.693,.289,.957,.121,.373,.06)
    box("fdce49",.583,-.701,.304,.284,.088,.285)
    box(ink,.583,-.751,.304,.144,.02,.064)
    stick(silver,(-.56,-.787,.769),(-.56,-.787,1),.052)
    ball(red,-.56,-.787,1.04,.113)
    disc(amber,.541,-.78,.825,.141,.107)
    for i,c in enumerate([pink,"f4ad54",teal]):
        with pose((i-1)*.537, -.081 if i==1 else .037, 1.19 if i==1 else .928):
            ball(c,0,0,0,.325,.242,.317)
            for s in (-1,1):
                ball(c,s*.226,0,.214,.139)
            ball(white,0,-.228,-.073,.147,.061,.094)
            eyes(.13,-.213,.038,.043)
            ball(ink,0,-.287,-.04,.043)
    disc(silver,0,0,2.121,.05,.331)
    for s in (-1,1):
        segment("cee7f8",[(0,-.06,1.929),(.424*s,-.122,1.711),(.314*s,-.177,1.426)],.065)
    disc(amber,0,0,1.961,.18,.192)


@scene("fishing", .196, .1)
def fishing():
    ball(orange,-.187,-.13,.657,.853,.417,.531)
    for s in (-1,1):
        ball("d74222",-1.045,-.022,.675+.213*s,.218,.119,.36).rotation_euler.y=-s*.411
        ball(white,-.316+s*.234,-.132,.657,.101,.432,.529)
    ball("db3b1e",-.257,.033,1.091,.335,.09,.215).rotation_euler.y=-.44
    ball(ink,.31,-.461,.784,.095)
    ball(white,.337,-.534,.824,.026)
    ball("e55e2b",-.22,-.535,.492,.237,.084,.128).rotation_euler.y=-.33
    cord("194579",[(1.176,.19,.1),(.913,.218,1.071),(.566,.211,1.748),(-.053,.164,2.035),(-.79,.104,1.82)],.066,[1.25,1,.895,.78,.572])
    stick("ac5627",(1.18,.185,.054),(.971,.19,.842),.11)
    for end in [(.966,.19,.851),(.744,.204,1.478)]:
        ball(amber,*end,.106)
    stick(ink,(.863,-.048,.55),(.863,.236,.55),.224)
    stick(amber,(.863,-.073,.55),(.863,-.042,.55),.148)
    cord(grey,[(-.79,.104,1.82),(-.782,.021,1.399),(-.671,-.015,.936)],.016)
    ball(red,-.764,.05,1.413,.107,.106,.166)
    disc(white,-.764,.05,1.354,.114,.098)

def medallion(c, x, y, z, r, t):
    stick(c,(x,y-t/2,z),(x,y+t/2,z),r)


def flash(x,y,z,size):
    with pose(x,y,z,size, pitch=pi/2):
        for c,r,d in [(orange,1,0),("ffdd39",.73,.031),("fff8c5",.4,.062)]:
            points=[(r*cos(.15+i*pi/7)*(.49 if i%2 else 1),
                     r*sin(.15+i*pi/7)*(.49 if i%2 else 1)) for i in range(14)]
            polygon(c,points,.034,d)


def sword(sign, length=1):
    with pose(.44*sign,-.29,.624,scale=length,roll=.742*sign):
        stick("663321",(0,0,-.233),(0,0,.253),.071)
        stick(gold,(-.229,0,.122),(.229,0,.122),.061)
        with pose(pitch=pi/2):
            polygon("afc7d8",[(-.091,.169),(.091,.169),(.113,1.04),(0,1.309),(-.113,1.04)],.085,-.043)
            polygon("ecf7ff",[(0,.169),(.088,.169),(.11,1.028),(0,1.264)],.023,.043)
        ball(gold,0,0,-.231,.091)


@scene("tactical-battle", .408, .28)
def tactics():
    for i in (-1,0,1):
        for j in (-1,0,1):
            box("424156" if (i+j)%2 else "303141",i*.77,j*.77,.094,.76,.76,.184)
    for s in (-1,1):
        disc("322232",s*.859,.828,.43,.094,.559)
        disc(wood,s*.859,.828,.72,.174,.165)
        ball(orange,s*.859,.828,.986,.171,.168,.304)
        ball(amber,s*.859,.729,.948,.135,.126,.195)
    with pose(0,-.193,.198,1.173,yaw=-.28):
        disc("17254b",0,0,.087,.587,.164)
        ring("3873ff",0,0,.15,.549,.041)
        for s in (-1,1):
            box(grey,s*.195,0,.252,.26,.381,.273,.091)
            ball(blue,s*.313,0,.682,.243)
        disc(blue,0,0,.57,.367,.456,.092)
        disc(gold,0,0,.459,.378,.095)
        ball(silver,0,0,1.102,.426,.39,.44)
        box("1e273b",0,-.309,1.131,.747,.206,.244,.095)
        for s in (-1,1):
            box(ice,s*.172,-.413,1.133,.138,.024,.042,.017)
        box(silver,0,-.412,1.024,.107,.073,.394,.039)
        cord("1f5eca",[(0,.1,1.505),(0,.034,1.765),(-.179,.079,1.888),(-.481,.294,1.596)],.126,[.79,1,1.2,.34])
        sword(1,1.073)
        medallion(gold,-.34,-.442,.683,.389,.13)
        medallion("184cb8",-.34,-.516,.683,.328,.043)
        text("★",white,-.34,-.551,.683,.52,True)


@scene("hex-conquest", .556, .078)
def hex_battle():
    for i in range(7):
        x,y=(cos(i*pi/3),sin(i*pi/3)) if i else (0,0)
        c=[maple,"4180d5","3683bd","ac4524","cf5842","e58643","456cc8"][i]
        disc("633529",x,y,.092,.573,.192,.026,6)
        disc(c,x,y,.195,.556,.136,.034,6)
    for s,c in [(-1,"ca201d"),(1,"1459c6")]:
        with pose(.935*s,0,.274, yaw=-.204*s):
            box(ink,0,0,.172,1.04,.694,.344,.16)
            for j in (-1,0,1):
                medallion(grey,j*.292,-.348,.158,.113,.031)
            box(c,0,0,.377,1.046,.712,.247,.082)
            box(c,-.04*s,0,.634,.701,.561,.334,.128)
            disc(c,.117*s,0,.841,.158,.107)
            stick(ink,(0,0,.626),(-.711*s,0,.817),.073)
            stick(grey,(-.62*s,0,.796),(-.773*s,0,.841),.095)
    flash(0,-.097,1.247,.49)


@scene("continent-conquest", .542, .22)
def conquest():
    box("96572c",0,0,.085,3.16,2.092,.164,.098)
    box("61bedd",0,0,.173,3.084,2.003,.075)
    for c,coords in [
        ("70a852",[(-1.45,.63),(-1.15,.902),(-.65,.816),(-.54,.897),(-.33,.496),(-.892,.174),(-.646,-.176),(-1.046,.006)]),
        ("8dbc37",[(-.731,-.11),(-.343,-.13),(-.211,-.347),(-.65,-.95),(-.611,-.494),(-.84,-.32)]),
        ("f4c349",[(-.05,.377),(.076,.748),(.51,.799),(.571,.077),(.344,-.416),(.069,-.536),(-.241,-.026),(.132,.187)]),
        ("ee7652",[(.339,.911),(1.43,.724),(1.367,.511),(1.052,.439),(.901,-.074),(.724,.144),(.427,.064)])]:
        polygon(c,coords,.038,.216)
    with pose(-.618,.225,.251,1.12,yaw=.37):
        c = "c91d22"
        disc(c,0,0,.078,.463,.164)
        for s in (-1,1):
            stick(c,(s*.247,0,.163),(s*.076,0,.64),.113)
        box(c,0,0,.697,.459,.351,.581,.126)
        ball(c,0,0,1.191,.272,.247,.283)
        disc(c,0,0,1.37,.326,.192,.079)
        ball(c,0,0,1.439,.265,.27,.137)
        stick(c,(-.278,-.199,.589),(.689,-.198,1.562),.066)
        for s in (-1,1):
            stick(c,(s*.204,0,.874),(.149+s*.216,-.207,1.014+s*.215),.099)
    with pose(.832,-.388,.737,yaw=-.14):
        dice(0,0,0,white,.999,5,right=1)


@scene("marble-push", .86, .182)
def abalone():
    # A small cut of the stone playing surface. Three in a row push two towards the rim.
    for c, z, r, d in [("42322c", .128, 1.68, .247), (gold, .243, 1.666, .049),
                        ("b98a55", .304, 1.65, .104), ("e1c29c", .36, 1.56, .095)]:
        disc(c, 0, 0, z, r, d, .048, 6).rotation_euler.z = pi/6
    for j in range(-2, 3):
        for i in range(-2, 3):
            if abs(i + j) > 2:
                continue
            x, y = (i+j*.5)*.588, j*.509
            disc("95603a", x, y, .411, .24, .014, .006)
            disc("74472f", x, y, .419, .205, .009, .004)
            if j == 0 or (j, i) in [(-1, 0), (-1, -1), (-2, 1), (1, 0), (1, 1), (2, 0)]:
                black = j < 0 or (j == 0 and i <= 0)
                ball("101119" if black else "fffdfa", x, y, .608, .285)


def hero(c, face):
    skin = "ffc188"
    for s in (-1,1):
        stick("423349",(s*.254,0,.111),(s*.111,0,.471),.093)
        box("56372b",s*.241,-.034,.112,.24,.294,.189,.069)
        stick(c,(s*.194,0,.739),(s*.366,-.104,.607),.122)
        ball(skin,s*.402,-.146,.57,.111)
    box(c,0,0,.601,.467,.361,.55,.115)
    box(walnut,0,-.01,.452,.472,.364,.097)
    ball(ink,0,0,1.115,.387,.375,.374)
    ball(skin,.065*face,-.124,1.041,.351,.319,.308)
    eyes(.138,-.406,1.032,.053,x=.111*face)
    disc(c,0,0,1.274,.408,.143)
    for i in (-1,1):
        box(c,-face*.469,.116,1.226+.092*i,.446,.069,.118,.026).rotation_euler.y=face*i*.344


@scene("gold-raid", .166, .008)
def gold_raid():
    for s,c in [(-1,"df2224"),(1,"205ad0")]:
        with pose(.965*s,0,0,yaw=-.203*s):
            hero(c,-s)
            sword(-s,1.146)
    medallion("da7811",0,-.327,.484,.48,.189)
    medallion("ffb312",0,-.436,.484,.461,.062)
    ring("ffe466",0,-.467,.484,.381,.042,pi/2)
    text("★","fff292",0,-.497,.482,.613,True)
    flash(0,-.246,1.472,.23)


@scene("archer-duel", .177, .128)
def archer():
    with pose(-.383,.038,0,1.127,yaw=.469):
        hero("aa1d27",1)
        ball(ink,0,0,1.521,.177)
        stick(amber,(-.234,0,1.496),(.23,0,1.496),.036)
    stick(walnut,(-.823,-.482,.922),(-1.066,-.292,1.531),.113)
    for i in range(3):
        ball(red,-1.092+.089*i,-.315,1.55+i*.045,.051,.061,.138)
    # Recurved bow, nocked arrow and the gloved hand on the grip.
    cord("74391b",[(.546,-.417,.03),(.516,-.41,.238),(.777,-.41,.569),(.756,-.41,.966),
                   (.826,-.41,1.212),(.571,-.41,1.728),(.638,-.41,1.979)],.077)
    segment(grey,[(.546,-.417,.084),(-.615,-.537,.899),(.638,-.41,1.967)],.023)
    stick(wood,(-.766,-.553,.889),(1.333,-.553,1.051),.036)
    with pose(1.314,-.57,1.045,pitch=pi/2,roll=-.1):
        polygon(ink,[(-.147,-.144),(.214,0),(-.147,.144),(-.075,0)],.072,0)
    stick("ad202a",(-.147,-.316,.788),(.62,-.418,.806),.104)
    for x in (.718,-.456):
        ball("f7af6f",x,-.459,.865,.125)
    for k in range(2):
        box(red,-.753-.102*k,-.549,.886,.083,.089,.25).rotation_euler.y=-.41

def card(rank="", suit="", edge="cab997", back=None, large=False):
    """A rounded playing card centred on the xy plane, with printed indices."""
    box(edge,0,0,0,1.18,1.661,.094,.046)
    box("fffaf0",0,0,.042,1.13,1.607,.048,.024)
    if back:
        box(back,0,0,.074,1.005,1.49,.031)
        for i in (-1,0,1):
            for j in (-1,0,1):
                box("91cef4",.29*i,.423*j,.093,.148,.148,.012,.006,.785)
    elif rank:
        c = "cc1630" if suit in ("♥","♦") else "151d37"
        if large:
            text(rank,c,0,.266,.084,.996)
            text(suit,c,0,-.362,.084,.762)
        else:
            for a in (0,pi):
                with pose(yaw=a):
                    text(rank,c,-.34,.566,.082,.455)
            text(suit,c,0,.006,.089,1.123)


@scene("spider", .57, .093)
def spider():
    for k in range(2):
        with pose(-.389+k*.53, .06, .73+.02*k, 1.14, pitch=.761, roll=-.193+k*.32):
            card("A","♠")
    for s in (-1,1):
        for i in range(4):
            dx=.68+.22*sin(i*pi/3)
            a=.825-.212*i
            segment("272342",[(.193*s,-.622,.627),(s*dx,-.466-i*.16,a+.291),
                              (s*(dx+.198),-.689-i*.175,a-.211)],.061)
    ball("272342",0,-.413,.811,.473,.397,.495)
    ball("372446",0,-.921,.468,.382,.368,.347)
    ball("ac1038",0,-.68,1.138,.195,.137,.144)
    for i in (-1,1):
        ball(white,i*.138,-1.197,.575,.13)
    eyes(.138,-1.296,.61,.077)


@scene("indian-poker", .23, 0)
def poker():
    for s,c,rank,mark in [(-1,"cd1733","K","♥"),(1,"123d9f","A","♠")]:
        with pose(s*.782,0,1.02,1.085, pitch=.214,roll=s*.171,yaw=-s*.463):
            with pose(pitch=pi/2):
                box(c,0,0,-.055,1.282,1.749,.146,.068)
                card(rank,mark,c,large=True)
    medallion("22253b",0,-.557,1.04,.411,.1)
    ring(amber,0,-.618,1.04,.398,.043,pi/2)
    text("VS",white,0,-.633,1.03,.476,True)


@scene("one-card", .726, .283)
def onecard():
    for i in range(10):
        with pose(0,0,.092*i,yaw=(.033 if i%2 else -.022)):
            box("dad0b4",0,0,0,1.452,2.024,.091,.037)
            box(("21448a" if i%2 else "e03e2f"),0,0,.041,1.438,2.01,.034,.015)
    with pose(0,0,.94,1.24,yaw=-.33):
        card("2","♥")
    with pose(.386,-.263,1.129,1.24,yaw=.126):
        card("A","♠")


@scene("old-maid", .387, .108)
def joker():
    for s in (-1,1):
        with pose(.284*s,.114,.967,1.017,pitch=1.151,roll=s*.338):
            card(back="6732aa")
    with pose(0,-.186,1.014,1.23,pitch=1.146,roll=-.086):
        card(edge=gold)
        box("362052",0,0,.086,.924,1.457,.038)
        text("JOKER","ffcc42",0,-.563,.108,.317)
        for s in (-1,1):
            for t in (-1,1):
                text("♦",red if s*t<0 else purple,s*.511,t*.656,.074,.196)
            for j in range(2):
                text("★",amber,s*.342,-.281+j*.91,.131,.187)
            ball("ea2458" if s>0 else teal,s*.254,-.29,.175,.124,.149,.06)
        ball("fff6db",0,-.044,.202,.308,.334,.115)
        for s in (-1,1):
            ball("271333",s*.126,.012,.312,.041,.079,.023).rotation_euler.z=-.291*s
            ball("fa4f50",s*.205,-.111,.301,.043,.035,.024)
        cord("b00638",[(-.138,-.144,.318),(0,-.215,.326),(.138,-.144,.318)],.02)
        ball(red,0,-.081,.34,.065)
        for i,c in [(-1,"e01f4c"),(1,"258dd5"),(0,"8722ba")]:
            cord(c,[(i*.117,.166,.224),(i*.212,.379,.243),
                    (i*.354,.44 if i else .624,.266),(i*.409+.061,.269 if i else .641,.284)],
                 .162,[1,.88,.499,.173])
            ball(amber,i*.409+.061,.269 if i else .646,.289,.073)
        cord(amber,[(-.3,.121,.271),(0,.183,.329),(.297,.121,.267)],.05)


@scene("hula", .49, -.041)
def hula():
    for i in (-1,0,1):
        with pose(.956*i,-.131*i,.852-.104*abs(i),pitch=1.041,roll=i*.277):
            card(str(8+i),"♦",large=True)
    with pose(0,-.859,.274,pitch=1.033):
        box("08704e",0,0,0,2.693,.237,.123,.055)
        for i in (-1,0,1):
            disc(amber,i*.875,0,.084,.089,.045)


@scene("klondike", .862, .095)
def klondike():
    box("115a47",0,-.082,.091,2.501,3.181,.192,.09)
    for i in range(3):
        x=(i-1)*.78
        for k in range(i):
            with pose(x,.737-k*.399,.251+.089*k,.621):
                card(back="174da5")
        with pose(x,.737-i*.399,.262+.095*i,.62):
            card("5K4"[i],"♦♠♣"[i],large=True)
    for j in range(2):
        with pose(0,-.334-.61*j,.478+.12*j,.62):
            card("QJ"[j],"♥♣"[j],large=True)


@scene("freecell", .93, .043)
def freecell():
    box("165165",0,0,.082,3.31,2.432,.18,.087)
    for i in range(4):
        x=(i-1.5)*.791
        box("7cded0",x,.567,.19,.735,1.043,.049,.022)
        box("144051",x,.567,.222,.611,.913,.023)
        if i==1:
            with pose(x,.574,.29,.621):
                card("A","♥",large=True)
    for i in range(5):
        with pose((i-2)*.603,-.544,.282+.043*i,.59):
            card("49K8A"[i],"♦♠♥♣♠"[i],large=True)

@scene("2048", .551, .247)
def merge():
    for j,(x,y,z,c,n) in enumerate([(-.738,.503,.871,"2faba5",2),(.413,.39,.735,"e75c28",4),
                                    (.547,-.5,.555,"df3340",8),(-.422,-.522,.6,"efa418",2048)]):
        with pose(x,y,z,1.193 if j==3 else 1,pitch=.528):
            box(c,0,0,0,1.09,1.116,.603,.117)
            text(str(n),white,0,0,.319,.414 if j==3 else .953)


@scene("marble-shot", .824, .22)
def marbles():
    box("b96b37",0,0,.143,2.325,2.325,.291,.119)
    box("e7ae74",0,0,.283,2.198,2.198,.098)
    for i in range(-1,2):
        for j in range(-1,2):
            disc("965330",i*.687,j*.687,.336,.245,.024)
            disc("734023",i*.687,j*.687,.352,.19,.017)
    for i,j,c,b in [(-1,0,"288ce4",ice),(0,0,"e74260",pink),(1,1,"43b887","98f071"),(1,-1,"ff9634","ffee67"),(0,-1,"7152c9","e2b6fa")]:
        x,y,z=i*.687,j*.687,.634
        ball(c,x,y,z,.322)
        with pose(x,y,z,roll=i*.56+.454,pitch=.843+j*.6):
            ring(b,0,0,0,.303,.038)
        ball("f4ffff",x-.068,y-.093,z+.295,.067,.048,.036)
    for j in (-1,1):
        stick("fbf3c6",(-1.202,.103*j,.653),(-1.015,.103*j,.653),.034)


@scene("river-crossing", .74, -.031)
def river():
    for i in (-1,0,1):
        ball("35b4ef",i*.27,0,.062,.693,1.404-.129*abs(i),.124)
    for s in (-1,1):
        box("a36335",1.214*s,0,.22,.631,2.614,.257,.09)
        box("8fc43e",1.218*s,0,.36,.637,2.616,.079)
        for j in (-1,0,1):
            box(maple,.833*s,j*.208,.421,.563,.178,.141)
        for x,y in [(.942,.926),(-1.241,-.84)]:
            if s*x>0:
                disc(walnut,x,y,.651,.082,.639)
                ball(orange if s<0 else "e63f17",x,y,1.031,.362,.342,.475)
                ball(amber,x-.201,y+.066,.923,.236)
    with pose(0,0,.231,yaw=-.157):
        hull=[(0,-.981),(.361,-.46),(.382,.46),(0,.981),(-.382,.46),(-.361,-.46)]
        polygon(wood,hull,.247,0,.059)
        polygon("6f351d",[(.822*x,.81*y) for x,y in hull],.029,.254)
        for j in (-1,1):
            box(maple,0,.406*j,.293,.734,.162,.071)
            stick("99512a",(0,0,.446),(.629*j,.647*j,.09),.043)
            box(wood,.599*j,.621*j,.103,.165,.386,.059,.023,-.74)
        ball(red,0,0,.524,.191,.191,.315)
        ball("f8b45d",0,0,.802,.186)


@scene("knight-tour", .578, .125)
def knight():
    box("7f3921",0,0,.105,2.421,2.421,.189,.058)
    for i in range(4):
        for j in range(4):
            box("f8d196" if (i+j)%2 else "8b492c",(i-1.5)*.581,(j-1.5)*.581,.219,.58,.58,.08)
    for i,j in [(1.5,-.5),(.5,1.5)]:
        disc(teal,i*.581,j*.581,.273,.123,.051)
    with pose(-.284,-.244,.255):
        disc("0d1017",0,0,.131,.51,.247,.081)
        disc(gold,0,0,.272,.421,.099)
        with pose(0,.186,.263,pitch=pi/2):
            polygon("0d1017",[(-.394,0),(.29,0),(.104,.384),(.203,.58),(.443,.429),(.652,.508),
                           (.679,.681),(.326,1.077),(.347,1.392),(.112,1.243),(-.16,1.336),
                           (-.175,1.111),(-.433,.851),(-.513,.583),(-.57,.186)],.456,0,.045)
            cord("313544",[(-.097,1.183,.462),(-.41,.881,.462),(-.58,.36,.462)],.068)
            disc(gold,.235,.931,.463,.058,.026)
            disc(grey,.561,.644,.464,.04,.024)


@scene("turning-maze", .889, .184)
def maze():
    disc(walnut,0,0,.168,1.532,.284,.074)
    disc("c47f3c",0,0,.307,1.389,.126)
    for s in (-1,1):
        box(maple,s*.934,0,.474,.093,1.932,.326)
        box(maple,0,s*.934,.474,1.932,.093,.326)
        box(maple,.537*s,.319*s,.474,.792,.089,.323)
        box(maple,-.301*s,.716*s,.474,.091,.453,.326)
        c = "e63622" if s==-1 else "2269c9"
        x,y=s*.617,s*.636
        box(c,x,y,.484,.43,.428,.333)
        text("O" if s==-1 else "X",white,x,y,.667,.435)
        with pose(yaw=pi if s<0 else 0):
            cord("ffe175",[(1.525*cos(a),1.525*sin(a),.52) for a in (.175,.483,.884,1.188,1.591)],.069)
            polygon("ffe175",[(-.365,1.523),(.065,1.287),(.065,1.754)],.091,.481)


@scene("haunted-mirrors", .411, .19)
def haunted():
    box("4d335d",0,0,.131,2.46,2.146,.241)
    for i in range(3):
        for j in range(3):
            box("67537f" if (i+j)%2 else "443b5b",(i-1)*.781,(j-1)*.681,.258,.742,.643,.14)
    with pose(.68,.22,.327,yaw=-.52):
        box("eed695",0,0,.492,.951,.113,1.182)
        box("81ddff",0,-.062,.487,.851,.039,1.058)
        for j in range(2):
            box(white,j*.237-.11,-.088,.519,.057,.027,.926).rotation_euler.y=.515
    with pose(-.404,-.267,.365):
        disc("f6f1ff",0,0,.628,.516,.737,.109)
        ball("f6f1ff",0,0,.966,.513)
        for i in (-1,0,1):
            ball("f6f1ff",i*.309,-.197,.309,.192,.291,.237)
        eyes(.202,-.47,1.031,.099)
        ball(ink,0,-.507,.782,.109,.047,.132)
        for s in (-1,1):
            ball("fffaff",s*.48,0,.627,.177,.166,.325).rotation_euler.y=s*.762
    for i in (-1,0,1):
        ball(orange,.748+.142*i,-.64,.587,.19,.292,.228)
    stick(green,(.748,-.64,.751),(.816,-.64,.932),.052)
    eyes(.112,-.902,.601,.039,.748)


@scene("building-puzzle", .49, .41)
def towers():
    box(ink,0,0,.129,2.618,2.604,.207)
    for i in (-1,0,1):
        for j in (-1,0,1):
            box("c2cedb",i*.814,j*.814,.25,.769,.768,.094)
    for i,j,n,c in [(-1,-1,2,"db2a1b"),(-1,1,3,"2768e0"),(1,1,1,"d8750c"),(0,0,4,"27704a"),(1,-1,2,"66369f")]:
        x,y=i*.807,j*.807
        for k in range(n):
            z=.446+k*.33
            box(c,x,y,z,.599,.599,.324)
            for s in (-1,1):
                box("acd8f4",x+s*.13,y-.303,z,.189,.018,.158)
                box("acd8f4",x+.304,y+s*.131,z,.018,.191,.158)
        box(ink,x,y,z+.167,.562,.565,.078)
        text(str(n),white,x,y,z+.22,.562,yaw=.38)

@scene("backgammon", .955, .177)
def backgammon():
    box("783819",0,0,.142,3.017,2.415,.292,.098)
    for d in (-1,1):
        box("136650",.717*d,0,.256,1.314,2.194,.168)
        for i in range(6):
            x=(i+.756)*.211*d
            for side in (-1,1):
                y=side*1.061
                c = "ffda93" if ((i%2)*2-1)==side*d else "922420"
                polygon(c,[(x-.102,y),(x+.102,y),(x,.126*side)],.023,.342)
        for col,n,side,c in [(0,3,1,white),(2,2,-1,"6f131c"),(5,4,-1,white),(5,2,1,"6f131c")]:
            for j in range(n):
                x=(col+.756)*.211*d
                y=(.966-j*.208)*side*d
                disc(c,x,y,.409,.103,.103,.021)
                ring("e0b673" if c==white else "c2502f",x,y,.463,.076,.012)
    for i in (-1,1):
        with pose(.287*i,.038*i,.594,yaw=i*.156):
            dice(0,0,0,white if i==-1 else "a71326",.505,1 if i==1 else 5,right=2 if i==1 else 1)


@scene("royal-game-of-ur", .871, .214)
def ur():
    for j in range(-1,2):
        for i in range(8):
            if j and i in (4,5):
                continue
            x,y=(i-3.5)*.407,j*.409
            box("945626",x,y,.101,.413,.413,.228)
            special = (j and i in (0,6)) or (not j and i==3)
            box("133488" if special else "ffda92",x,y,.228,.393,.393,.087)
            if special:
                for k in range(6):
                    a=k*pi/3
                    ball("ffefd3",x+.105*cos(a),y+.105*sin(a),.284,.077,.036,.027).rotation_euler.z=a
                disc(red,x,y,.311,.061,.02)
            else:
                for s,t in [(-1,1),(1,1),(1,-1),(-1,-1)]:
                    disc("873c1c" if i%2 else "184077",x+.085*s,y+.085*t,.279,.046,.018,.003,12)
    for s,c in [(-1,white),(1,ink)]:
        for i in range(4):
            x,y=.118-.428*i,.912*s
            disc(c,x,y,.123,.199,.181)
            for dx,dy in [(0,0),(1,0),(-1,0),(0,1),(0,-1)]:
                disc(ink if s<0 else white,x+dx*.107,y+dy*.107,.216,.028,.016,.003,12)
    for x,y in [(.439,-.756),(.946,-.877),(1.318,-.621)]:
        with pose(x,y,.194,pitch=.487,roll=.669):
            disc("39221b",0,0,0,.245,.427,.012,3)
            ball(white,0,0,.206,.058)


@scene("valet-parking", .587, .28)
def valet():
    box("393846",0,0,.106,2.806,2.166,.198,.108)
    for s in (-1,1):
        box(white,.379+.769*s,0,.217,.063,1.997,.039)
        box(amber,.379+.769*s,.56,.291,.101,.307,.135)
    with pose(.43,-.308,.244,yaw=-.283):
        for s in (-1,1):
            stick(ink,(-.555,s*.509,.207),(.555,s*.509,.207),.209)
            medallion("ffeea7",s*.322,-.904,.378,.092,.091)
        box("e03b27",0,0,.424,1.017,1.779,.443,.164)
        box("184060",0,.033,.694,.911,1.123,.536,.211)
        box("e1241e",0,.057,.939,.847,.804,.109,.052)
        box(white,0,-.894,.28,.296,.037,.084)
    stick(silver,(-.914,.24,.175),(-.914,.24,1.571),.057)
    box(white,-.914,.24,1.426,.927,.142,1.027,.07)
    box("1154c3",-.914,.17,1.426,.836,.09,.926)
    text("P",white,-.914,.116,1.426,1.069,True)


@scene("territory", .776, .033)
def territory():
    for s,c,b in [(-1,"d52335","f58e88"),(1,"124bb8","7bc5f6")]:
        with pose(.633*s,-.393*s,.101,yaw=.221):
            outline=[(.821*cos(i*pi/4),.781*sin(i*pi/4)) for i in range(8)]
            polygon(c,outline,.166,0,.024)
            for i in range(-2,3):
                box(b,0,i*.23,.166,(1.54-.201*abs(i)),.107,.035)
    cord("e3232d",[(-1.02,.389,.284),(-1.44,-.462,.253),(-.95,-1.185,.254),
                   (-.029,-1.069,.255),(.045,-.56,.407)],.072)
    cord(blue,[(.724,-.196,.279),(1.433,.48,.244),(1.04,1.119,.247),(.313,.936,.416)],.061)
    for x,y,c in [(.071,-.561,red),(.288,.843,blue)]:
        ball(c,x,y,.498,.338)
        ball(white,x,y-.221,.68,.199,.123,.151)
        eyes(.083,y-.305,.724,.043,x)
        disc(c,x,y,.852,.047,.158)
        ball(c,x,y,.986,.091)


@scene("brick-breaker", .233, .122)
def bricks():
    for j,c in enumerate(["36bd81","ffb12a","e32f24"]):
        for i in range(5):
            if j==0 and i in (2,3) or j==1 and i==3:
                continue
            box(c,(i-2)*.549,0,1.841+j*.308,.536,.432,.288,.052)
    for i in range(3):
        box("f56821",.284+i*.195,0,1.866-i*.087,.126,.143,.166).rotation_euler.y=.413+i
    box(blue,-.395,0,.146,1.579,.496,.26,.105)
    box("96d9ef",-.395,-.09,.206,.966,.43,.139)
    segment("e89240",[(-.859,0,1.207),(-.467,0,.329),(.126,0,1.232)],.042)
    ball(ink,.157,0,1.256,.249)
    ball("e7f2ff",.13,-.043,1.28,.236)


@scene("falling-blocks", .313, .188)
def blocks():
    for k,c,positions in [
        (0,"17ad9b",[(0,0),(1,0),(2,0),(3,0)]),
        (0,"f3691d",[(0,1),(1,1),(2,1),(0,2)]),
        (0,"ecaa11",[(3,1),(4,1),(3,2),(4,2)]),
        (.73,"8245c4",[(1,3),(2,3),(3,3),(2,2)])]:
        for i,j in positions:
            box(c,(i-2)*.508,0,.251+j*.508+k,.499,.501,.496,.076)
    for i in (1,3):
        stick("b8a4dd",((i-2)*.508,0,1.204),((i-2)*.508,0,2.194),.019)

@scene("fruit-merge", .295, .073)
def watermelon():
    with pose(.165,.197,1.063,roll=.212):
        ball("7bc534",0,0,0,.983,.995,.996)
        for i in range(10):
            a=i*pi/5
            cord("158445",[(.988*cos(b)*cos(a+.031*sin(j*4)),.988*cos(b)*sin(a+.031*sin(j*4)),.979*sin(b))
                            for j,b in enumerate([-pi/2+j*pi/12 for j in range(13)])],.104,
                 [.13,.36,.66,.78,1,.93,1.09,.93,1,.78,.66,.36,.13])
        stick("46652a",(0,0,.946),(.081,0,1.154),.063)
        ball(green,-.123,0,1.081,.216,.101,.072).rotation_euler.y=.225
    with pose(-.866,-.65,.374):
        ball(orange,0,0,0,.407)
        ball("48a62f",.086,0,.411,.183,.08,.063).rotation_euler.y=-.39
    with pose(.371,-.944,.193,roll=-.09):
        for r,c,y in [(.878,"178342",0),(.805,"f7f4bc",-.04),(.729,"f6393b",-.065)]:
            with pose(0,y,.637,pitch=pi/2):
                polygon(c,[(r*cos(pi*i/24),-r*sin(pi*i/24)) for i in range(25)],.233,0,.021)
        for i in range(5):
            a=.448+.556*i
            ball(ink,.491*cos(a),-.308,.658-.491*sin(a),.038,.02,.069).rotation_euler.y=a-1.57


def pitch_base(width, depth):
    box("103847",0,0,.101,width+.117,depth+.097,.222,.094)
    for i in range(6):
        box("2e983e" if i%2 else "36af4c",(i-2.5)*width/6,0,.232,width/6,depth,.066)
    for s in (-1,1):
        box(white,0,s*(depth/2-.078),.272,width-.146,.038,.024)
        box(white,s*(width/2-.084),0,.272,.039,depth-.12,.024)
    box(white,0,0,.272,.034,depth-.113,.023)
    ring(white,0,0,.278,depth*.224,.023)


def goal_posts(x, h, depth):
    for y in (-depth/2,depth/2):
        stick(white,(x,y,.255),(x,y,h),.047)
        stick(silver,(x*1.125,y,.255),(x,y,h),.03)
    stick(white,(x,-depth/2,h),(x,depth/2,h),.049)
    for i in range(-2,3):
        stick("b8c9e5",(x*1.124,i*.165*depth,.29),(x,i*.165*depth,h),.016)
    for j in range(1,4):
        k = x*(1+.126*j/4)
        stick("d0dcef",(k,-depth/2,h-(h-.28)*j/4),(k,depth/2,h-(h-.28)*j/4),.019)


@scene("soccer", .86, .149)
def flat():
    pitch_base(3.361,2.321)
    for s,c in [(-1,"d01d20"),(1,"184ac8")]:
        goal_posts(s*1.586,.739,.965)
        box(white,s*1.197,0,.281,.044,1.413,.031)
        for j in (-1,1):
            box(white,s*1.4,j*.697,.279,.392,.041,.029)
            disc(c,s*(.684 if j==s else 1.045),j*.386,.367,.244,.194)
            ring(white,s*(.684 if j==s else 1.045),j*.386,.468,.169,.019)
    soccer_ball(.022,-.099,.843,.471)


@scene("gravity-soccer", .19, -.06)
def gravity():
    pitch_base(3.177,1.357)
    for s,c in [(-1,"da1c24"),(1,"174db4")]:
        goal_posts(1.525*s,1.29,1.271)
        z=.72 if s<0 else 1.031
        medallion(c,.794*s,-.157,z,.393,.342)
        ring(white,.794*s,-.338,z,.331,.024,pi/2)
        text("1",white,.794*s,-.344,z,.573,True)
    soccer_ball(-.155,0,1.673,.406)
    for j in range(4):
        ball("e48112",-.009+j*.111,0,1.168-j*.169,.06-j*.006)


def cue(x, y, z, angle, length, color):
    # The blue chalk sits at the contact point, followed by a pale ferrule and a lacquered butt.
    with pose(x, y, z, scale=length, roll=angle):
        for c, lo, hi, r in [("28629a", 0, .048, .051), (white, .048, .164, .055),
                             (maple, .164, .596, .062), (walnut, .596, .634, .073),
                             (gold, .634, .68, .076), (color, .68, 1, .082)]:
            disc(c, 0, 0, (lo+hi)/2, r, hi-lo, .005)
    flash(x, y-.1, z, .228)


@scene("pocket-ball", .18, .04)
def pocket_ball():
    with pose(.49, 0, .91, pitch=-.19, roll=-.32):
        sphere = ball("1465c8", 0, 0, 0, .91)
        with pose(y=-.884, pitch=pi/2):
            badge = disc("fff9e8", 0, 0, 0, .394, .1)
            text("10", ink, 0, .013, .056, .467)
        sphere.data.materials.append(badge.data.materials[0])
        for face in sphere.data.polygons:
            if abs(face.center.z) > .5:
                face.material_index = 1
    cue(-.215, -.21, 1.464, -.93, 1.53, "182134")


@scene("carom-billiards", .32, .03)
def carom_billiards():
    ball("d92124", -.782, .35, 1.16, .62)
    ball(amber, .936, .41, .69, .594)
    with pose(-.194, -.41, .704, pitch=-.39, roll=.19):
        ball("fff4d1", 0, 0, 0, .752)
        for x,z in [(-.368, .307),(.358, .126),(-.096, -.459)]:
            ball(red, x, -(.747**2-x*x-z*z)**.5, z, .106, .051, .106)
    cue(.293, -.48, 1.273, .715, 1.66, "811d13")


@scene("darts", .09, -.495)
def darts():
    with pose(pitch=pi/2):
        disc(ink, 0, 0, 0, 1.325, .23, .067, 80)
        for i in range(20):
            a, b = (i-.5)*pi/10, (i+.5)*pi/10
            shade, band = ((ink, "dd1e26") if i % 2 == 0 else (white, "0a945c"))
            for inner, outer, c in [(.139,.57,shade),(.57,.686,band),(.686,1,shade),(1,1.126,band)]:
                polygon(c, [(r*cos(t),r*sin(t)) for r,t in [(inner,a),(outer,a),(outer,b),(inner,b)]], .055, .109)
            ball(white, 1.215*cos(a), 1.215*sin(a), .11, .029)
        disc("078450",0,0,.153,.206,.079)
        disc(red,0,0,.197,.107,.069)
    with pose(y=-.188, pitch=.862, roll=.871, scale=1.14):
        for c,z,h,r in [(silver,.221,.44,.036),(gold,.694,.537,.11),("b51717",1.314,.85,.06)]:
            disc(c,0,0,z,r,h)
        for i in range(4):
            ring(ink,0,0,.506+.121*i,.099,.019)
        for i in range(4):
            with pose(yaw=i*pi/2+.17,pitch=pi/2):
                polygon(["fe3027","c50e1d"][i%2],
                        [(0,1.226),(.337,1.669),(.245,2.028),(0,1.912)],.065,-.032,.019)


@scene("shooting", .109, .17)
def shooting():
    with pose(y=.29, pitch=pi/2):
        box("263446",0,0,-.116,1.91,2.17,.23,.149)
        box("fff4cf",0,0,0,1.765,2.02,.085,.101)
        for i,c in enumerate((blue, white, red, white, "cf191c")):
            disc(c,0,0,.061+i*.032,.813-i*.156,.045,.008)
        for x,y in [(.395,.368),(.579,.251),(.287,.561)]:
            disc(ink,x,y,.17,.082,.06)
    with pose(y=-.37,pitch=pi/2):
        ring("1a2332",0,0,0,1.28,.139)
        ring(grey,0,0,.109,1.351,.032)
        for i in range(4):
            with pose(yaw=i*pi/2):
                box(ink,0,.929,0,.105,.76,.092)
                box(ink,0,.338,0,.041,.509,.042)
                box(grey,0,1.412,0,.32,.18,.25)


@scene("mahjong-solitaire", .644, .164)
def mahjong_solitaire():
    # Dots, bamboo, and a large red dragon, carved on three ivory faces.
    for n,(x,y,a) in enumerate([(-.744,.134,.24),(.743,.134,-.24),(0,-.623,0)]):
        with pose(x,y,.88 if n<2 else .743,pitch=.733, yaw=a):
            box("047361",0,0,-.178,1.09,1.46,.391,.109)
            box(white,0,0,.079,1.09,1.46,.31,.105)
            if n == 0:
                for u,v,c in [(-1,1,green),(1,1,blue),(0,0,red),(-1,-1,blue),(1,-1,green)]:
                    ring(c,.256*u,.397*v,.239,.123,.041)
                    disc(c,.256*u,.397*v,.246,.046,.028)
            elif n == 1:
                for u in (-1,1):
                    for v in (-1,1):
                        for h in (-1,1):
                            box("008652",.239*u,.323*v+.113*h,.24,.141,.19,.069)
                        box(blue,.239*u,.323*v,.24,.181,.073,.066)
            else:
                box("d31a12",0,0,.24,.113,1.114,.054)
                for i in (-1,1):
                    box("d31a12",.31*i,.081,.24,.11,.551,.054)
                    box("d31a12",0,.079+i*.212,.243,.715,.112,.054)


@scene("tents", .338, .455)
def tent_camp():
    box("678641",0,0,.07,2.85,2.31,.175,.081)
    box("87c755",0,0,.191,2.854,2.32,.155,.077)
    for x,y,k in [(-1,.46,1),(.19,.842,.76)]:
        with pose(x,y,.234,k):
            disc(walnut,0,0,.355,.142,.71)
            for i,c in enumerate(("075f42","108044","39a743")):
                with pose(pitch=pi/2):
                    h=.365+i*.444
                    r=.593-.09*i
                    polygon(c,[(-r,h),(r,h),(0,h+1.09)],.51,-.25,.071)
    with pose(.39,-.13,.249,yaw=.113):
        with pose(pitch=pi/2):
            polygon("e45418",[(-.979,0),(.979,0),(0,1.461)],1.58,-.79,.064)
            polygon(amber,[(-.954,0),(.954,0),(0,1.416)],.094,.721)
            polygon("512827",[(-.559,.016),(.559,.016),(0,1.125)],.062,.813)
            polygon(orange,[(-.61,0),(-.339,.747),(-.409,.203),(0,0)],.042,.871)
        for i in (-1,1):
            stick(white,(i*.934,-.82,.012),(-i*.115,-.82,1.593),.038)
            stick(walnut,(i*.99,-.88,0),(i*.99,-.88,.225),.049)
        stick(red,(0,-.81,1.473),(0,.81,1.473),.047)


@scene("pipes", .475, .376)
def water_pipes():
    steel = "1974af"
    # Two flanged elbows meet at the foot of a valve.
    cord(steel,[(-1.39,0,.359),(-.674,0,.359),(-.347,0,.509),(-.305,0,1.206),
                (-.182,0,1.545),(.312,0,1.603),(.933,0,1.572),(1.127,0,1.262)],.282)
    for x,z in [(-1.34,.359),(-.776,.359),(.456,1.596)]:
        stick("184272",(x-.081,0,z),(x+.081,0,z),.381)
        stick("42c3ed",(x-.057,0,z),(x+.057,0,z),.392)
    for x,z in [(-.304,.815),(-.294,1.164),(1.139,1.273)]:
        disc("194972",x,0,z,.374,.17)
        disc(ice,x,0,z,.386,.079)
    disc(gold,-.29,0,1.847,.107,.57)
    ring("d01a27",-.29,0,2.164,.456,.081)
    for a in (0,pi/2):
        box(red,-.29,0,2.145,.937,.094,.09,yaw=a)
    disc(gold,-.29,0,2.219,.129,.13)
    ball("009dda",1.135,0,.579,.294,.294,.336)
    cord("009dda",[(1.135,0,.579),(1.135,0,.848),(1.135,0,1.096)],.267,[1,.682,.047])
    ball("c3f5ff",1.088,-.246,.678,.054,.048,.097)


def puzzle_car(c, x, y, a, k=1):
    with pose(x,y,.23,k,yaw=a):
        box(c,0,0,.278,1.62,.752,.466,.115)
        box(ink,-.101,0,.515,1.028,.706,.359,.12)
        box(c,-.107,0,.689,.75,.717,.119,.057)
        for i in (-1,1):
            for j in (-1,1):
                medallion("162131",i*.486,j*.362,.218,.212,.144)
                medallion(silver,i*.486,j*.44,.218,.107,.035)
            box(white,.805,i*.212,.34,.066,.181,.116)
            box(white,-.118,i*.094,.753,.742,.078,.017)


@scene("parking-escape", .905, .212)
def parking_exit():
    box("213047",0,0,.1,2.992,2.902,.22,.097)
    box("46536a",0,0,.196,2.865,2.774,.079)
    for i in (-1,1):
        box(white,0,i*.471,.252,2.83,.046,.025)
    puzzle_car("ed271c",-.521,0,0,1.025)
    puzzle_car("1568b7",.814,.929,0,.922)
    puzzle_car(amber,-.24,-.913,0,.894)
    for i in (-1,1):
        for j in (-1,1):
            box(silver,i*.668+(.67 if i==1 else -.67),.939*j,.33,.109,.816,.193)
    polygon("76f74b",[(.446,-.144),(.985,-.144),(.985,-.379),(1.717,0),(.985,.379),(.985,.144),(.446,.144)],.157,.28,.023)


def stump(x,y,r):
    disc("8d4f23",x,y,.235,r,.43,.052,20)
    disc(maple,x,y,.453,r*.946,.099)
    ring("ac5b2e",x,y,.508,r*.668,.019)
    ring("ac5b2e",x,y,.508,r*.367,.019)


@scene("frog-hop", .392, .208)
def frog():
    stump(-.613,-.109,.773)
    stump(.816,.315,.637)
    with pose(-.283,-.132,.552,yaw=.514,roll=.12):
        for s in (-1,1):
            ball("2a8a33",s*.531,.044,.467,.254,.291,.353)
            ball("51ae24",s*.392,-.218,.276,.28,.258,.129)
        ball("449e25",0,0,.626,.561,.46,.524)
        ball("f5f695",0,-.234,.604,.468,.322,.437)
        ball("6cc92c",0,-.042,1.257,.755,.571,.489)
        for i in (-1,1):
            ball("50b325",.397*i,-.062,1.621,.326)
            ball(white,.397*i,-.248,1.656,.242)
            ball("f8926d",.514*i,-.465,1.222,.108,.038,.058)
            ball("df232b",.147*i,-.529,.908,.164,.077,.139)
            stick("4bb325",(.394*i,-.192,.724),(.645*i,-.531,.587),.088)
            ball("86d135",.645*i,-.531,.587,.136)
        eyes(.388,-.443,1.664,.143)
        cord("254220",[(-.281,-.592,1.253),(0,-.608,1.144),(.281,-.592,1.253)],.029)
        ball(red,0,-.615,.905,.103)


@scene("train-tracks", .72, .367)
def railway():
    # A curved stretch of track disappearing under a stone portal.
    for i in range(9):
        a=i*pi/17
        with pose(.795-1.659*cos(a),.794-1.659*sin(a),yaw=a):
            box("85401f",0,0,.096,1.277,.217,.151)
            for s in (-1,1):
                disc(gold,.528*s,0,.178,.047,.036)
    for r in (1.282,2.037):
        path=[(.795-r*cos(i*pi/26),.794-r*sin(i*pi/26),.274) for i in range(14)]
        cord("344052",path,.109)
        cord(silver,[(x,y,.355) for x,y,_ in path],.071)
    with pose(-.864,.79,.085):
        box("528b39",0,.28,.458,1.991,.843,1.19,.273)
        ball("78a93b",0,.354,.844,.929,.503,.763)
        with pose(pitch=pi/2):
            disc(ink,0,.763,.265,.685,.277)
            box(ink,0,.401,.265,1.32,.77,.275)
            for i in range(9):
                a=pi*(i+.5)/9
                box("b15733" if i!=4 else amber,.738*cos(a),.762+.738*sin(a),.337,.369,.244,.344,.029,yaw=a)
            for s in (-1,1):
                for i in range(3):
                    box("a14126",.721*s,i*.255+.137,.337,.337,.233,.345)


@scene("laser-reflection", .766, -.282)
def mirrors():
    box(ink,0,0,.109,2.861,2.608,.223,.142)
    box("384b62",0,0,.211,2.721,2.481,.085)
    for x in (-.917,0,.917):
        for y in (-.79,0,.79):
            disc(ink,x,y,.26,.183,.039)
            disc(silver,x,y,.277,.069,.048)
    box("297fc9",-.982,-.79,.534,.766,.655,.589,.102)
    stick(ink,(-.71,-.79,.545),(-.483,-.79,.545),.247)
    for x,y in [(.917,-.79),(.917,.79)]:
        disc(gold,x,y,.298,.42,.096)
        a=(pi/4 if y<0 else -pi/4)
        box("184157",x,y,.668,.956,.161,.746,.047,yaw=a)
        box("92e4f5",x,y,.683,.863,.177,.621,.037,yaw=a)
    path=[(-.486,-.79,.545),(.774,-.655,.545),(.774,.657,.545),(-.856,.784,.545)]
    segment("ff1c14",path,.073)
    segment("fff08e",[(x,y-.031,z+.059) for x,y,z in path],.021)
    for x,y,z in path[1:3]:
        ball("fff7be",x,y,z,.126)
    disc("aa291d",-.917,.79,.487,.358,.478)
    disc(white,-.917,.79,.726,.301,.074)
    disc(red,-.917,.79,.781,.212,.079)
    disc(white,-.917,.79,.838,.109,.045)


@scene("glide-cube", .917, .121)
def glide():
    # The player slides a turtle on its shell across a path of suspended tiles.
    for i,j in [(-1,0),(0,0),(1,0),(-1,1),(0,1),(1,1)]:
        x,y=i*.948,(j-.5)*.941
        box("9894c8",x,y,.096,.921,.91,.235,.067)
        box("e6e3ff",x,y,.241,.921,.91,.148,.047)
        if (i,j) == (-1,1):
            box("383650",x,y,.602,.871,.869,.628,.081)
    disc("553891",.94,.469,.338,.409,.083)
    ring("30ddf3",.94,.469,.402,.318,.063)
    with pose(-.491,-.421,.388, scale=.98, pitch=-.104, yaw=1.118):
        ball("24651b",0,0,.279,.789,.742,.329)
        ring("5fae28",0,0,.36,.615,.078)
        ball("f8d587",0,0,.465,.59,.58,.279)
        for s in (-1,1):
            for t in (-1,1):
                ball("79bf39",s*.425,t*.412,.594,.163,.168,.277)
            box("d29955",0,s*.136,.731,.59,.027,.02)
        ball("8dcb45",0,-.723,.913,.434,.422,.44)
        eyes(.212,-1.019,1.024,.084)
        cord("3e5024",[(-.137,-1.044,.856),(0,-1.072,.814),(.137,-1.044,.856)],.021)
    polygon("ff8a04",[(.811,-.798),(1.093,-.798),(1.093,-.448),(1.309,-.448),
                       (.952,-.048),(.596,-.448),(.811,-.448)],.105,.376)


@scene("trap-the-cat", .347, .103)
def garden_cat():
    disc("477436",0,0,.107,1.427,.203,.042,6)
    disc("8fbd49",0,0,.207,1.42,.093,.028,6)
    for i in (-1,1):
        x=i*.827
        with pose(x,-.522,.236):
            disc("bb5031",0,0,.224,.294,.416)
            disc("de6036",0,0,.411,.357,.133)
            disc(walnut,0,0,.469,.306,.034)
            for j in range(5):
                a=j*2*pi/5
                ball("3a9b39",.187*cos(a),.187*sin(a),.55,.14,.14,.178)
                ball(white,.102*cos(a),.102*sin(a),.748,.089)
            ball("f68708",0,0,.781,.091)
    with pose(y=.132):
        ginger="eb782d"
        cord(ginger,[(.268,.219,.416),(.826,.167,.456),(1.03,.122,.867),(.944,.104,1.168)],.126)
        ball(white,.935,.104,1.161,.129)
        ball(ginger,0,0,.777,.543,.494,.617)
        ball(white,0,-.249,.793,.362,.34,.428)
        for i in (-1,1):
            ball(white,i*.276,-.327,.394,.199,.29,.159)
            with pose(.416*i,0,1.701,pitch=pi/2,roll=.422*i):
                polygon(ginger,[(-.295,-.213),(.295,-.213),(0,.54)],.286,-.14,.061)
                polygon("ff9383",[(-.143,.012),(.143,.012),(0,.352)],.025,.148)
        ball(ginger,0,0,1.436,.73,.594,.594)
        for i in (-1,0,1):
            ball("a74519",i*.154,-.373,1.869,.041,.063,.14)
        for i in (-1,1):
            ball(white,i*.127,-.501,1.323,.227,.124,.152)
            for k in [-1,1]:
                stick(walnut,(i*.337,-.539,1.304),(i*.719,-.464,1.3+k*.083),.014)
        eyes(.312,-.531,1.542,.112)
        ball("842c32",0,-.628,1.397,.083,.049,.062)


def light_bulb(x,y,z,k):
    with pose(x,y,z,k):
        disc(ink,0,0,.306,.265,.61)
        for i in range(3):
            disc(silver,0,0,.15+i*.131,.293,.074)
        disc(gold,0,0,.531,.348,.16)
        ball("ffb615",0,0,1.023,.573,.57,.593)
        ball("fff3a5",-.223,-.421,1.233,.113,.077,.166)
        for a in (pi*.19,pi*.5,pi*.81):
            stick(orange,(.692*cos(a),0,1.023+.692*sin(a)),(.903*cos(a),0,1.023+.903*sin(a)),.044)


@scene("bulb-link", .428, .128)
def electric_line():
    cord("854427",[(-.824,.137,.164),(-.83,-.332,.113),(-.198,-.779,.123),(.667,-.641,.102),
                   (.853,-.062,.098),(.719,.475,.154)],.084)
    for x,y,k in [(-.827,.128,.838),(.671,.418,1.016)]:
        disc("855236",x,y,.137,.415,.227)
        disc(ink,x,y,.247,.374,.135)
        light_bulb(x,y,.281,k)
    for i in (-1,1):
        ball("ffb611",.228*i,-.741,.136,.131)


@scene("light-cable", .709, .205)
def cable_posts():
    # A live cable winds around brass posts, with the plug at its free end.
    for x,y in [(-.691,.563),(.631,.376),(-.224,-.612)]:
        disc("63432d",x,y,.116,.446,.227)
        disc(gold,x,y,.459,.257,.707)
        disc(ink,x,y,.837,.329,.237)
        ball("ffc02b",x,y,.978,.282,.282,.237)
        ring(amber,x,y,.881,.315,.031)
    path=[(-1.472,-.431,.418),(-1.134,.531,.419),(-.923,.883,.423),(-.48,.853,.43),
          (.391,.03,.431),(.924,.092,.424),(.955,.627,.421),(.476,.759,.409),
          (-.55,-.332,.414),(-.449,-.947,.414),(.316,-1.056,.402),(.627,-1.021,.392)]
    cord("b52414",path,.095)
    cord("ffbc26",[(x,y-.027,z+.076) for x,y,z in path],.034)
    with pose(.732,-1.052,.389):
        box(ink,0,0,0,.64,.555,.479,.114)
        box(red,.237,0,0,.187,.66,.525,.083)
        for s in (-1,1):
            stick(gold,(.309,s*.163,0),(.665,s*.163,0),.062)
