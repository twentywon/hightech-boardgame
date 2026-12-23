import "./modern.css";

// One illustration is in the DOM at a time. Symbols share the same light
// direction across the table, its moving pieces and the title's emblem.
const draw = (count: number, fn: (i: number) => string) => Array.from({ length: count }, (_, i) => fn(i)).join("");
const at = (x: number, y: number, art: string, extra = "") => `<g transform="translate(${x} ${y}) ${extra}">${art}</g>`;
const use = (id: string, x = 0, y = 0, scale = 1) => at(x, y, `<use href="#mo-${id}"/>`, `scale(${scale})`);
const motion = (name: string, art: string, delay = 0) =>
  `<g class="mo-${name}" style="animation-delay:${delay}ms">${art}</g>`;
const poly = (n: number, radius: number, angle = 0) => draw(n, i => {
  const a = (i / n + angle / 360) * Math.PI * 2;
  return `${(radius * Math.cos(a)).toFixed(1)},${(radius * Math.sin(a)).toFixed(1)} `;
});
const gradient = (id: string, colors: string[], radial = false) => {
  const tag = radial ? "radialGradient" : "linearGradient";
  return `<${tag} id="mo-${id}" ${radial ? 'cx=".31" cy=".19" r=".86"' : 'x2=".22" y2="1"'}>${
    colors.map((fill,i)=>`<stop offset="${i / (colors.length - 1)}" stop-color="${fill}"/>`).join("")
  }</${tag}>`;
};
const stoneColors = {
  black: ["#8ca0b1", "#293540", "#141a25", "#05080e"],
  white: ["#fff", "#fffff7", "#f1e7da", "#aea79b"],
  red: ["#ffa581", "#f5473d", "#ca1834", "#7e0725"],
  blue: ["#b4f8ff", "#239fff", "#1956be", "#062c72"],
  amber: ["#fff5be", "#ffd658", "#f18919", "#9a3510"],
};

function materials() {
  return gradient("cream", ["#fff", "#fff6d7", "#ffda96"]) +
    gradient("brass", ["#ffda82", "#fff2ae", "#c5782c", "#ffcc6b", "#ffedae"]) +
    gradient("board", ["#ffe9ad", "#e9a051", "#ffce78", "#c57937"]) +
    gradient("rail", ["#d07c43", "#72331f", "#944521", "#3d180f"]) +
    gradient("slate", ["#536581", "#2c3651", "#0a1425"]) +
    Object.entries(stoneColors).map(([name, colors]) => gradient(name+"-fill", colors, true)+
    `<g id="mo-${name}">
      <ellipse cx="3" cy="6" rx="24" ry="23" fill="#100c1a" opacity=".32"/>
      <circle cy="1" r="22" fill="${colors[3]}"/>
      <circle cy="-3" r="22" fill="url(#mo-${name}-fill)" stroke="${colors[3]}" stroke-width="1"/>
      <ellipse cx="-7" cy="-17" rx="8" ry="3.5" transform="rotate(-31 -7 -17)" fill="white" opacity=".74"/>
      <path d="M-9 12Q6 20 16 6Q9 21 -9 12" fill="#fff" opacity=".38"/>
    </g>`).join("") +
    `<path id="mo-star" d="M0-28Q3-3 22 0Q3 3 0 28Q-3 3 -22 0Q-3-3 0-28" fill="#fff8bd"/>`;
}

function flash(x: number, y: number, delay: number) {
  return at(x, y, motion("flash", `<circle r="18" fill="#fff7b8"/>${draw(9, i =>
    `<path transform="rotate(${40*i})" d="M0 -${i%2 ? 74 : 52}L7 -17L0 -5L-6 -20Z" fill="#ffdc69"/>`)}`, delay));
}

function illustration(title: string, art: string, emblem: string) {
  const lines = title.split("|");
  const scale = Math.min(144, 474 / Math.max(...lines.map(s => s.replaceAll(" ", "").length + (s.split(" ").length-1)*.33)));
  const key = title.replace(/[ |]/g,"");
  const word = lines.map((line, i) => `<text y="${.33*scale+(i-(lines.length-1)/2)*scale*1.16}">${line}</text>`).join("");
  const height = scale * lines.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600" class="mo-scene">
    <defs>${materials()}<radialGradient id="mo-shadow"><stop stop-color="#020812" stop-opacity=".72"/>
      <stop offset="1" stop-color="#020812" stop-opacity="0"/></radialGradient>
      <g id="mo-word-${key}" font-size="${scale}" letter-spacing="${-scale*.055}" font-weight="900" text-anchor="middle">${word}</g>
    </defs>
    <ellipse cx="346" cy="497" rx="323" ry="94" fill="url(#mo-shadow)"/>
    ${at(337,292,motion("table",art))}
    ${at(925,344,motion("type",`<g stroke-linejoin="round">
      <use href="#mo-word-${key}" fill="#1d1023" y="10" stroke="#100916" stroke-width="6"/>
      <use href="#mo-word-${key}" fill="#b17134" y="6" stroke="#b17134" stroke-width="3"/>
      <use href="#mo-word-${key}" fill="url(#mo-cream)" stroke="#fff2bf" stroke-width="1.2"/></g>
      ${at(0,-height*.5-77,`<path d="M-226 0L-104 -3L-85 0L-104 3ZM226 0L104 -3L85 0L104 3Z" fill="url(#mo-brass)"/>
        ${motion("badge",emblem,230)}${at(61,-31,motion("spark",use("star"),930))}`)}
      ${at(0,height*.5+47,motion("trim",`<path fill="url(#mo-brass)" d="M0 -10L15 0L0 10L-15 0ZM-193 0L-37 -3L-22 0L-37 3ZM193 0L37 -3L22 0L37 3Z"/>`,425))}`,125))}
  </svg>`;
}

function board(size: number, face = "board") {
  const top = -size / 2;
  return `<g fill="url(#mo-rail)">
    <rect x="${top-16}" y="${top+7}" width="${size+32}" height="${size+32}" rx="15" stroke="#321612" stroke-width="6"/>
    <rect x="${top-16}" y="${top-16}" width="${size+32}" height="${size+32}" rx="15" stroke="url(#mo-brass)" stroke-width="4"/>
    <rect x="${top}" y="${top}" width="${size}" height="${size}" fill="url(#mo-${face})" stroke="#54291b" stroke-width="5"/>
  </g>`;
}

function grid(size: number, spaces: number, stroke = "#61341c", width = 2) {
  const edge = size / 2;
  const lines = draw(spaces + 1, i => {
    const p = i * size / spaces - edge;
    return `M${-edge} ${p}h${size}M${p} ${-edge}v${size}`;
  });
  return `<path stroke="${stroke}" stroke-width="${width}" fill="none" d="${lines}"/>`;
}

function alkkagi() {
  const stones = [["white",-172,-131],["white",-25,-150],["white",188,-65],["black",1,158],["black",148,109],["black",-172,14]] as const;
  return illustration("알까기", `<g transform="scale(1 .79) rotate(-11)">
    ${board(478)}${grid(424,12,"#693923",1.7)}
    ${stones.map(([id,x,y])=>use(id,x,y,1.53)).join("")}
    <g transform="rotate(-32)">
      ${motion("shot",use("black",0,0,1.56),445)}
      ${motion("flick",use("white",72,0,1.56),692)}
      ${flash(36,0,665)}
    </g></g>`,use("black",-31,8,1.5)+use("white",28,-1,1.5));
}

function carrom() {
  const striker = `<circle r="32" cy="6" fill="#10457e"/><circle r="32" fill="#2895c4" stroke="#11355d" stroke-width="3"/>
    <circle r="25" fill="#08345b" stroke="#b1fff6" stroke-width="3"/><polygon points="${poly(6,19,30)}" fill="url(#mo-brass)"/>
    <circle r="9" fill="#07396b"/>`;
  return illustration("카롬", `<g transform="scale(1 .84) rotate(9)">
    ${board(478,"cream")}
    <circle r="71" fill="none" stroke="#6d231b" stroke-width="4"/><circle r="63" fill="none" stroke="#6d231b" stroke-width="1.5"/>
    ${draw(4,i=>`<g transform="rotate(${i*90})">
      <circle cx="-212" cy="-212" r="25" fill="#170e17" stroke="#855033" stroke-width="6"/>
      <rect x="-156" y="-184" width="312" height="29" rx="14" fill="none" stroke="#40251b" stroke-width="3"/>
      <circle cx="-141" cy="-170" r="12" fill="#ac192a"/><circle cx="141" cy="-170" r="12" fill="#ac192a"/>
      <path d="M-76 -76L-175 -175M-157 -174L-175 -175L-175 -157" stroke="#6b3829" stroke-width="3" fill="none"/>
    </g>`)}
    ${use("red",0,0,.93)}${use("white",-81,-115,.92)}${use("black",-102,48,.92)}${use("white",-58,108,.95)}${use("white",181,90,.94)}
    ${motion("strike",at(78,10,striker),360)}${at(212,-212,motion("pocket",use("black",0,0,.93),713))}
    ${flash(95,-17,691)}
  </g>`,at(0,0,striker,"scale(1.38)"));
}

function tile(label: string, tint: string, dark = false) {
  return `<rect x="-41" y="-44" width="82" height="113" rx="11" fill="#120d20" opacity=".35"/>
    <rect x="-41" y="-53" width="82" height="116" rx="11" fill="${dark ? "#070e19" : "#bb8b59"}"/>
    <rect x="-41" y="-56" width="82" height="111" rx="11" fill="url(#mo-${dark ? "slate" : "cream"})" stroke="${dark ? "#748392" : "#fff9ce"}" stroke-width="2.5"/>
    <text y="17" font-weight="900" font-size="57" fill="${tint}" text-anchor="middle">${label}</text>
    <rect x="-12" y="32" width="24" height="5" rx="2.5" fill="${tint}" opacity=".8"/>`;
}

function rummy() {
  const colors = ["#13438b","#cb282e","#171b28","#e78e11"];
  const row = (n: number, number: (i:number)=>number, tint: (i:number)=>string, delay: number) =>
    draw(n,i => at((i-(n-1)/2)*88,0,motion("deal",tile(String(number(i)),tint(i)),delay+i*95)));
  return illustration("루미큐브",
    at(-112,-167,row(3,i=>9+i,()=>colors[0],40),"rotate(-9) scale(1.13)")+
    at(66,-14,row(4,()=>8,i=>colors[i],310),"rotate(2) scale(1.12)")+
    at(-39,172,`<rect x="-247" y="-79" width="494" height="180" rx="19" fill="url(#mo-rail)"/>
      ${row(5,i=>3+i,()=>colors[1],670)}<rect x="-254" y="44" width="508" height="29" rx="8" fill="url(#mo-board)" stroke="#632b17" stroke-width="3"/>`,"rotate(-3) scale(1.04)")+
    at(224,64,motion("spark",use("star",0,0,1.55),1300)),
    at(-26,0,tile("7",colors[1]),"rotate(-18) scale(.76)")+at(30,4,tile("7",colors[0]),"rotate(17) scale(.76)"));
}

function chineseCheckers() {
  const pitch = 45, step = pitch*Math.sqrt(3)/2;
  const point = (q: number, row: number, art: string) => at((q+row/2)*pitch,row*step,art);
  const holes = draw(17, j=>draw(17, i=>{
    const q = i-8, r = j-8, s = -q-r;
    if (Math.max(q,r,s) > 4 && Math.min(q,r,s) < -4) return "";
    return point(q,r,'<circle cy="2" r="15" fill="#ffe8ad"/><circle r="14" fill="url(#mo-rail)"/>');
  }));
  const stones = draw(3,j=>draw(j+1,i=>point(i-4,8-j,use("red",0,0,.94))+point(i+4-j,j-8,use("blue",0,0,.94))));
  const star = draw(12, i=>{
    const a = (i-3)*Math.PI/6, radius = i%2 ? 213 : 357;
    return `${Math.round(radius*Math.cos(a))},${Math.round(radius*Math.sin(a))} `;
  });
  return illustration("차이니즈|체커",`<g transform="scale(.965 .738) rotate(-6)">
    <g stroke-linejoin="round">
      <polygon points="${star}" transform="translate(0 24)" fill="#611d17" stroke="#411810" stroke-width="16"/>
      <polygon points="${star}" fill="url(#mo-board)" stroke="#8c291d" stroke-width="15"/>
      <polygon points="${star}" fill="none" stroke="url(#mo-brass)" stroke-width="5"/>
      <path d="M0-340L-79-202H79Z" fill="#235597"/>
      <path d="M0 340L-79 202H79Z" fill="#c33b24"/>
    </g>
    ${holes}${stones}
    ${point(-4,5,use("red"))}${point(-1,5,use("red"))}${point(-2,3,use("red"))}
    ${point(2,-5,use("blue"))}${point(4,-5,use("blue"))}${point(0,-2,use("blue"))}${point(-1,1,use("blue"))}
    <g stroke="#ffe995" fill="none" stroke-width="4"><circle cy="156" r="21"/><circle cx="-45" cy="78" r="21"/><circle r="21"/></g>
    ${motion("hop",use("red"),458)}
    ${at(0,0,motion("spark",use("star",0,0,1.55),1300))}
  </g>`,use("red",-32,3,1.53)+use("blue",32,3,1.53));
}

function ticTacToe() {
  const cross = `<path d="M-41 -41L41 41M41 -41L-41 41" pathLength="1"/>`;
  const ring = `<circle r="50" pathLength="1"/>`;
  const play = (x:number, y:number, o:boolean, delay:number) => {
    const shape = o ? ring : cross;
    return at(x,y, motion("draw",`<g stroke="${o?"#ff6c63":"#2edeed"}">
      <g stroke-width="37" opacity=".23">${shape}</g><g stroke-width="24">${shape}</g>
      <g stroke-width="6" stroke="${o?"#ffdec3":"#cfffff"}">${shape}</g></g>`,delay));
  };
  return illustration("틱택토",`<g fill="none" stroke-linecap="round" transform="rotate(-8)">
    <rect x="-243" y="-230" width="486" height="486" rx="53" fill="#161638" stroke="#0d0b2a" stroke-width="10"/>
    <rect x="-243" y="-243" width="486" height="486" rx="53" fill="url(#mo-slate)" stroke="#858dfe" stroke-width="4"/>
    <path d="M-75 -214V214M75 -214V214M-214 -75H214M-214 75H214" stroke="#111429" stroke-width="14"/>
    <path d="M-75 -214V214M75 -214V214M-214 -75H214M-214 75H214" stroke="#9da9ff" stroke-width="5"/>
    ${play(-150,-150,false,85)}${play(150,-150,true,165)}${play(0,0,false,305)}
    ${play(-150,0,true,445)}${play(150,0,false,560)}${play(0,-150,true,695)}${play(150,150,false,830)}
    ${motion("draw",'<path d="M-209 -209L209 209" stroke="#ffdc75" stroke-width="10" pathLength="1"/>',1160)}
  </g>`,`<g fill="none" stroke-width="24" stroke-linecap="round" transform="scale(.64)">
    <g stroke="#47f4fc">${at(-62,0,cross)}</g><g stroke="#ff7964">${at(61,0,ring)}</g></g>`);
}

function go() {
  // Black fills the only remaining liberty on the right of the white pair.
  const rows = [".........", "..wb.....", ".wwb..bb.", ".w.bb.bw.", "..bww+.w.", "...bb..w.", ".ww..bb..", "..wb..b..", "........."];
  const stones = rows.map((row,r)=>[...row].map((id,q)=>{
    if(id===".") return "";
    const piece = use(id==="w"?"white":"black",0,0,1.1);
    const result = id==="+" ? motion("deal",piece,410) : r===4&&id==="w"&&q<5 ? motion("take",piece,840+85*(4-q)) : piece;
    return at((q-4)*54,(r-4)*54,result);
  }).join("")).join("");
  return illustration("바둑", `<g transform="scale(1 .8) rotate(-12)">
    ${board(486)}${grid(432,8)}
    <g fill="#4e2715"><circle r="6"/>${draw(4,i=>`<circle cx="108" cy="108" transform="rotate(${90*i})" r="6"/>`)}</g>
    ${stones}${at(54,0,motion("ring",'<circle r="27" stroke="#fff3c1" stroke-width="5" fill="none"/>',750))}
  </g>`,use("white",-35,6,1.65)+use("black",31,1,1.65));
}

function nim() {
  // The left end is open. A player slides the first three rings off in order.
  const hoop = (maple:boolean) => {
    const color = maple?"#91552b":"#3b180f", paint = maple?"board":"rail";
    return `<ellipse rx="27" ry="71" cx="10" fill="none" stroke="${color}" stroke-width="24"/>
      <ellipse rx="27" ry="71" cx="6" fill="none" stroke="url(#mo-${paint})" stroke-width="24"/>
      <ellipse rx="27" ry="71" fill="none" stroke="${color}" stroke-width="23"/>
      <ellipse rx="27" ry="71" fill="none" stroke="url(#mo-${paint})" stroke-width="20"/>
      <path d="M-31-38Q-22-90 8-76" fill="none" stroke="#fff0cb" opacity=".65" stroke-linecap="round" stroke-width="3"/>`;
  };
  return illustration("님 게임", `<g transform="rotate(-11)">
    <rect x="-256" y="-116" width="519" height="310" rx="23" fill="#3b180f"/>
    <rect x="-258" y="-136" width="518" height="301" rx="23" fill="url(#mo-board)" stroke="#a55325" stroke-width="7"/>
    <rect x="-226" y="-110" width="446" height="72" rx="15" fill="#992033" stroke="#702317" stroke-width="9"/>
    <rect x="-226" y="65" width="446" height="72" rx="15" fill="#174587" stroke="#764117" stroke-width="9"/>
    <rect x="212" y="-122" height="192" width="44" fill="url(#mo-rail)" rx="17"/>
    <rect x="-227" y="-28" width="447" height="32" rx="15" fill="url(#mo-brass)" stroke="#7b4320" stroke-width="3"/>
    ${draw(15,i=>{
      const h = hoop(Math.floor(i/5)%2===1);
      return at(180-i*25,-12,i<12?h:motion("slide",h,470+135*(14-i)));
    })}
    ${draw(3,i=>at(-182+60*i,94,motion("deal",hoop(true),825+135*i),"rotate(64) scale(.7 .42)"))}
  </g>`, at(-14,1,hoop(false),"rotate(-25) scale(.6)")+at(18,1,hoop(true),"rotate(-25) scale(.6)"));
}

function laserChess() {
  const mirror = `<rect x="-30" y="-28" width="60" height="61" rx="7" fill="#06224d" stroke="#4e8ffc" stroke-width="2"/>
    <path d="M-28 22L28 -34V22Z" fill="#186eda" stroke="#042764" stroke-width="4"/>
    <path d="M-28 27L28 -29V-42L-28 14Z" fill="#87e8ff" stroke="#edffff" stroke-width="3"/>`;
  const king = `<rect x="-30" y="-24" width="60" height="58" rx="6" fill="#820728" stroke="#ff5780" stroke-width="3"/>
    <path d="M-28 18L-35 -29L-14 -15L0 -43L14 -15L35 -29L28 18Z" fill="url(#mo-brass)" stroke="#fff69f" stroke-width="3"/>
    <rect x="-28" y="11" width="56" height="11" fill="url(#mo-brass)" rx="3"/>`;
  const lines = draw(11,i=>`M${-350+i*70} -280v560`)+draw(9,i=>`M-350 ${-280+i*70}h700`);
  const beam = `<path d="M-315 245V105H35V-105H245" pathLength="1"/>`;
  return illustration("레이저 체스", `<g transform="scale(.78 .72) rotate(-8)">
    <g transform="scale(1.25 1)">${board(568,"slate")}</g>
    <path fill="none" stroke="#8490dc" stroke-width="2" d="${lines}"/>
    ${at(-315,105,mirror,"rotate(180)")+at(35,105,mirror)+at(35,-105,motion("mirror",mirror,245),"rotate(180)")}
    ${at(245,-105,king)}
    ${draw(5,i=>at(175-i*70,i%2===0?175:-175,`<polygon points="${poly(6,29)}" fill="${i%2?"#922954":"#154583"}" stroke="${i%2?"#ff7873":"#51b7ff"}" stroke-width="4"/>`))}
    <rect x="-344" y="211" width="58" height="62" rx="6" fill="#154583" stroke="#70b6fc" stroke-width="4"/>
    <circle cx="-315" cy="241" r="15" fill="#8feaff"/>
    ${motion("beam",`<g stroke-linejoin="round" stroke-linecap="round" fill="none">
      <g opacity=".3" stroke="#58eeff" stroke-width="35">${beam}</g><g stroke="#1fe7ff" stroke-width="14">${beam}</g>
      <g stroke="#fff" stroke-width="5">${beam}</g></g>`,670)}${flash(245,-105,1280)}
  </g>`,at(0,0,king,"scale(1.3)"));
}

function numberCode() {
  const black = (n:string)=>tile(n,"#f6f5ef",true), white=(n:string)=>tile(n,"#183357");
  const glass = `<path d="M48 48L110 110" stroke="#301d1d" stroke-width="34" stroke-linecap="round"/>
    <path d="M48 48L110 110" stroke="url(#mo-brass)" stroke-width="25" stroke-linecap="round"/>
    <circle r="76" fill="#85edff" fill-opacity=".13" stroke="#492615" stroke-width="18"/>
    <circle r="76" fill="none" stroke="url(#mo-brass)" stroke-width="12"/>
    <path d="M-56 -22Q-40 -62 -5 -60" fill="none" stroke="white" stroke-width="9" stroke-linecap="round" opacity=".74"/>`;
  return illustration("다빈치 코드",`<g transform="rotate(-10) scale(1.14)">
    ${draw(5,i=>at((i-2)*94,-112,i%2?black("?"):white("?")))}
    ${at(-188,73,black("1"))+at(-94,73,white("3"))+at(94,73,white("8"))+at(188,73,black("9"))}
    ${at(0,73,motion("fold",black("?"),717)+motion("unfold",black("7"),916)+motion("lens",glass,202))}
  </g>`,at(-13,-9,glass,"scale(.48) rotate(-7)"));
}

function die(pips: number, red: boolean) {
  const pip = (x:number,y:number)=>`<circle cx="${x}" cy="${y}" r="9"/>`;
  return `<rect x="-61" y="-47" width="122" height="122" rx="21" fill="${red?"#740d29":"#aa8b6d"}"/>
    <rect x="-61" y="-61" width="122" height="122" rx="20" fill="url(#mo-${red?"red-fill":"cream"})" stroke="${red?"#ff7167":"#fff"}" stroke-width="3"/>
    <g fill="${red?"#fff9df":"#1b2536"}">${pip(-34,-34)+pip(34,34)+pip(34,-34)+pip(-34,34)+(pips === 6 ? pip(-34,0)+pip(34,0) : pip(0,0))}</g>`;
}

function flag(red: boolean) {
  return `<ellipse rx="19" ry="10" fill="#251a11" opacity=".35"/><path d="M0 0V-77" stroke="#43210b" stroke-width="7"/>
    <path d="M0 0V-77" stroke="#ffecad" stroke-width="3"/>
    <path d="M0 -75Q16 -82 29 -75T62 -75L58 -37Q45 -32 29 -39T0 -39Z" stroke="#ffedb5" stroke-width="2" fill="url(#mo-${red?"red":"blue"}-fill)"/>
    <path d="M26-66L35-57L26-48L17-57Z" fill="white"/><circle cy="-81" r="6" fill="url(#mo-brass)"/>`;
}

function continent() {
  return illustration("주사위 대륙|쟁탈전",`<g transform="rotate(-9)">
    <rect x="-285" y="-202" width="570" height="345" rx="10" fill="#974b29" stroke="url(#mo-rail)" stroke-width="8"/>
    <rect x="-285" y="-218" width="570" height="342" rx="10" fill="#246675" stroke="url(#mo-cream)" stroke-width="13"/>
    <g stroke="#ffedb3" stroke-width="1" fill="none" opacity=".38">
      ${draw(7,i=>`<ellipse rx="${45+i*38}" ry="164" cy="-47"/>`)}
      ${draw(7,i=>`<path d="M-278 ${-184+i*46}h556"/>`)}
    </g>
    <g stroke="#fff0b3" stroke-width="3" fill="url(#mo-board)" stroke-linejoin="round">
      <path d="M-266-153L-230-165L-224-155L-196-174L-151-152L-119-165L-69-119L-104-104L-122-74L-147-77L-155-56L-126-35L-160-43L-200-115L-229-140L-265-132Z"/>
      <path d="M-143-42L-114-50L-62-22L-85 23L-102 29L-121 86L-133 30L-153-5Z"/>
      <path d="M-115-180L-45-193L-75-145Z"/>
      <path d="M-23-103L8-149L54-141L92-164L131-150L178-162L252-131L202-114L215-92L179-75L158-34L143-62L105-36L83-79L59-54L44-90L-6-83Z"/>
      <path d="M-7-83L36-85L64-51L82-47L61-11L58 17L33 57L15-5L-20-16L-32-49Z"/>
      <path d="M171 12L207-3L216 11L227-1L248 31L220 60L200 40L168 47Z"/>
    </g>
    <path d="M-204-108L-145-117L-122-74M-9-79L24-50L54-62M29-17L71-32M131-146L109-95L177-98L179-75M-143-11L-98-24L-85 12"
      stroke="#ae6127" fill="none" stroke-width="3"/>
    ${at(-157,-93,flag(false))}${at(28,-35,flag(true))}${at(158,-108,flag(true))}
    ${motion("beam",'<path d="M-141 -84Q-98 -195 16 -53" fill="none" stroke="#fff4a8" stroke-width="6" pathLength="1"/>',490)}
    ${at(-66,111,motion("roll",die(6,true),300),"rotate(-11) scale(1.26)")}
    ${at(93,153,motion("roll",die(5,false),455),"rotate(29) scale(1.26)")}
  </g>`,at(-29,-2,die(6,true),"rotate(-22) scale(.54)")+at(35,8,die(5,false),"rotate(21) scale(.54)"));
}

function knight(red: boolean) {
  const paint = `url(#mo-${red?"red":"blue"}-fill)`;
  return `<ellipse cy="0" rx="46" ry="21" fill="#0c1226" opacity=".47"/>
    <path d="M-25-37L-24 -6M20-39L19-5" stroke="#1c1724" stroke-width="22" stroke-linecap="round"/>
    <path d="M-46-80Q-24-95 26-86L40-56L35-22Q-5-10-43-24L-28-56Z" fill="${paint}" stroke="#111529" stroke-width="4"/>
    <path d="M-38-40H30" stroke="#511f1e" stroke-width="10"/>
    <rect x="-8" y="-48" width="15" height="15" fill="url(#mo-brass)"/>
    <g transform="translate(28 -63) rotate(31)">
      <path d="M0 14V-91L11-65L8 0Z" fill="#b2c6dd"/><path d="M0 14V-91L-11-65L-8 0Z" fill="#fff5d6"/>
      <rect x="-20" y="-17" width="40" height="8" rx="2" fill="url(#mo-brass)"/>
      <circle r="12" fill="url(#mo-slate)" stroke="#959ea8" stroke-width="2"/>
    </g>
    <path d="M-34-114Q-20-170-70-129Q-44-138-41-109Z" fill="${paint}"/>
    <path d="M-35-82Q-41-131 0-131Q39-131 38-88L34-68L-5-60L-34-69Z" stroke="#142542" stroke-width="4" fill="url(#mo-slate)"/>
    <path d="M-29-104Q-1-152 28-108Q-6-126-29-104" fill="#bbd5ef"/>
    <path d="M-18-94L15-90L38-94V-84L20-79L17-65L7-66L6-79L-18-82Z" fill="#11101b"/>
    <path d="M-8-87L2-86M23-86L31-88" fill="none" stroke="#ffec9f" stroke-width="4"/>
    <path d="M-62-65L-36-77L-13-64L-17-29L-36-14L-61-34Z" fill="${paint}" stroke="url(#mo-brass)" stroke-width="5"/>
    <path d="M-38-63V-33M-50-50H-26" stroke="#fff1cd" stroke-width="6"/>`;
}

function tactics() {
  const terrace = draw(11,i=>draw(6,j=>{
    const k = i-j;
    if(k<0 || k>5)return "";
    const x=(j-k)*54, y=(j+k-5)*31+43;
    const step = i<4 ? (4-i)*16 : (i===8 && Math.abs(j-k)===2 ? 26 : 0);
    const color = (i===5&&Math.abs(j-k)===1) ? "#d89039" : i%2 ? "#47516b" : "#566685";
    return at(x,y-step,`<path d="M-54 0V${step+26}l54 30 54-30V0Z" fill="#1d2337" stroke="#121123" stroke-width="3"/>
      <path d="M0 30V${step+56}l54-30V0Z" fill="#32374c"/>
      <polygon points="-54,0 0,-30 54,0 0,30" fill="${color}" stroke="#8596b0" stroke-width="2"/>`);
  }));
  const flame = `<path d="M-12 0L-17-23L0-35L18-22L12 0Z" fill="#482726" stroke="#191124" stroke-width="5"/>
    <circle cy="-52" r="57" fill="#ff7e28" opacity=".13"/>
    <path d="M10-29Q-18-21-15-51L-13-66L-6-58L7-91Q3-66 19-53Q22-42 10-29" fill="#ff7023"/>
    <path d="M8-29Q-14-24 1-67Q3-52 10-44Z" fill="#ffe687"/>`;
  return illustration("택틱스코어",terrace+at(0,-168,flame,"scale(.9)")+
    at(-215,-2,flame,"scale(.9)")+at(215,-2,flame,"scale(.9)")+
    at(124,-53,knight(true),"scale(-.65 .65)")+at(-122,-58,knight(false),"scale(.65)")+
    at(-69,53,motion("charge",knight(false),320),"scale(1.17)")+
    at(75,53,motion("recoil",knight(true),772),"scale(-1.17 1.17)")+flash(-1,-67,746)+
    at(-104,147,knight(false),"scale(.88)")+at(104,147,knight(true),"scale(-.88 .88)"),
    at(0,47,knight(false),"scale(.75)"));
}

function hexGrid(radius: number, pitch: number, cell: (q:number,r:number,x:number,y:number)=>string) {
  const side = 2*radius+1;
  return draw(side,j=>draw(side,i=>{
    const r=j-radius,q=i-radius;
    if(Math.abs(q+r)>radius)return "";
    return cell(q,r,(q+r/2)*pitch,r*pitch*Math.sqrt(3)/2);
  }));
}

function hexWar() {
  const land = hexGrid(3,86,(q,r,x,y)=>{
    const sea = (q+r===-2&&r<0)||(q===-1&&r>=1);
    const red = q+r*.5>0;
    const top = sea?"#2b97b6":red?"#e9a56b":"#a5b77c";
    const side = sea?"#0f4263":red?"#955337":"#4a6542";
    return at(x,y+(sea?12:0),`<polygon points="${poly(6,49,30)}" transform="translate(0 19)" fill="${side}"/>
      <polygon points="${poly(6,49,30)}" fill="${top}" stroke="${sea?"#71d9e7":"#ffe7a6"}" stroke-width="3"/>`);
  });
  const fort = `<path d="M-28 0V-58H-15V-46H-6V-58H6V-46H15V-58H28V0Z" stroke="#784423" stroke-width="3" fill="url(#mo-cream)"/>
    <path d="M-9 0V-17A9 9 0 0 1 9 -17V0Z" fill="#623427"/>`;
  return illustration("헥스 정복전",`<g transform="scale(1 .84)">${land}</g>
    ${at(-172,-126,fort+at(-11,-51,flag(false),"scale(.84)"))}
    ${at(172,0,fort+at(-11,-51,flag(true),"scale(.84)"))}
    ${at(-215,66,knight(false),"scale(.58)")}${at(86,125,knight(true),"scale(-.58 .58)")}
    ${at(-43,63,motion("march",knight(false),334),"scale(.78)")}
    ${at(43,63,motion("take",knight(true),877),"scale(-.78 .78)")}
    ${flash(0,4,801)}${at(43,63,motion("deal",flag(false),1055),"scale(.75)")}
    ${at(-129,184,fort+at(-11,-51,flag(false),"scale(.72)"))}
    ${at(86,-128,fort+at(-11,-51,flag(true),"scale(.72)"))}`,
    at(-25,46,flag(false),"rotate(-19) scale(1.16)")+at(15,51,flag(true),"rotate(17) scale(1.12)"));
}

function marblePush() {
  const holes = hexGrid(4,60,(_,__,x,y)=>at(x,y,`<circle cy="3" r="27" fill="#71819c"/><circle r="27" fill="#657793" stroke="#233551" stroke-width="3"/>`));
  const groups = [[-4,1,0],[-4,2,0],[-3,2,0],[-3,3,0],[-2,3,0],[-3,-1,1],[-2,-1,1],[-2,-2,1],[3,-1,1],[3,-2,1],[4,-2,1],[4,-3,1],[2,-3,1],[2,1,0],[1,2,0]];
  return illustration("구슬 밀어내기",`<g transform="scale(1 .88) rotate(-12)">
    <polygon points="${poly(6,307)}" transform="translate(0 24)" fill="#080e1a" stroke="#040b16" stroke-width="12"/>
    <polygon points="${poly(6,307)}" fill="url(#mo-slate)" stroke="url(#mo-brass)" stroke-width="6"/>
    <polygon points="${poly(6,282)}" fill="none" stroke="#070f24" stroke-width="12"/>
    ${holes}${groups.map(([q,r,light])=>use(light?"white":"black",(q+.5*r)*60,r*60*Math.sqrt(3)/2,1.22)).join("")}
    ${motion("push",draw(4,i=>use(i===3?"white":"black",i*60,0,1.28)),448)}
    ${at(240,0,motion("tumble",use("white",0,0,1.28),518))}
    ${at(263,0,motion("spark",use("star",0,0,1.55),966))}
  </g>`,use("black",-49,0,1.23)+use("black",0,0,1.23)+use("white",52,0,1.23));
}

function roulette() {
  const badge = `<polygon points="${draw(16,i=>{
    const r=i%2 ? 43:68;
    return `${r*Math.cos(i*Math.PI/8)},${r*Math.sin(i*Math.PI/8)} `;
  })}" fill="#ffdf64" stroke="#f26c24" stroke-width="5"/>
    <text y="13" text-anchor="middle" fill="#852038" font-size="45" font-weight="900">펑!</text>`;
  const colors = ["#ffc944","#32faff","#f779f8","#fff7c9"];
  return illustration("러시안 룰렛",`<circle r="232" cy="24" fill="#6d1436" stroke="#3c113c" stroke-width="8"/>
    <circle r="232" fill="url(#mo-red-fill)" stroke="#ff954b" stroke-width="9"/>
    <circle r="211" stroke="#ffbc67" stroke-width="4" fill="none"/>
    ${motion("spin",draw(6,i=>`<g transform="rotate(${60*i})">
      <circle cy="-135" r="65" fill="#ffd36b"/><circle cy="-139" r="64" fill="#821135"/>
      <circle cy="-141" r="52" fill="#340f37"/>
      ${i?"":at(0,-140,badge,"scale(.75)")}
    </g>`),188)}
    <circle r="62" fill="url(#mo-brass)" stroke="#8a203c" stroke-width="9"/>
    ${use("blue",0,0,1.7)}
    <path d="M-33-255H33L0-188Z" fill="url(#mo-brass)" stroke="#9b3c1c" stroke-width="5"/>
    ${draw(23,i=>`<g transform="rotate(${i*360/23})">${motion("pop",`<rect x="-8" y="-9" width="16" height="31" rx="3" fill="${colors[i%colors.length]}"/>`,973+(i%4)*57)}</g>`)}`,
    at(0,0,badge,"rotate(-11) scale(.88)"));
}

export const modernScenes: Record<string, () => string> = {
  alkkagi,
  carrom,
  "tile-rummy": rummy,
  "chinese-checkers": chineseCheckers,
  "tic-tac-toe": ticTacToe,
  go,
  nim,
  "laser-chess": laserChess,
  "number-code": numberCode,
  "continent-conquest": continent,
  "tactical-battle": tactics,
  "hex-conquest": hexWar,
  "marble-push": marblePush,
  "russian-roulette": roulette,
};
