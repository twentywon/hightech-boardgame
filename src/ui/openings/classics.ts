/** Table illustrations in a 1280 × 640 frame. Nested groups keep the projection
 * separate from the animated move, so every piece lands on its own intersection. */
function repeat(n: number, draw: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => draw(i)).join("");
}
function at(x: number, y: number, body: string, extra = "") {
  return `<g transform="translate(${x} ${y}) ${extra}">${body}</g>`;
}
function gradient(id: string, colors: string[], direction = 'x2="0" y2="1"') {
  const tag = direction.startsWith("c") ? "radialGradient" : "linearGradient";
  return `<${tag} id="cl-${id}" ${direction}>${colors.map((c, i) =>
    `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join("")}</${tag}>`;
}
function polygon(n: number, radius: number, angle = 0) {
  return repeat(n, i => {
    const a = (i / n + angle / 360) * Math.PI * 2;
    return `${Math.round(radius * Math.cos(a))},${Math.round(radius * Math.sin(a))} `;
  });
}
function sparkle(x: number, y: number, ms: number) {
  return at(x, y, `<path d="M0-34Q2-2 23 0Q2 2 0 34Q-2 2-23 0Q-2-2 0-34" fill="#fffce8" class="cl-star" style="animation-delay:${ms}ms"/>`);
}
function ripple() {
  return '<circle class="cl-ring" r="37" fill="none" stroke="#fff5ae" stroke-width="5"/>';
}
function frame(title: string, size: number, table: string, crest: string, defs = "") {
  return `<svg viewBox="0 0 1280 640" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${gradient("metal", ["#aa5e20", "#ffdb81", "#fffad2", "#e7a244", "#fff5bb"], 'x2="1" y2=".3"')}
      ${gradient("letter", ["#fffef8", "#fff9d4", "#ffcc73"])}
      ${gradient("ivory", ["#a7764c", "#fff6d8", "#fffff3", "#f4d7a7", "#8e603e"], 'x2="1" y2="0"')}
      ${gradient("black", ["#182336", "#525e72", "#192238", "#090e1a", "#343e53"], 'x2="1" y2="0"')}
      ${gradient("maple", ["#ffe1a6", "#efbb73", "#c47a3b"], 'x2=".35" y2="1"')}
      <radialGradient id="cl-shade"><stop stop-color="#090514" stop-opacity=".8"/><stop offset="1" stop-color="#090514" stop-opacity="0"/></radialGradient>
      <pattern id="cl-grain" width="191" height="41" patternUnits="userSpaceOnUse" opacity=".25">
        <path d="M0 10Q45 10 65 16T130 15T191 10M0 17C62 18 86 31 117 24S159 17 191 17M0 32Q36 32 70 35T150 34L191 32" stroke="#753518" opacity=".14" fill="none"/>
      </pattern>
      <text id="cl-title" text-anchor="middle" font-weight="900" font-size="${size}" letter-spacing=".012em" y="${size * .37}">${title}</text>
      ${defs}
    </defs>
    <g class="cl-stage">${table}</g>
    <g transform="translate(952 350)">
      <g class="cl-title">
        <use href="#cl-title" y="10" fill="#160d12" stroke="#160d12" stroke-width="12"/>
        <use href="#cl-title" y="7" fill="#af632a" stroke="#ab6227" stroke-width="5"/>
        <use href="#cl-title" fill="url(#cl-letter)" stroke="#fff9cd" stroke-width="3"/>
      </g>
      <g transform="translate(0 ${-size * .55 - 84})"><g class="cl-crest">${crest}</g></g>
      <g transform="translate(0 ${size * .6 + 49})">
        <path class="cl-flourish" fill="url(#cl-metal)" d="M-214 0L-28-3L-20 0L-28 3ZM214 0L28-3L20 0L28 3ZM-14 0L0-10L14 0L0 10Z"/>
        ${sparkle(0, 0, 1190)}
      </g>
    </g>
  </svg>`;
}

/** A knight jumps from c3 to d5. On d5 it attacks the king on e7. */
function chess() {
  const base = `<path d="M-26-38Q-24-23-40-17L-43-7Q-44 8 0 8T43-7L40-17Q24-23 26-38Z"/>
    <ellipse cy="-18" rx="36" ry="7"/><rect x="-32" y="-38" width="64" height="8" rx="4" fill="url(#cl-metal)"/>
    <path d="M-41-12Q0-2 41-12" fill="none" stroke="#fff9cb" stroke-opacity=".55"/>`;
  const knight = `<g fill="url(#cl-ivory)" stroke="#714827" stroke-width="1.8" stroke-linejoin="round">
    <path d="M-27-35C-42-68-39-121 9-136L14-150L24-132Q36-130 34-117L54-94L51-81L40-76L12-89Q4-65 26-35Z"/>
    <path d="M-24-46Q-33-101 4-132Q-36-128-48-89L-39-94L-45-73L-36-76L-38-54Z" fill="url(#cl-metal)"/>
    <path d="M-10-42Q-17-74 11-91Q1-72 17-44" fill="#a97234" opacity=".4" stroke="none"/>
    <path d="M13-115L26-119Q24-109 13-115M44-90L49-89L45-94Z" fill="#38231a"/>${base}</g>`;
  const king = (side: string, stroke: string) => `<g fill="url(#cl-${side})" stroke="${stroke}" stroke-width="2">
    <path d="M-8-169H8V-156H21V-143H8V-130H-8V-143H-21V-156H-8Z" fill="url(#cl-metal)"/>
    <path d="M-25-37Q-10-65-21-102L-32-122Q-33-142 0-132Q33-142 32-122L21-102Q10-65 25-37Z"/>
    <ellipse rx="30" ry="8" cy="-99" fill="url(#cl-metal)"/>${base}</g>`;
  const pawn = `<path d="M-27-36Q-10-60-15-87H15Q10-60 27-36Z"/><circle cy="-105" r="24"/><ellipse rx="26" ry="6" cy="-82" fill="url(#cl-metal)"/>${base}`;
  // The board recedes toward the top of the frame.
  function point(x: number, y: number) {
    const k = 1 / (1 - .044 * (y - 4));
    return [349 + (x - 4) * 67 * k + (y - 4) * 8, 319 + (y - 4) * 49 * k - (x - 4) * 7 * k];
  }
  function square(x: number, y: number, n: number) {
    return `M${point(x,y)}L${point(x+n,y)}L${point(x+n,y+n)}L${point(x,y+n)}Z`;
  }
  function place(x: number, y: number, figure: string, scale: number, moving = false) {
    const [px, py] = point(x + .5, y + .5);
    return at(px, py, `<g ${moving ? 'class="cl-leap"' : ""}>
      <ellipse cy="6" cx="11" rx="61" ry="22" stroke="none" fill="url(#cl-shade)"/>${figure}</g>`, `scale(${scale})`);
  }
  const board = `<path d="${square(-.17,-.17,8.34)}" stroke-linejoin="round" stroke="#131320" stroke-width="12" fill="#131320" transform="translate(0 21)"/>
    <path d="${square(-.17,-.17,8.34)}" stroke-linejoin="round" stroke="url(#cl-metal)" stroke-width="8" fill="#15213b"/>
    <path d="${square(0,0,8)}" fill="url(#cl-letter)"/>
    <path d="${repeat(8, r => repeat(4, i => square(2*i + (1 - r % 2),r,1)))}" fill="url(#cl-slate)"/>
    <path d="${square(0,0,8)}" stroke="#ffdc8a" fill="none" stroke-width="2"/>
    <g fill="url(#cl-black)" stroke="#070923" stroke-width="2.5">
      ${place(0,1,pawn,.59)}${place(4,1,king("black","#060917"),.95)}${place(6,1,pawn,.58)}${place(1,2,pawn,.63)}
    </g>
    <path class="cl-check" d="${square(4,1,1)}" stroke="#ffe288" fill="none" stroke-width="5"/>
    ${place(3,3,knight,1.05,true)}
    <g fill="url(#cl-ivory)" stroke="#875c32" stroke-width="2.5">${place(0,6,pawn,.89)}${place(4,6,pawn,.83)}${place(6,7,king("ivory","#89542c"),1.02)}</g>`;
  const crown = `<g fill="url(#cl-metal)"><path d="M-85-30L-38 0L0-55L38 0L85-30L64 30H-64ZM-64 38H64V47H-64Z"/>
    <circle r="9" cy="-59"/><circle r="8" cx="-88" cy="-33"/><circle r="8" cx="88" cy="-33"/></g>${sparkle(0,-59,630)}`;
  return frame("체스", 172, board, crown, gradient("slate", ["#484b72", "#1c2947"]));
}

function wood(x: number, y: number, w: number, h: number, face = "maple") {
  const top = `x="${x}" y="${y}" width="${w}" height="${h}" rx="12"`;
  return `<ellipse rx="${w * .73}" ry="${h * .24}" cy="${h * .48}" fill="url(#cl-shade)"/>
    <rect ${top} transform="translate(0 20)" fill="#61250f" stroke="#371508" stroke-width="6"/>
    <rect ${top} transform="translate(0 10)" fill="#af5929" stroke="#d5934d" stroke-width="4"/>
    <rect ${top} fill="url(#cl-${face})" stroke="#fff0ae" stroke-width="5"/>
    <rect ${top} fill="url(#cl-grain)"/>`;
}

/** A Cho cannon jumps over the soldier on the file to give check. */
function janggi() {
  function piece(glyph: string, cho: boolean) {
    const shape = `points="${polygon(8,32,22.5)}" stroke-linejoin="round" stroke-width="2"`;
    return `<ellipse rx="45" ry="36" cx="4" cy="9" fill="url(#cl-shade)"/>
      <polygon ${shape} transform="translate(0 8)" fill="url(#cl-ivory)" stroke="#6e4220"/>
      <polygon ${shape} fill="url(#cl-letter)" stroke="#8e612f"/>
      <g fill="${cho ? "#096a5e" : "#b22313"}">
        <polygon ${shape} transform="scale(.86)" stroke="currentColor" color="${cho ? "#096a5e" : "#b22313"}" fill="none"/>
        <text text-anchor="middle" font-family="'Noto Serif CJK KR',serif" font-weight="900" font-size="39" y="14">${glyph}</text>
      </g>`;
  }
  const rows = ["車.象士.士象.車","....漢....",".包..兵..包.","兵.兵...兵.兵",".........","....卒....","卒.卒...卒.卒","..馬....包.","....楚....","車.象士.士象馬車"];
  const p = (x: number, y: number, body: string) => at((x - 4) * 61, (y - 4.5) * 61, body);
  const board = at(346,304, `${wood(-282,-318,564,636)}
    <path d="${repeat(9,i => `M${(i-4)*61}-274.5v549`)}${repeat(10,i => `M-244 ${(i-4.5)*61}h488`)}
      M-61-274.5l122 122m0-122l-122 122M-61 274.5l122-122m0 122l-122-122" fill="none" stroke="#5c311d" stroke-width="2.7"/>
    ${rows.map((r,y) => [...r].map((glyph,x) => {
      if (glyph === ".") return "";
      const k = "楚漢".includes(glyph) ? 1.1 : "卒兵士".includes(glyph) ? .73 : .92;
      return p(x,y, `<g transform="scale(${k})">${piece(glyph,y >= 4)}</g>`);
    }).join("")).join("")}
    ${p(4,3,`${ripple()}<g class="cl-cannon">${piece("包",true)}</g>`)}
    `, "rotate(8) scale(1 .79)");
  const crest = at(-52,0,piece("楚",true),"rotate(-12) scale(1.82)") + at(52,3,piece("漢",false),"rotate(12) scale(1.82)") + sparkle(-91,-42,645);
  return frame("장기",174,board,crest);
}

/** Split birch sticks. One marked flat face and two burnt backs land in front of the board. */
function yut() {
  const line = `<path d="M-222-222H222V222H-222ZM-222-222L222 222M-222 222L222-222" stroke="#754121" stroke-width="6" fill="none"/>`;
  const station = (x: number, y: number, major = false) => at(x, y, `<circle r="${major ? 28 : 16}" fill="${major ? "#ab4429" : "#ffebbe"}" stroke="#733115" stroke-width="3"/>
    ${major ? '<circle r="22" fill="none" stroke="#ffd79e" stroke-width="2"/>' : ""}`);
  const board = at(319,277, `${wood(-278,-278,556,556)}
    <rect x="-263" y="-263" width="526" height="526" rx="28" stroke="#a95924" stroke-width="3" fill="none"/>
    ${line}${station(0,0,true)}
    ${repeat(4, i => `<g transform="rotate(${90*i})">
      ${station(-222,-222,true)}
      ${repeat(4, j => station(-222 + (j+1)*88.8,-222))}
      ${station(-148,-148)}${station(-74,-74)}
    </g>`)}
    ${at(-222,44.4, '<use href="#cl-blue"/>')}${at(74,-74, '<use href="#cl-red"/>')}
    ${at(44.4,-222, '<use href="#cl-blue"/>')}${at(-148,148, '<use href="#cl-red"/>')}
    ${at(222,-133.2, '<use href="#cl-red"/>')}`, "rotate(-9) scale(1 .77)");
  function stick(i: number) {
    const back = i > 1;
    return `<g transform="translate(${[196,315,438,587][i]} ${[499,482,485,462][i]})">
      <g class="cl-toss" style="--delay:${155 + i*72}ms;--dx:${100-i*58}px;--spin:${i % 2 ? 283 : -248}deg">
        <g transform="rotate(${[-48,-27,-33,8][i]})">
        <rect x="-25" y="-107" width="59" height="234" rx="15" fill="#3e160b" opacity=".4"/>
        <rect x="-29" y="-112" width="58" height="231" rx="11" fill="#9a4e1e" stroke="#663016" stroke-width="3"/>
        <rect x="-29" y="-115" width="58" height="224" rx="11" fill="${back ? "url(#cl-burnt)" : "url(#cl-letter)"}" stroke="#ffde9e" stroke-width="3"/>
        <path d="M-17-105V94M18-106Q15-45 19 95M-5-96Q-8-38-5 85" fill="none" stroke="#9c571b" stroke-width="2" opacity=".25"/>
        ${back ? `<path d="${repeat(4, j => `M-15 ${j*48-92}l30 36m0-36l-30 36`)}" stroke="#613112" stroke-width="5" stroke-linecap="round"/>` : ""}
        ${i === 0 ? '<circle r="16" fill="#c9381b" stroke="#943212" stroke-width="2"/>' : ""}
        </g>
      </g>
    </g>`;
  }
  const defs = gradient("burnt", ["#b26c22","#fff2ac","#fac55e","#9b451f"], 'x2="1" y2="0"')
    + ["blue","red"].map((id, i) => `<g id="cl-${id}">
      <circle r="33" cx="3" cy="4" fill="url(#cl-shade)"/>
      <circle r="26" fill="${i ? "#812018" : "#132e77"}"/>
      <circle r="26" cy="-11" fill="${i ? "#dc4123" : "#265ac0"}" stroke="#fff6bb" stroke-width="2"/>
      <circle r="19" cy="-11" fill="none" stroke="#ffe89a" stroke-width="2"/>
    </g>`).join("");
  const crest = `<circle r="55" fill="#2259a9" stroke="url(#cl-metal)" stroke-width="7"/>
    <path d="M-53 0a53 53 0 0 1 106 0a26.5 26.5 0 0 0-53 0a26.5 26.5 0 0 1-53 0" fill="#dc4333" transform="rotate(23)"/>
    <path d="M-75-5h-33l-14-14h-55m102 26h-28l-7 7h-42M75-5h33l14-14h55M75 7h28l7 7h42" fill="none" stroke="url(#cl-metal)" stroke-width="5"/>
    ${sparkle(39,-39,620)}`;
  return frame("윷놀이",142,board + repeat(4,stick),crest,defs);
}

/** Empty map. Blue divides from (-1,0) into the centre. All five neighbouring red colonies turn blue. */
function hexa() {
  const blue = [[4,0],[0,-4],[-4,4],[-3,3],[-2,2],[-2,1],[-1,0],[2,-3],[1,-3],[3,0],[4,-1]];
  const red = [[4,-4],[-4,0],[0,4],[0,3],[1,2],[0,2],[-3,0],[3,-3],[2,-2],[1,-2]];
  const field = polygon(6,36,30);
  const defs = `<g id="cl-hex">
    <polygon points="${field}" fill="#082545" stroke="#66ebfc" stroke-width="2.6"/>
    <polygon points="${field}" transform="translate(0 3) scale(.87)" fill="#17486c" stroke="#306c8a" stroke-width="2"/>
    </g>` + ["a","b"].map((id,i) =>
    gradient(id, i ? ["#ffc498","#ff6445","#ae1236","#ffbd85"] : ["#defdff","#2fc7ff","#1855d4","#4decff"], 'cx=".43" cy=".35" r=".68"')
    + `<g id="cl-germ-${id}">
      <ellipse cy="7" rx="33" ry="29" fill="url(#cl-shade)"/>
      <path d="M-23-10C-14-28 8-30 19-17S28 16 15 21S-15 25-22 14Q-29 5-23-10Z" fill="url(#cl-${id})" stroke="${i ? "#ffad86" : "#9ff7ff"}" stroke-width="2.4"/>
      <circle cx="2" cy="2" r="10" fill="${i ? "#a72230" : "#043881"}" opacity=".55"/>
      <ellipse cx="-10" cy="-14" rx="8" ry="4" fill="#feffff" opacity=".87" transform="rotate(-17 -10 -14)"/>
      <g fill="white" opacity=".65"><circle r="3" cx="14" cy="11"/><circle r="2" cx="-12" cy="6"/></g>
    </g>`).join("");
  const point = (q: number,r: number, item: string) => at(66*q + 33*r,57*r,item);
  let grid = "";
  for (let r = -4; r <= 4; r++)
    for (let q = -4; q <= 4; q++)
      if (Math.abs(q+r) <= 4) grid += point(q,r,'<use href="#cl-hex"/>');
  const a = '<use href="#cl-germ-a"/>', b = '<use href="#cl-germ-b"/>';
  const table = at(343,316, `<polygon points="${polygon(6,317)}" stroke-width="17" stroke="#102e56" fill="#0a213f" transform="translate(0 16)"/>
      <polygon points="${polygon(6,317)}" stroke-width="6" stroke="#82f6ff" fill="#061331"/>
      ${grid}${blue.map(([q,r])=> point(q,r,a)).join("")}${red.map(([q,r])=> point(q,r,b)).join("")}
      <g class="cl-copy">${a}</g>
      ${[[0,-1],[1,-1],[1,0],[0,1],[-1,1]].map(([q,r],i) =>
        point(q,r, `<g style="--delay:${740 + i*86}ms">${ripple()}
          <g class="cl-contract">${b}</g><g class="cl-bloom">${a}</g></g>`)).join("")}`, "rotate(-7) scale(1 .93)");
  const crest = `<g transform="scale(1.95)"><g transform="translate(-27 0)">${a}</g><g transform="translate(27 0)">${b}</g>
    <path d="M-67-14h-20l-8 8h-24M-67 6h-29M67 14h20l8-8h24M67-6h29" fill="none" stroke="#84f7ff" stroke-width="2"/>
    <circle cx="96" cy="-6" r="3" fill="#91fcff"/><circle cx="-96" cy="6" r="3" fill="#91fcff"/></g>${sparkle(-74,-28,633)}`;
  return frame("헥사 세균전",94,table,crest,defs);
}

/** Black's placement completes the middle row and takes one opposing man. */
function morris() {
  const defs = gradient("walnut", ["#b47140","#713823","#9c4c28","#692c1f"], 'x2=".3" y2="1"') + ["black","ivory"].map((id,i) => `<g id="cl-man-${i}">
    <circle r="46" cx="5" cy="9" fill="url(#cl-shade)"/>
    <circle r="29" cy="2" fill="url(#cl-${id})" stroke="${i ? "#744f27" : "#100e17"}" stroke-width="2"/>
    <circle r="29" cy="-9" fill="${i ? "url(#cl-letter)" : "#212b3b"}" stroke="${i ? "#fff9cf" : "#636477"}" stroke-width="2"/>
    <circle r="23" cy="-9" fill="none" stroke="${i ? "#dabe7e" : "#0c0c1c"}" stroke-width="2.5"/>
    <path d="M-19-22Q0-42 19-22Q0-32-19-22" fill="white" opacity=".52"/>
  </g>`).join("");
  const black = '<use href="#cl-man-0"/>', white = '<use href="#cl-man-1"/>';
  const rings = [1,2,3].map(n => {
    const a = n * 75;
    return `<rect x="-${a}" y="-${a}" width="${2*a}" height="${2*a}" fill="none" stroke="#eab975" stroke-width="6"/>
      ${repeat(4,i => `<g transform="rotate(${90*i})"><circle cx="${a}" cy="${a}" r="9"/><circle cx="${a}" r="9"/></g>`)}`;
  }).join("");
  const table = at(346,308, `${wood(-274,-274,548,548,"walnut")}
    <rect x="-262" y="-262" width="524" height="524" rx="7" stroke="url(#cl-metal)" stroke-width="4" fill="none"/>
    <path d="M-225 0H-75M75 0H225M0-225V-75M0 75V225" stroke="#eab975" stroke-width="6"/>
    <g fill="#35181f">${rings}</g>
    <path d="M-150 150H150" class="cl-mill" stroke="#fff7a9" stroke-width="11"/>
    ${[[-3,0],[2,-2],[-1,1],[-2,2],[2,2]].map(([x,y])=> at(75*x,75*y,black)).join("")}
    ${[[-3,-3],[1,-1],[3,0],[-3,3]].map(([x,y])=> at(75*x,75*y,white)).join("")}
    ${at(0,150, `<g class="cl-place">${black}</g>`)}
    ${[-150,0,150].map((x,i) => at(x,150, `<g style="--delay:${805+115*i}ms">${ripple()}</g>`)).join("")}
    ${at(225,-225,`<g class="cl-take">${white}</g>`)}`, "rotate(-10) scale(1 .85)");
  const crest = `<path d="M-110 0H110" stroke="url(#cl-metal)" stroke-width="6"/>
    ${at(-106,0,black,"scale(1.45)")}${at(0,0,black,"scale(1.45)")}${at(106,0,black,"scale(1.45)")}${sparkle(-17,-48,690)}`;
  return frame("나인 멘스 모리스",68,table,crest,defs);
}

export const classicScenes: Record<string, () => string> = {
  chess, janggi, "yut-nori": yut, "hexa-germ-war": hexa, "nine-men's-morris": morris,
};
