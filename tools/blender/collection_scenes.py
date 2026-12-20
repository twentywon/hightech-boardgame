
"""Small, individually staged scenes for the collection. Each view uses the same studio."""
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


@scene("marble-push", 1.002, .09)
def abalone():
    for c,z,r,d in [(walnut,.112,1.571,.247),("974b21",.211,1.517,.177),("d6a067",.291,1.368,.077)]:
        disc(c,0,0,z,r,d,.044,6).rotation_euler.z=pi/6
    for j in range(-3,4):
        for i in range(-3,4):
            if abs(i+j)>3:
                continue
            x,y=(i+j*.5)*.38,j*.329
            disc("84502d",x,y,.334,.155,.011,.007,24)
            if abs(j)>=2 or j==1 and i==0 or j==-1 and i in (0,1) or i==j==0:
                ball("12379a" if j>0 else "f98c16",x,y,.466,.182)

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
        disc(white,0,0,.131,.51,.247,.081)
        disc(gold,0,0,.272,.421,.099)
        with pose(0,.186,.263,pitch=pi/2):
            polygon(white,[(-.394,0),(.29,0),(.104,.384),(.203,.58),(.443,.429),(.652,.508),
                           (.679,.681),(.326,1.077),(.347,1.392),(.112,1.243),(-.16,1.336),
                           (-.175,1.111),(-.433,.851),(-.513,.583),(-.57,.186)],.456,0,.045)
            cord("ac602c",[(-.097,1.183,.462),(-.41,.881,.462),(-.58,.36,.462)],.068)
            disc(ink,.235,.931,.463,.058,.026)
            disc(walnut,.561,.644,.464,.04,.024)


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
