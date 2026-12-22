/**
 * One illustrative move per table, in the 320×240 coordinate space of the
 * 4:3 captures. Only moving pieces are painted; the rest is the original
 * image. This keeps previews independent of game state, AI and network code.
 */
type Point = [number, number];
type Demo = (move: Move) => void;
const white = "#fff9df", black = "#24262a", red = "#e44031", blue = "#3288e4", gold = "#ffbf29", mint = "#52ffd6";
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => p * p * (3 - 2 * p);
const arc = (p: number) => 4 * p * (1 - p);
const phase = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));

class Move {
  constructor(readonly c: CanvasRenderingContext2D, readonly image: HTMLImageElement, readonly t: number) {}

  progress(start = .07, end = .82) { return ease(phase(this.t, start, end)); }

  shape(x: number, y: number, width: number, height: number, color: string, radius = 2) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x - width / 2, y - height / 2, width, height, radius);
    c.fill();
  }

  // Reuse captured sprites, including their material and orientation.
  copy(from: Point, to: Point, w: number, h = w, round = false, angle = 0, size = 1) {
    const c = this.c;
    c.save();
    c.translate(...to);
    c.rotate(angle);
    c.scale(size, size);
    if (round) {
      c.beginPath();
      c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      c.clip();
    }
    c.drawImage(this.image, (from[0] - w/2)*3, (from[1] - h/2)*3, w*3, h*3, -w/2, -h/2, w, h);
    c.restore();
  }

  // Patch the vacated square with an empty one, and lift the piece over the board.
  slide(from: Point, to: Point, empty: Point, w: number, h: number, start = .08, end = .77, lift = 12, round = false, angle = 0) {
    const p = this.progress(start, end);
    if (!p) return;
    this.copy(empty, from, w, h, round);
    this.copy(from, [mix(from[0], to[0], p), mix(from[1], to[1], p) - lift * arc(p)], w, h, round, angle*p);
  }

  pulse(x: number, y: number, at: number, r = 14, color = gold) {
    const p = phase(this.t, at, at + .21);
    if (!p || p === 1) return;
    const c = this.c;
    c.save();
    c.globalAlpha = 1 - p;
    c.lineWidth = 3 - 2*p;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(x, y, r * (.42 + p), 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  ball(x: number, y: number, r: number, color: string) {
    if (r <= 0) return;
    const c = this.c;
    this.shape(x + r*.09, y + r*.25, r*2.1, r*1.85, "#0004", r);
    const g = c.createRadialGradient(x-r*.32, y-r*.45, 0, x, y, r);
    g.addColorStop(0, white);
    g.addColorStop(.33, color);
    g.addColorStop(.76, color);
    g.addColorStop(1, "#15100977");
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI*2);
    c.fillStyle = g;
    c.fill();
  }

  place(x: number, y: number, r: number, color: string, at: number) {
    const p = this.progress(at, at+.13);
    if (!p) return;
    this.ball(x, y - (1-p)*18, r * (p + arc(p)*.42), color);
    this.pulse(x, y, at+.1, r*2.2);
  }

  line(points: Point[], color: string, width: number, start = .06, end = .75) {
    const n = this.progress(start, end) * (points.length - 1);
    if (!n) return;
    const c = this.c;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[i+1], p = Math.min(1, n - i);
      c.lineTo(mix(a[0], b[0], p), mix(a[1], b[1], p));
    }
    c.stroke();
  }

  label(x: number, y: number, text: string, size: number, color: string, at: number) {
    const p = this.progress(at, at+.12);
    if (!p) return;
    const c = this.c;
    c.fillStyle = color;
    c.font = `bold ${size}px sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, x, y - (1-p)*14);
  }

  shot(a: Point, b: Point, r: number, color: string, lift: number, start: number, end: number) {
    if (this.t < start || this.t > end) return;
    const p = phase(this.t, start, end);
    this.ball(mix(a[0], b[0], p), mix(a[1], b[1], p) - arc(p)*lift, r, color);
  }
}

const demos: Record<string, Demo> = {
  gomoku(m) {
    m.place(160, 128, 6.9, black, .03);
    m.place(160, 154, 7.3, white, .32);
    m.place(160, 93, 6.2, black, .59);
    m.line([[160,93],[160,140]], "#ffbb3ecc", 2.4, .7, .87);
  },
  reversi(m) {
    m.place(122, 105, 10, black, .04);
    m.place(148, 66, 9.5, white, .48);
    for (const [x, y, color, at] of [[123,85,black,.17], [148,85,white,.62]] as const) {
      const p = m.progress(at, at+.17);
      if (!p) continue;
      m.copy([174,85], [x,y], 21, 18, true);
      m.c.save();
      m.c.translate(x,y);
      m.c.scale(Math.abs(Math.cos(p*Math.PI)), .82);
      m.ball(0,0,10.5,p > .5 ? color : color === black ? white : black);
      m.c.restore();
      m.pulse(x,y,at+.08);
    }
  },
  chess(m) {
    m.slide([171,154],[170,121],[170,127],18,18,.06,.35);
    m.pulse(170,126,.32);
    m.slide([151,75],[151,104],[151,103],16,21,.43,.77);
    m.pulse(151,109,.74);
  },
  "yacht-dice"(m) {
    // A tumbling throw from the cup, followed by a shorter bounce on the felt.
    // The upper edges overlap the reserve strip, and the left die crosses
    // the rail. Mirror the empty right edge, then sample clean felt in-between.
    const c=m.c;
    c.save();
    c.scale(1/3,1/3);
    c.translate(960,0);
    c.scale(-1,1);
    c.drawImage(m.image,530,370,330,322,530,370,330,322);
    c.restore();
    m.copy([201,177],[151,177],45,107);

    // Silhouettes follow the six visible corners of each die in the photo.
    const dice: Point[][] = [
      [[176,416],[246,383],[279,433],[288,477],[218,509],[184,451]],
      [[381,394],[462,388],[467,454],[467,491],[389,496],[384,459]],
      [[256,488],[333,460],[357,514],[362,561],[286,584],[266,529]],
      [[130,542],[198,497],[242,550],[252,588],[186,631],[144,573]],
      [[315,568],[400,580],[403,627],[384,688],[309,674],[297,638]],
    ];
    for (const [i, points] of dice.entries()) {
      const p = phase(m.t, .08+i*.06, .56+i*.06);
      if (!p) continue;
      const x=points.reduce((sum,[v])=>sum+v,0)/points.length;
      const y=points.reduce((sum,[,v])=>sum+v,0)/points.length;
      const travel = 1-(1-p)**2;
      const bounce = Math.abs(Math.sin(p*Math.PI*2))*(1-p)*54;
      const px=mix(257,x/3,travel) + (i%2?-1:1)*arc(p)*23, py=mix(47,y/3,travel);
      if(py>124) m.shape(px+6,py+7,36,17,"#001e164d",9);
      c.save();
      c.translate(px,py-bounce);
      c.rotate((1-p)*Math.PI*(3+i));
      const size=(.55+.45*travel)/3;
      c.scale(size,size);
      c.translate(-x,-y);
      c.beginPath();
      points.forEach(([vx,vy])=>c.lineTo(vx,vy));
      c.closePath();
      c.clip();
      c.drawImage(m.image,0,0);
      c.restore();
    }
    m.pulse(116,209,.75,22);
  },
  janggi(m) {
    m.slide([160,140],[160,124],[160,124],17,14,.05,.37,10,true);
    m.pulse(160,124,.35);
    m.slide([104,95],[104,109],[104,109],15,14,.44,.77,9,true);
    m.pulse(104,110,.74);
  },
  "yut-nori"(m) {
    const path: Point[] = [[214,170],[213,151],[211,132],[210,115],[207,96]];
    path.slice(1).forEach((b,i) => {
      const p = phase(m.t,i*.18,(i+1)*.18), a = path[i];
      if (p < 1 && m.t >= i*.18) m.ball(mix(a[0],b[0],p),mix(a[1],b[1],p)-arc(p)*9,6,blue);
      m.pulse(...b,(i+1)*.18,10);
    });
    if (m.t >= .72) m.ball(207,96,6,blue);
  },
  "hexa-germ-war"(m) {
    m.place(139,57,8,blue,.06);
    m.place(102,74,8,red,.3);
    m.place(120,90,8,blue,.55);
    m.place(102,74,8,blue,.68);
  },
  "nine-men's-morris"(m) {
    m.place(213,75,8,black,.04);
    m.place(208,120,9,white,.29);
    m.place(160,202,10,black,.59);
  },
  gonu(m) {
    m.slide([97,180],[160,128],[160,128],24,24,.04,.37,11,true);
    m.pulse(160,128,.35);
    m.slide([107,82],[97,180],[161,82],20,20,.44,.78,14,true);
    m.pulse(97,180,.74);
  },
  checkers(m) {
    m.slide([173,152],[147,129],[147,129],24,22,.07,.37,7,true);
    m.pulse(147,129,.35);
    m.slide([148,89],[172,109],[172,109],20,18,.45,.78,6,true);
    m.pulse(172,109,.76);
  },
  "dots-and-boxes"(m) {
    m.line([[204,101],[207,137]], blue, 3,.04,.28);
    m.line([[207,137],[247,137]], red, 3,.29,.49);
    m.line([[207,137],[208,176]], blue, 3,.5,.74);
    m.pulse(208,176,.71);
  },
  hex(m) {
    m.place(198,106,8,red,.03);
    m.place(187,92,8,blue,.29);
    m.place(211,119,8,red,.56);
  },
  mancala(m) {
    const p = m.progress(.08,.63);
    m.copy([145,130],[85,130],14,10,true);
    m.ball(85+p*29,133-arc(p)*32,4.2,"#369f6d");
    m.pulse(114,133,.6);
    for (const [x, text] of [[80,"0"],[112,"7"]] as const) {
      if (m.t > .6) {
        m.shape(x,146,13,11,"#f1ce95",6);
        m.label(x,147,text,9,black,.6);
      }
    }
  },
  "snakes-and-ladders"(m) {
    const p = m.progress(.05,.65);
    m.copy([134,203],[110,204],15,20);
    m.copy([110,204],[110+p*89,204-Math.abs(Math.sin(p*4*Math.PI))*13],15,20,true);
    m.pulse(199,204,.65);
  },
  spider(m) {
    // Deal the next row from the stock, staggered left to right.
    for (let i=0; i<10; i++) {
      const p = m.progress(.03+i*.055,.29+i*.055);
      if (!p) continue;
      m.copy([20,105],[mix(297,13+32.8*i,p),mix(206,115,p)-arc(p)*32],24,33,false,.28*arc(p));
    }
  },
  "world-tour"(m) {
    const p = m.progress(.06,.78);
    m.copy([188,151],[161,149],30,18);
    for (let i=0; i<2; i++) {
      const x=153+i*16, y=146+i*5;
      const px=x+(i?1:-1)*arc(p)*24, py=y-arc(p)*38;
      m.shape(px+2,py+2,10,12,"#061e2345");
      m.copy([x,y],[px,py],10,12,false,p*4*Math.PI);
    }
    m.pulse(160,148,.76,23);
  },
  battleship(m) {
    const p = m.progress(.04,.56);
    m.line([[106,141],[153,91],[207,80],[242,97]],"#fff7",1,.04,.56);
    m.shot([106,141],[242,97],3.5,white,36,.04,.56);
    if (p===1) {
      m.pulse(242,97,.54,27,red);
      m.pulse(242,97,.61,17);
      m.ball(242,97,4,red);
    }
  },
  "four-in-a-row"(m) {
    // Replay the fourth, winning yellow counter dropping into the open column.
    const p = phase(m.t,.05,.59);
    m.copy([192,162],[61,162],30,29,true);
    m.ball(61,12+150*p*p-17*Math.sin(p*Math.PI),13.3,gold);
    m.pulse(61,162,.57,24);
    m.line([[61,162],[160,162]],"#fffbded9",4,.57,.84);
  },
  "twist-five"(m) {
    m.place(145,102,9,black,.03);
    const p = m.progress(.25,.75);
    if (p) {
      m.copy([120,88],[120,88],69,67,false,-p*Math.PI/2);
      m.c.save();
      m.c.translate(120,88);
      m.c.rotate(-p*Math.PI/2);
      m.ball(25,14,9,black);
      m.c.restore();
      m.pulse(134,63,.72);
    }
  },
  "hare-and-hounds"(m) {
    m.slide([160,107],[209,107],[207,107],35,43,.05,.37,14,true);
    m.pulse(209,120,.35);
    m.slide([108,111],[160,111],[207,111],39,40,.48,.77,12,true);
    m.pulse(160,120,.74);
  },
  "fox-and-geese"(m) {
    m.slide([159,89],[159,113],[212,90],27,24,.04,.36,10,true);
    m.pulse(159,120,.33);
    m.slide([99,139],[105,115],[105,115],22,23,.43,.76,12,true);
    m.pulse(105,120,.73);
  },
  hnefatafl(m) {
    m.slide([160,186],[160,152],[160,152],17,17,.04,.36,11,true);
    m.pulse(160,152,.34);
    m.slide([197,119],[213,119],[213,119],16,15,.46,.77,10,true);
    m.pulse(213,119,.73);
  },
  "game-of-the-amazons"(m) {
    m.slide([125,203],[128,129],[128,129],17,25,.05,.38,8,true);
    m.pulse(128,136,.36);
    m.shot([128,136],[184,87],3,gold,13,.44,.69);
    if (m.t>.69) m.ball(184,87,7,black);
    m.pulse(184,87,.67);
  },
  "number-baseball"(m) {
    ["1","3","5"].forEach((d,i) => {
      m.pulse(47+Number(d)*20.5,180,.04+i*.13,12,mint);
      m.label(198+i*16,137,d,15,gold,.04+i*.13);
    });
    m.pulse(274,180,.51);
    m.label(260,137,"1S 1B",13,mint,.65);
  },
  "wall-race"(m) {
    m.slide([160,150],[140,150],[140,150],16,18,.05,.4,14,true);
    m.pulse(140,151,.37);
    const p = m.progress(.47,.78);
    if (p) {
      m.shape(128,139-arc(p)*20,38*p,6,"#653512");
      m.shape(128,137-arc(p)*20,38*p,4,"#ffe2ac");
    }
  },
  dominoes(m) {
    // A matching tile from the hand joins the chain.
    m.slide([151,211],[262,112],[118,211],14,30,.08,.71,17);
    m.pulse(262,112,.67,19);
  },
  alkkagi(m) {
    m.line([[160,185],[160,91]],"#fff8",2,.03,.31);
    m.slide([160,156],[174,119],[160,119],11,11,.27,.5,0,true);
    m.slide([180,110],[229,53],[175,102],10,10,.49,.79,0,true);
    m.pulse(174,119,.44);
  },
  carrom(m) {
    const p = m.progress(.05,.46);
    m.ball(155,184-p*55,6,white);
    m.pulse(155,127,.43);
    m.slide([149,119],[84,54],[179,121],9,9,.45,.79,0,true);
    m.pulse(84,54,.76);
  },
  curling(m) {
    const p = 1-(1-phase(m.t,.02,.82))**2;
    m.copy([130,173],[160,173],24,18);
    m.copy([160,173],[160+Math.sin(Math.PI*p)*11,173-p*120],24,18,true,0,1-p*.65);
    m.pulse(160,53,.67,18);
  },
  "tile-rummy"(m) {
    // Complete a run in orange, leaving the empty wood of the rack visible.
    [198,214].forEach((x,i) => m.slide([x,191],[140+i*17,116],[290,191],16,22,.05+i*.12,.47+i*.12,17));
    const p=m.progress(.32,.73), x=174+arc(p)*37, y=116+(1-p)*75;
    if (p) {
      m.shape(x,y,15*p,21*p,"#fff8de");
      m.label(x,y-2,"10",9,"#d76409",.32);
      m.ball(x,y+6,1.5,"#d76409");
    }
    m.line([[132,131],[182,131]],gold,2,.71,.85);
  },
  "chinese-checkers"(m) {
    m.slide([167,182],[155,160],[155,160],11,10,.04,.35,20,true);
    m.pulse(155,160,.34);
    m.slide([147,68],[154,79],[154,79],10,10,.45,.76,15,true);
    m.pulse(154,79,.73);
  },
  ludo(m) {
    const p = m.progress(.06,.69);
    m.copy([123,185],[146,181],12,14,true);
    m.copy([146,181],[146,181-p*47-Math.abs(Math.sin(p*Math.PI*4))*10],12,14,true);
    m.pulse(146,134,.66);
  },
  "royal-game-of-ur"(m) {
    m.slide([161,160],[100,136],[186,150],18,15,.06,.42,25,true);
    m.pulse(100,136,.4);
    m.slide([164,82],[104,96],[191,82],17,15,.46,.77,19,true);
    m.pulse(104,96,.75);
  },
  backgammon(m) {
    m.slide([177,132],[125,145],[94,125],14,14,.03,.36,15,true);
    m.pulse(125,145,.34);
    m.slide([125,159],[72,101],[113,118],14,14,.46,.75,16,true);
    m.pulse(72,101,.72);
  },
  "pocket-ball"(m) {
    m.slide([95,118],[203,118],[124,118],10,10,.05,.42,0,true);
    m.pulse(204,118,.38,22);
    const shots: [Point,Point][] = [[[205,118],[179,90]],[[229,108],[257,77]],[[237,134],[274,169]],[[221,124],[191,155]]];
    shots.forEach(([a,b]) => m.slide(a,b,[177,122],9,9,.41,.81,0,true));
  },
  "indian-poker"(m) {
    const p = m.progress(.05,.68);
    for (let i=0;i<4;i++) {
      const k=Math.max(0, p*1.6-i*.2);
      if (!k) continue;
      const x=78+Math.min(1,k)*80, y=208-arc(Math.min(1,k))*32-i*3;
      m.shape(x,y,19,6,"#973f13",4);
      m.shape(x,y-1.8,19,5,gold,4);
    }
    m.pulse(158,201,.65,19);
  },
  "one-card"(m) {
    m.pulse(160,194,.04,18);
    m.slide([160,194],[181,118],[161,165],18,27,.17,.66,15,false,.06);
    m.pulse(181,118,.63,19,mint);
  },
  "old-maid"(m) {
    // Draw a face-down card, then reveal its face above the player's fan.
    m.pulse(89,104,.03,22);
    const p=m.progress(.08,.65), flip=Math.cos(m.progress(.48,.8)*Math.PI);
    m.c.save();
    m.c.translate(89+81*p,104+38*p-arc(p)*36);
    m.c.rotate(.51-.35*p);
    m.c.scale(Math.abs(flip),1);
    m.shape(0,0,26,42,white);
    if (flip>0) {
      m.shape(0,0,23,39,"#5d2439");
      m.shape(0,0,19,35,"#45162a");
      m.label(0,0,"✧",21,"#eeb973",0);
    } else {
      m.label(-6,-12,"8",10,red,.53);
      m.label(0,1,"♦",16,red,.53);
    }
    m.c.restore();
    m.pulse(169,141,.73,23);
  },
  "table-soccer"(m) {
    const path: Point[] = [[150,68],[207,104],[153,145],[84,121],[41,117]];
    for (let i=1;i<path.length;i++) {
      m.shot(path[i-1],path[i],3,white,0,.2*(i-1),.2*i);
      m.pulse(...path[i],.2*i-.02,8);
    }
  },
  "falling-blocks"(m) {
    m.copy([160,87],[160,57],29,29);
    const row = Math.floor(11*m.progress(.05,.69));
    m.copy([160,57],[160,57+14*row],29,29);
    m.line([[93,232],[229,232]],mint,9,.65,.82);
  },
  "2048"(m) {
    m.slide([213,117],[176,117],[177,117],33,30,.04,.38,0);
    m.slide([216,151],[176,151],[177,151],34,33,.04,.38,0);
    if (m.t>.38) m.copy([141,151],[141,117],33,32);
    m.pulse(141,117,.36,20);
    if (m.t>.62) m.copy([142,117],[213,89],30,28);
    m.pulse(213,89,.59,19);
  },
  "brick-breaker"(m) {
    m.copy([211,210],[227,210],9,9);
    m.shot([227,210],[163,56],4,white,0,0,.42);
    m.pulse(163,56,.37);
    if (m.t>.42) m.copy([163,100],[163,51],21,10);
    m.shot([163,56],[93,229],4,white,0,.42,.86);
    m.slide([160,235],[94,235],[111,235],45,9,.34,.78,0);
    m.shot([93,229],[118,159],4,white,0,.86,1);
  },
  "peg-solitaire"(m) {
    m.slide([106,116],[160,116],[160,120],23,23,.06,.53,28,true);
    if (m.t>.37) m.copy([160,120],[134,116],22,22,true);
    m.pulse(160,120,.49,19);
  },
  "marble-shot"(m) {
    m.slide([240,160],[186,160],[187,159],21,21,.04,.51,25,true);
    if (m.t>.31) m.copy([187,159],[214,160],21,21,true);
    m.pulse(186,160,.48,18);
  },
  "water-pouring"(m) {
    const p = m.progress(.08,.75);
    if (p>0 && p<1) m.line([[180,121],[202,107],[226,111],[240,140],[240,192-p*48]],"#57e5ff",3,.05,.19);
    m.shape(240,191-p*22,29,p*45,"#13b6eec4");
    m.shape(240,191-p*44,29*p,2,"#aaf7ff");
    m.shape(160,119+p*21,36,p*44,"#416473",0);
    m.shape(160,119+p*43,37,1.8,"#acfcff");
    if (p===1) {
      m.shape(160,204,46,18,"#091a29");
      m.shape(240,204,46,18,"#091a29");
      m.label(160,204,"4/12ℓ",11,mint,.75);
      m.label(240,204,"8/8ℓ",11,mint,.75);
    }
  },
  "river-crossing"(m) {
    m.slide([136,125],[185,125],[167,125],42,70,.05,.8,6,true);
    const p=m.progress(.05,.8);
    m.line([[110,125],[116+36*p,110]],"#ffffffb0",2,.08,.6);
    m.line([[110,125],[116+36*p,140]],"#ffffffb0",2,.08,.6);
    m.pulse(185,125,.75,22,white);
  },
  "tower-of-hanoi"(m) {
    const p=m.progress(.06,.75);
    m.copy([84,155],[85,146],44,17,true);
    m.copy([85,146],[85+p*75,146-arc(p)*75],45,17,true);
    m.pulse(160,146,.73,23);
  },
  "lights-on"(m) {
    // Flip the cross around the pressed switch.
    m.pulse(160,77,.07,24,mint);
    for (const [x,y] of [[160,77],[160,43],[160,112],[120,77],[200,77]] as Point[]) {
      const p = m.progress(.18,.54);
      if (!p) return;
      m.copy([160,(x===160 && y!==77)?77:112],[x,y],25,30,true,0,p);
      m.pulse(x,y,.46);
    }
  },
  "queens-on-the-board"(m) {
    m.copy([185,42],[98,177],22,44,true,0,m.progress(.08,.42));
    m.pulse(98,194,.37,17);
    m.line([[98,194],[231,65]],"#dd473fa8",2,.41,.8);
    m.line([[98,194],[98,60]],"#dd473fa8",2,.41,.8);
  },
  "knight-tour"(m) {
    m.slide([223,48],[160,75],[160,89],29,50,.06,.43,28,true);
    m.pulse(160,90,.39);
    m.place(222,145,4,"#4aba79",.52);
    m.place(93,145,4,"#4aba79",.64);
  },
  "turning-maze"(m) {
    const p=m.progress(.05,.65);
    m.copy([160,121],[160,121],210,209,true,p*Math.PI/2);
    m.pulse(151,57,.65,16,red);
  },
  "haunted-mirrors"(m) {
    m.line([[129,49],[129,95],[190,95],[190,149]],"#87ffca",3,.03,.54);
    m.copy([89,97],[190,145],29,39,true,0,m.progress(.54,.77));
    m.pulse(190,157,.67);
  },
  "building-puzzle"(m) {
    m.copy([159,85],[193,69],26,37,false,0,m.progress(.03,.3));
    m.pulse(193,69,.28,20,mint);
    m.copy([220,117],[160,143],27,26,false,0,m.progress(.45,.69));
    m.pulse(160,143,.65,19,mint);
  },
  "balance-quiz"(m) {
    m.slide([215,160],[222,82],[198,108],21,26,.05,.4,34,true);
    m.pulse(222,87,.37);
    m.slide([105,161],[238,82],[199,108],15,23,.44,.75,47,true);
    m.pulse(238,87,.71);
  },
  tents(m) {
    m.copy([78,45],[244,43],22,24,true,0,m.progress(.04,.37));
    m.pulse(244,43,.34);
    m.copy([129,142],[128,198],23,25,true,0,m.progress(.41,.72));
    m.pulse(128,198,.69);
  },
  "star-battle"(m) {
    m.copy([125,116],[207,162],28,26,true,0,m.progress(.05,.36));
    m.pulse(207,162,.32,17);
    m.copy([125,116],[57,196],30,28,true,0,m.progress(.46,.76));
    m.pulse(57,196,.69,18);
  },
  pipes(m) {
    const p=m.progress(.05,.49);
    m.copy([162,161],[162,161],39,37,true,p*Math.PI/2);
    m.line([[162,114],[162,161],[205,161],[205,116],[244,116]],mint,3,.49,.85);
  },
  hashi(m) {
    m.line([[85,105],[145,105]],white,4,.05,.31);
    m.line([[145,105],[145,56]],white,4,.34,.56);
    m.line([[85,105],[81,163],[76,222]],white,4,.57,.81);
  },
  "parking-escape"(m) {
    m.slide([193,71],[129,71],[95,71],60,29,.06,.38,0);
    m.slide([213,118],[213,85],[129,55],25,57,.44,.77,0);
    m.pulse(213,85,.7,18);
  },
  minesweeper(m) {
    // Flag the suspected mine, then reveal the next square.
    m.line([[193,132],[193,112]],black,2,.04,.23);
    m.line([[193,114],[205,116],[193,118]],red,5,.22,.44);
    m.pulse(192,116,.36);
    m.copy([112,84],[193,87],26,26,false,0,m.progress(.48,.72));
    m.pulse(193,87,.66);
  },
  "fruit-merge"(m) {
    const p = phase(m.t,.03,.64);
    m.copy([182,34],[166,32],19,19,true);
    m.copy([166,32],[166+14*p,32+149*p*p],19,19,true);
    if (p===1) m.copy([152,177],[180,186],23,24,true);
    m.pulse(180,186,.6,21);
  },
  "meat-grill"(m) {
    const p = m.progress(.03,.66);
    m.copy([47,64],[47,64],30,27);
    m.copy([47,64],[47+p*83,64+p*38-arc(p)*28],30,27,true,p*Math.PI/2);
    m.pulse(130,104,.63,17);
    for(let i=0; i<3; i++) {
      const y=86-i*3;
      m.line([[128+5*i,y],[126+5*i,y-10],[130+5*i,y-21]],"#fff9",1.8,.59,.85);
    }
  },
  snake(m) {
    m.copy([127,104],[160,100],14,42);
    const p=m.progress(.02,.82);
    const path: Point[] = [[160,86],[160,125],[145,125],[145,154]];
    m.line(path,"#288732",7.5,.02,.82);
    const i=Math.min(2,Math.floor(p*3));
    const a=path[i], b=path[i+1];
    m.copy([160,110],[mix(a[0],b[0],3*p-i),mix(a[1],b[1],3*p-i)],14,14,true);
    m.pulse(145,154,.74,14);
  },
  "whack-a-mole"(m) {
    m.copy([160,116],[135,149],29,27,true,0,m.progress(.02,.36));
    const p=m.progress(.32,.59);
    m.line([[209,162],[162-26*p,80+57*p]],"#804d29",5,0,.1);
    m.shape(162-26*p,80+57*p,35,20,"#cf3530",6);
    m.shape(162-26*p,77+57*p,31,4,"#fa9568",2);
    if (p===1) m.copy([134,150],[135,149],29,27,true);
    m.pulse(135,146,.54,23);
    m.label(143,118,"+1",14,white,.62);
  },
  "claw-machine"(m) {
    const p=m.progress(.03,.28), q=m.progress(.25,.52)-m.progress(.55,.82);
    m.line([[100+60*p,59],[100+60*p,76+q*36]],"#ebfaff",1.6,.01,.06);
    m.slide([100,89],[160,89],[130,88],23,36,.03,.28,0,true);
    if (p===1) {
      m.copy([130,88],[160,89],23,36);
      m.copy([100,89],[160,89+q*36],23,36,true);
      if (m.t>.52) m.copy([157,148],[160,114+q*35],32,35,true);
    }
    m.pulse(160,149,.48,18);
  },
  "tic-tac-toe"(m) {
    m.copy([107,73],[160,73],42,35,true,0,m.progress(.04,.28));
    m.pulse(160,73,.23,23);
    m.copy([161,118],[215,165],43,38,true,0,m.progress(.37,.62));
    m.pulse(215,165,.57,23);
  },
  "air-hockey"(m) {
    m.copy([190,136],[168,137],13,13,true);
    m.slide([147,132],[159,129],[107,126],23,22,.01,.16,0,true);
    m.shot([168,137],[231,120],6,gold,0,0,.32);
    m.pulse(231,120,.29,14,blue);
    m.shot([231,120],[148,75],6,gold,0,.32,.55);
    m.shot([148,75],[40,127],6,gold,0,.55,.85);
    m.pulse(40,127,.82,19);
  },
  basketball(m) {
    const p=phase(m.t,.04,.65);
    m.copy([135,148],[145,145],14,14,true);
    const y=145-52*p-arc(p)*54 + m.progress(.65,.84)*56;
    m.copy([145,145],[145+15*p,y],13,13,true,p*Math.PI*3,1-p*.44);
    if (p>.9) m.copy([160,96],[160,96],24,4);
    m.pulse(160,94,.62,18);
    m.label(186,73,"+2",14,gold,.69);
  },
  go(m) {
    m.place(153,122,4.5,black,.03);
    m.place(159,129,4.4,white,.28);
    m.place(166,122,4.4,black,.58);
  },
  "sliding-puzzle"(m) {
    m.slide([185,188],[236,188],[236,188],49,46,.06,.35,0);
    m.slide([183,137],[185,188],[236,188],47,45,.39,.75,0);
    m.pulse(184,136,.72,22);
  },
  darts(m) {
    const p=phase(m.t,.03,.68);
    const x = 211-p*113, y = 218-p*95-arc(p)*47;
    const tail: Point = [x+32-p*19,y+23-42*p];
    m.line([[x,y],tail],white,2,.02,.09);
    m.line([tail,[tail[0]+4,tail[1]-7]],red,6,.06,.13);
    m.pulse(98,123,.63,25);
  },
  "table-tennis"(m) {
    m.shot([178,99],[148,161],4,white,19,0,.26);
    m.shot([148,161],[173,179],5,white,19,.26,.48);
    m.pulse(173,179,.44);
    m.shot([173,179],[132,123],4,white,56,.48,.83);
    m.pulse(132,123,.79);
  },
  klondike(m) {
    m.slide([34,62],[39,106],[58,108],23,34,.04,.48,18);
    if (m.t>.32) m.copy([101,71],[39,106],24,32,false,0,m.progress(.33,.58));
    m.pulse(39,106,.54,20);
  },
  freecell(m) {
    m.slide([106,124],[42,56],[103,166],27,39,.06,.42);
    m.pulse(42,56,.36,19);
    m.slide([248,112],[13,56],[119,169],26,37,.46,.78);
    m.pulse(13,56,.74,19);
  },
  bowling(m) {
    const p=1-(1-phase(m.t,.04,.73))**2;
    m.copy([189,177],[190,218],24,24,true);
    m.copy([190,218],[190-30*p,218-125*p],24,24,true,p*10,1-.85*p);
    if (m.t>.68) {
      const q=m.progress(.68,.83);
      m.shape(160,93,20,9,"#382b25");
      for (let i=-3; i<=3; i++) {
        m.shape(160+i*(2+q*4),93-arc(q)*Math.abs(i)*3,3,7-5*q,white);
      }
      m.pulse(160,94,.68,23);
    }
  },
  "frog-hop"(m) {
    m.slide([74,115],[118,115],[118,115],30,28,.05,.38,34,true);
    m.pulse(118,115,.34);
    m.slide([161,115],[74,115],[118,115],30,28,.42,.77,40,true);
    m.pulse(74,115,.73);
  },
  nim(m) {
    for (let i=0; i<2; i++) {
      const p=m.progress(.06+i*.28,.45+i*.28);
      m.copy([116,165],[119+42*i,169-arc(p)*39],41,41,true,0,p);
      m.pulse(119+42*i,169,.37+i*.28,22);
    }
  },
  "carom-billiards"(m) {
    m.slide([99,131],[155,118],[127,133],9,10,.03,.37,0,true);
    m.pulse(155,118,.34);
    m.slide([160,118],[214,118],[127,133],9,10,.35,.62,0,true);
    m.pulse(214,118,.6);
    m.slide([219,118],[248,91],[127,133],9,10,.61,.83,0,true);
  },
  "laser-chess"(m) {
    const points: Point[]=[[76,54],[117,54],[111,153]];
    m.line(points,"#ff3030a8",7,.04,.65);
    m.line(points,"#fff8df",2,.05,.66);
    m.pulse(111,153,.59,23,red);
  },
  archery(m) {
    const p = m.progress(.04,.74);
    const x=91+p*69,y=211-p*73-arc(p)*44;
    m.line([[x-47+40*p,y+37-29*p],[x,y]],"#371c13",3-p*2,.03,.1);
    m.line([[x-46+40*p,y+36-29*p],[x-35+31*p,y+26-21*p]],red,6-p*4,.03,.12);
    m.pulse(160,138,.65,24);
  },
  "number-code"(m) {
    m.pulse(160,118,.04,17);
    m.copy([159,190],[160,118],19,22,false,0,m.progress(.2,.5));
    m.pulse(160,118,.51,19,mint);
    m.label(160,85,"7",16,white,.52);
  },
  "continent-conquest"(m) {
    m.pulse(197,126,.02,20,red);
    m.line([[197,126],[201,113],[212,92]],red,4,.14,.55);
    m.shot([197,126],[212,92],5,red,14,.14,.55);
    m.pulse(212,92,.5,20);
    m.place(212,92,6,red,.55);
  },
  "tactical-battle"(m) {
    m.line([[133,168],[149,151],[164,137]],"#54b7ef99",9,.02,.26);
    m.slide([133,160],[164,127],[177,155],17,24,.19,.58,8,true);
    m.shot([164,127],[192,83],3,gold,15,.6,.78);
    m.pulse(192,83,.73,19,red);
  },
  "laser-reflection"(m) {
    const points: Point[]=[[226,118],[78,118],[85,32]];
    m.line(points,"#ff4141a6",8,.01,.7);
    m.line(points,"#fff5eb",2,.04,.72);
    m.pulse(85,32,.65,19);
  },
  "mini-golf"(m) {
    const p=1-(1-phase(m.t,.03,.79))**2;
    m.copy([149,177],[160,177],12,13,true);
    m.ball(160+arc(p)*7,178-p*141,5-4*p,red);
    m.pulse(160,37,.7,19);
  },
  "train-tracks"(m) {
    // A little locomotive follows the bends of the photographed track.
    const path: Point[]=[[44,151],[78,151],[96,179],[119,174],[126,124],[151,119],[165,94],[187,103],
      [188,143],[164,153],[155,168],[166,180],[211,181],[227,151],[246,153],[260,178],[260,212]];
    const k=phase(m.t,.01,.87)*(path.length-1), i=Math.min(path.length-2,Math.floor(k));
    const a=path[i], b=path[i+1], x=mix(a[0],b[0],k-i), y=mix(a[1],b[1],k-i);
    m.shape(x,y,18,12,red);
    m.shape(x,y-3,10,6,white);
    m.pulse(260,212,.78);
  },
  "glide-cube"(m) {
    m.line([[160,82],[160,199]],"#47bdd3aa",8,.03,.4);
    m.slide([160,82],[160,199],[160,104],16,16,.21,.74,0,true);
    m.pulse(160,199,.67,18);
  },
  "hex-conquest"(m) {
    const cells: Point[]=[[87,107],[98,123],[117,123],[127,139],[146,139]];
    m.line(cells,"#87d4ffbb",7,.03,.54);
    m.slide([87,107],[146,139],[78,123],16,15,.21,.64,9,true);
    m.pulse(146,139,.58,19,blue);
  },
  "trap-the-cat"(m) {
    m.copy([107,133],[161,93],23,19,true,0,m.progress(.05,.31));
    m.slide([176,68],[193,83],[194,67],20,21,.35,.69,19,true);
    m.pulse(193,83,.62);
  },
  "bulb-link"(m) {
    m.line([[194,169],[233,169],[233,205]],"#cc893b",3,.03,.58);
    m.copy([195,169],[233,204],21,25,true,0,m.progress(.53,.7));
    m.pulse(233,204,.62,19);
  },
  "telescope-push"(m) {
    const p=m.progress(.06,.69);
    m.copy([141,155],[142,191],18,17,true);
    m.shape(142,202-44*p,9,88*p,"#a07022");
    m.shape(141,202-44*p,3,88*p,"#f1c557");
    m.ball(142,191-88*p,8,white);
    m.pulse(142,103,.65,16);
  },
  "light-cable"(m) {
    m.line([[65,64],[133,69],[171,96],[202,125],[188,169]],"#ffe498",4,.03,.66);
    m.copy([133,69],[188,169],16,21,true,0,m.progress(.55,.7));
    m.pulse(188,169,.63,19);
  },
  tuho(m) {
    const p=phase(m.t,.04,.71);
    const x=92+59*p, y=218-71*p-arc(p)*110;
    const tail: Point=[x-30+22*p,y+39-66*p];
    m.line([[x,y],tail],"#c88232",3-p,.02,.09);
    m.line([tail,[tail[0]-3,tail[1]+6-11*p]],red,5-p*2,.02,.13);
    m.pulse(151,147,.67,15);
  },
  shooting(m) {
    const p=m.progress(.02,.55), x=160-16*p, y=144-42*p;
    m.line([[x-10,y],[x+10,y]],white,1,.03,.15);
    m.line([[x,y-10],[x,y+10]],white,1,.03,.15);
    m.line([[128,177],[144,102]],"#ffde97",2,.54,.59);
    m.pulse(144,102,.55,17,red);
    m.label(144,81,"+10",14,white,.61);
  },
  "mahjong-solitaire"(m) {
    m.pulse(71,196,.02,16);
    m.pulse(251,196,.24,16);
    m.slide([71,196],[141,130],[69,129],16,23,.35,.73,26);
    m.slide([251,196],[158,130],[251,129],16,23,.35,.73,26);
    m.pulse(149,130,.67,23,mint);
  },
  "marble-push"(m) {
    for (let i=0; i<3; i++) m.slide([143+i*17,134],[135+i*17,121],[135+i*17,121],15,14,.06,.42,0,true);
    m.pulse(152,121,.37,19);
    for (let i=0; i<3; i++) m.slide([144+i*16,91],[151+i*16,102],[151+i*16,102],15,14,.47,.79,0,true);
    m.pulse(167,102,.74,17);
  },
  "slot-car"(m) {
    for (let i=0;i<2;i++) {
      const a=(m.t+i*.42)*Math.PI*2;
      const x=160+Math.sin(a)*(129+i*5), y=121+Math.sin(a*2)*(38+i*5);
      m.c.save();
      m.c.translate(x,y);
      m.c.rotate(Math.atan2(80*Math.cos(a*2),130*Math.cos(a)));
      m.shape(0,0,15,7,i?blue:red);
      m.shape(1,0,6,5,black);
      m.shape(6,0,2,5,white);
      m.c.restore();
    }
  },
  badminton(m) {
    const p=phase(m.t,.04,.82);
    const x=142+p*87, y=198-arc(p)*143+p*13;
    m.c.save();
    m.c.translate(x,y);
    m.c.rotate(Math.atan2(555*(2*p-1),87));
    m.line([[-13,-6],[0,0],[-13,6],[-13,-6]],white,3,.01,.05);
    m.ball(1,0,3.4,gold);
    m.c.restore();
    m.pulse(229,211,.75,17);
  },
  soccer(m) {
    m.slide([146,119],[154,120],[129,120],12,12,.01,.16,0,true);
    m.slide([160,120],[281,111],[177,120],8,8,.14,.72,0,true);
    m.slide([215,119],[206,125],[220,120],11,11,.21,.43,0,true);
    m.pulse(281,111,.63,19);
  },
  "gravity-soccer"(m) {
    m.slide([95,159],[146,159],[116,157],18,18,.02,.29,0,true);
    m.slide([160,161],[287,139],[177,160],13,13,.24,.76,56,true,8);
    m.pulse(287,139,.69,19);
  },
  fishing(m) {
    const p=m.progress(.02,.77);
    m.line([[278,7],[181+39*p,120-59*p]],"#ffffff89",1,.01,.06);
    m.slide([181,141],[220,82],[154,140],18,42,.02,.77,16,true,.4);
    m.pulse(181,147,.07,22,"#c6edff");
    m.pulse(181,147,.19,26,"#c6edff");
  },
  hula(m) {
    // Draw from the stock and discard one card face up.
    m.copy([144,117],[144+90*m.progress(.05,.46),117+84*m.progress(.05,.46)],16,21,false,.15);
    m.slide([216,202],[176,118],[193,174],17,25,.42,.79,22,false,-.11);
    m.pulse(176,118,.74,18);
  },
  "valet-parking"(m) {
    m.slide([145,105],[187,77],[104,109],32,18,.07,.74,-10,true,-1.37);
    m.pulse(187,77,.65,23,mint);
  },
  "gold-raid"(m) {
    const p=m.progress(.08,.69);
    for(let i=0;i<3;i++) {
      const k=Math.max(0,p*1.6-i*.3);
      if(k>0 && k<1) m.ball(186+23*i-(53+23*i)*k,121-arc(k)*44,5,gold);
    }
    m.pulse(134,123,.6,23);
    m.label(134,81,"+3",14,gold,.67);
  },
  territory(m) {
    const path: Point[]=[[145,118],[97,118],[97,52],[207,52]];
    m.line(path,"#f5a2a1",10,.03,.74);
    m.line(path,red,2,.03,.74);
    m.pulse(207,52,.66,20,red);
  },
  "russian-roulette"(m) {
    m.pulse(178,121,.05,23);
    m.line([[160,133],[190,143],[208,113],[176,88],[133,93],[115,131]],"#ffde8bbc",2,.1,.62);
    m.pulse(75,101,.55,24);
    m.label(76,66,"!",17,gold,.59);
  },
  "archer-duel"(m) {
    const p=phase(m.t,.04,.75);
    const x=89+194*p, y=116-18*p-arc(p)*79;
    m.line([[x-18,y+26-48*p],[x,y]],"#443119",2,.01,.07);
    m.ball(x,y,2.5,gold);
    m.pulse(283,98,.69,20);
  },
};

export function drawMove(id: string, ctx: CanvasRenderingContext2D, image: HTMLImageElement, time: number) {
  demos[id]?.(new Move(ctx, image, time));
}
