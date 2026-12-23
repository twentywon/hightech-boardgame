import "./strategy.css";
import * as Hare from "../../games/hare/rules";
import * as Fox from "../../games/foxgeese/rules";
import * as Tafl from "../../games/tafl/rules";
import * as Amazons from "../../games/amazons/rules";

/** The stage and crest are drawn in separate local coordinates. Transform
 * animation lives on a child of the placement group, never on the group. */
const times = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join("");
const at = (x: number, y: number, body: string, pose = "") => `<g transform="translate(${x} ${y}) ${pose}">${body}</g>`;
const fx = (kind: string, body: string, delay: number, x = 0, y = 0) =>
  `<g class="sg-${kind}" style="--at:${delay}ms;--x:${x}px;--y:${y}px">${body}</g>`;
const pulse = (radius: number, time: number) =>
  fx("glow", `<circle r="${radius}" fill="none" stroke="#ffef9c" stroke-width="5"/>`, time);
const path = (d: string, color: string, width: number, delay?: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"
    ${delay == null ? "" : `pathLength="1" class="sg-draw" style="--at:${delay}ms"`}/>`;
const paint = (id: string) => `url(#sg-${id})`;
const shine = '<path d="M-17 0Q-2-2 0-23Q2-2 17 0Q2 2 0 23Q-2 2-17 0" fill="#ffefb9" class="sg-flash"/>';
const gradients = {
  gold: ["#fff7cf", "#e3ad53", "#ffed9f", "#9e6429"],
  ivory: ["#fff", "#fff9e4", "#edd4a4"],
  dark: ["#677488", "#273446", "#0a1019", "#16212b"],
  red: ["#ff8e6a", "#e7412e", "#9a180e"],
  blue: ["#7fdbff", "#2979d1", "#143472"],
  jade: ["#d1fecb", "#5ca565", "#205040"],
  maple: ["#f9e1a7", "#d99a54", "#fed38b", "#b27442"],
  walnut: ["#cd7e43", "#824026", "#542619", "#934c23"],
  inset: ["#240e13", "#67301f", "#a9572e"],
};
const defs = Object.entries(gradients).map(([name, stops]) =>
  `<linearGradient id="sg-${name}" x2=".26" y2="1">${stops.map((color, i) =>
    `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join("")}</linearGradient>`
).join("") + `<radialGradient id="sg-shadow"><stop stop-color="#12060e" stop-opacity=".84"/>
    <stop offset=".58" stop-color="#100810" stop-opacity=".6"/><stop offset="1" stop-color="#100515" stop-opacity="0"/></radialGradient>`;

function scene(name: string, stage: string, crest: string, angle = -9, flat = .8) {
  const width = Math.min(484, name.length * 128);
  const title = (offset: number, color: string) =>
    `<text x="913" y="${388 + offset}" font-size="${Math.min(143, width / name.replaceAll(" ", "").length)}"
      textLength="${width}" lengthAdjust="spacingAndGlyphs" text-anchor="middle" font-weight="900"
      stroke="${color}" stroke-width="3" fill="${color}">${name}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600">
    <defs>${defs}</defs>
    <ellipse cx="337" cy="461" rx="358" ry="108" fill="${paint("shadow")}"/>
    ${at(328, 294, `<g class="sg-stage">${stage}</g>`, `rotate(${angle}) scale(1 ${flat})`)}
    ${at(913, 173, `<g class="sg-medal">
      ${path("M-209 19H-105M105 19H209M-170 33H-99M99 33H170", paint("gold"), 4)}
      ${crest}${at(-67, -37, shine)}
    </g>`)}
    <g class="sg-title">
      ${title(12, "#150f1d")}${title(6, "#a46a36")}${title(0, paint("ivory"))}
      <path class="sg-trim" fill="${paint("gold")}" d="M712 451L873 448L884 451L873 454ZM1114 451L953 448L942 451L953 454ZM891 451L913 441L935 451L913 461Z"/>
    </g>
  </svg>`;
}

function slab(w: number, h: number, face = "maple", r = 20, edge = "#46201a") {
  const layer = (depth: number, fill: string, line: string, inset = 0) =>
    `<rect x="${inset - w / 2}" y="${depth + inset - h / 2}" width="${w - inset * 2}" height="${h - inset * 2}"
       rx="${Math.max(2, r - inset)}" fill="${fill}" stroke="${line}" stroke-width="3"/>`;
  return layer(19, edge, "#20111d") + layer(13, edge, "#ffdfa16e") + layer(0, paint(face), paint("gold")) +
    layer(0, "none", "#642e1d66", 9);
}
function stone(face: string, r: number, rings = false) {
  return `<ellipse rx="${r * 1.5}" ry="${r * 1.26}" cy="7" fill="${paint("shadow")}"/>
    <circle r="${r}" cy="4" fill="#170e17"/><circle r="${r}" fill="${paint(face)}" stroke="#fff9dc70" stroke-width="1.4"/>
    ${rings ? `<circle r="${r * .71}" fill="none" stroke="#50202088" stroke-width="3"/>
     <circle r="${r * .75}" fill="none" stroke="#ffe2a7a6" stroke-width="2"/>` : ""}
    <path d="M-.78-.19Q-.62-.89.33-.78Q-.47-.91-.78-.19" transform="scale(${r})" fill="white"/>`;
}
function grid(n: number, cell: number, draw: (col: number, row: number) => string) {
  const delta = cell * (1 - n) / 2;
  return times(n, r => times(n, c => {
    const body = draw(c, r);
    return body && at(delta + c * cell, delta + r * cell, body);
  }));
}
const square = (s: number, fill: string, radius = 1) =>
  `<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${radius}" fill="${fill}"/>`;
const crown = `<path d="M-47-25L-20-3L0-41L20-3L47-25L33 22H-33ZM-35 27H35V36H-35Z" fill="${paint("gold")}" stroke="#7a451e" stroke-width="2"/>`;

function gonu() {
  const tracks = "M156-156H-156V156H156L-156-156M156-156L-156 156";
  const stonePair = at(-27, 6, stone("ivory", 46)) + at(30, -9, stone("dark", 46));
  const marks = [[0, 0], [-156, -156], [156, -156], [-156, 156], [156, 156]];
  return scene("고누", slab(474, 474) +
    at(1, 4, path(tracks, "#fff0bb", 14)) + path(tracks, "#65351e", 14) +
    marks.map(([x, y]) => at(x, y,
      `<circle r="23" fill="#562d18" stroke="#fde6a3" stroke-width="3"/>`)).join("") +
    at(0, 0, pulse(56, 857) + fx("hop", stone("dark", 52), 329, -156, 156)) +
    at(156, 156, stone("dark", 52)) + at(156, -156, stone("ivory", 52)) +
    at(-156, 156, pulse(56, 1430) + fx("hop", stone("ivory", 52), 896, 0, -312)),
    stonePair);
}

function checkers() {
  const positions = [".w.w.w.w", "w.w.w.w.", "...w.w.w", "..w.....", "........", "r.r...r.", ".r.r.r.r", "r.r.r.r."];
  const pieces = grid(8, 58, (c, r) => {
    const ch = positions[r][c];
    if (ch === ".") return "";
    const face = stone(ch === "w" ? "ivory" : "red", 24, true);
    return r === 3 && c === 2 ? fx("take", face, 728) : face;
  });
  return scene("체커", slab(500, 500, "walnut") +
    grid(8, 58, (c, r) => square(58.5, (c + r) % 2 ? "#522b22" : "#ffe2b5")) +
    pieces + at(-145, -87, pulse(30, 995) + fx("hop", stone("red", 25, true), 455, 116, 116)),
    stone("red", 65, true) + crown);
}

function dots() {
  const pencil = `<path d="M-12-75H12V42L0 73L-12 42Z" fill="${paint("gold")}"/>
    <path d="M-12-75H12V-50H-12Z" fill="#ff886c"/><path d="M-12 42H12L0 73Z" fill="#ffdfa1"/>
    <path d="M-5 61H5L0 73Z" fill="#162031"/><path d="M-6-46V41" stroke="#fff4b2" stroke-width="5"/>`;
  const red = "#e04836", blue = "#216fb2";
  const lines = path("M-200-100V0H-100V100H0V200M100-100V-200H0M100 200H200V100", blue, 10) +
    path("M-200-100H-100V0H100V-100H0V0M100 100H200V0", red, 10) + path("M0 0V100H100", blue, 10) +
    at(100, 100, `<g class="sg-ink">${path("M0 0V-100", red, 10)}</g>`);
  return scene("닷츠 앤 박시스", slab(528, 510, "ivory", 14, "#152f53") +
    times(21, i => path(`M-245 ${i * 23 - 230}h490`, "#83aeca69", 1.6)) +
    at(-150, -50, square(100, "#a5ccf0")) + at(50, -50, square(100, "#f6af9e")) +
    at(50, 50, fx("light", square(100, "#f48974"), 932) + pulse(45, 1010)) +
    lines + grid(5, 100, () => '<circle r="11" fill="#19374d" stroke="#fffdf9" stroke-width="3"/>') +
    at(100, 0, `<g class="sg-pencil">${at(40, -82, pencil, "rotate(26) scale(1.25)")}</g>`),
    at(0, 0, pencil, "rotate(37) scale(1.3)"), -6, .87);
}


function hex() {
  const tile = (color: string) => `<path d="M0-34L29-17V17L0 34L-29 17V-17Z"
    stroke="#fff2d8" stroke-width="2.5" stroke-linejoin="round" fill="${paint(color)}"/>`;
  // Each step advances one row, either down-left or down-right.
  const run = [4, 4, 3, 3, 2, 2, 1];
  const blue = [0, 13, 16, 22, 27, 33, 45];
  const x = (c: number, r: number) => 60 * c + 30 * r - 270;
  const y = (r: number) => 52 * r - 156;
  const cells = times(7, r => times(7, c => {
    const fill = run[r] === c ? "red" : blue.includes(7 * r + c) ? "blue" : "ivory";
    const cell = r === 3 && c === 3 ? tile("ivory") + fx("place", tile("red"), 340) + pulse(28, 695) : tile(fill);
    return at(x(c, r), y(r), cell);
  }));
  const road = run.map((c, r) => `${r ? "L" : "M"}${x(c, r)} ${y(r)}`).join("");
  return scene("헥스", at(0, 0, path("M-260-203H82M-82 203H260", "#f55646", 15) +
    path("M-311-155L-145 144M145-144L311 155", "#5cc2ff", 15) +
    cells + path(road, "#fff3a8", 9, 813), "scale(.91)"),
    at(-32, -14, tile("blue"), "scale(1.42)") + at(44, 19, tile("red"), "scale(1.42)"), -10, 1);
}

function mancala() {
  const seeds = ["red", "blue", "jade", "ivory"];
  const beads = [[-13, -13], [13, -13], [-13, 13], [13, 13]];
  const pits = times(12, i => {
    const n = i % 6;
    const filled = i === 8 ? "" : beads.map(([x, y], k) => at(x, y, stone(seeds[(i + k) % 4], 12))).join("");
    return at(n * 77 - 192.5, i < 6 ? -60 : 60,
      `<circle r="36" fill="${paint("inset")}" stroke="#ffdc9a" stroke-width="2.5"/>${filled}`);
  });
  // Near pit 3 sows its last pebble into the right-hand store.
  const toss = beads.map(([x, y], i) => {
    const to = i === 3 ? 265 : (i + .5) * 77;
    const dy = i === 3 ? 24 : 60;
    return at(to, dy, pulse(19, 805 + i * 190) +
      fx("hop", stone(seeds[i], 13), 304 + i * 190, x - 38.5 - to, 60 + y - dy));
  }).join("");
  const stores = [-265, 265].map(x => at(x, 0,
    `<rect x="-31" y="-104" width="62" height="208" rx="31" fill="${paint("inset")}" stroke="#ffe2a7" stroke-width="3"/>`
  )).join("");
  const crest = at(-48, 7, stone("jade", 31)) + at(39, -6, stone("red", 30)) + at(-5, -24, stone("gold", 29)) + at(9, 28, stone("blue", 27));
  return scene("만칼라", slab(626, 272, "maple", 64) + stores +
    path("M-230 0H230", "#7d451d", 4) + pits + toss, crest, -19, 1);
}

function four() {
  // Columns 2,5,6,7,4,3,2,5,5,6,4,6,3,7,4,3, then red drops into column five.
  const stage = [".......", ".......", "....u..", "..yrry.", ".rrryyy", ".ryryry"];
  const coin = (v: string) => stone(v === "r" ? "red" : "gold", 29, true);
  const board = stage.map((line, r) => [...line].map((v, c) => at((c - 3) * 71, (r - 2.5) * 70,
    '<circle r="31" fill="#0b1642" stroke="#5b96e4" stroke-width="3"/>' + (v === "." || v === "u" ? "" : coin(v))
  )).join("")).join("");
  const feet = [-221, 221].map(x => at(x, 229, slab(111, 29, "blue", 10, "#102b5b"))).join("");
  return scene("사목", feet + slab(532, 465, "blue", 26, "#121d59") + board +
    at(71, -35, `<g style="--dy:-260px">${fx("place", coin("r"), 369)}</g>`) +
    times(4, i => at(-142 + i * 71, 175 - i * 70, pulse(34, 777 + i * 102))) +
    path("M-142 175L71 -35", "#fff4a7", 7, 786),
    at(-35, 9, coin("r"), "scale(1.5)") + at(39, -8, coin("y"), "scale(1.5)"), -6, .94);
}

function twist() {
  const matrix = ["..w..b", ".wb.ww", "bbbbb.", "w.b.w.", "...w..", "w...b."];
  const parts = times(4, i => {
    const ox = i % 2, oy = i >> 1;
    const holes = grid(3, 72, (x, y) => {
      const v = matrix[oy * 3 + y][ox * 3 + x];
      const glass = stone(v === "b" ? "dark" : "ivory", 29);
      return `<circle r="31" fill="${paint("inset")}" stroke="#eda46f" stroke-width="2"/>` +
        (v === "." ? "" : i === 0 && y === 2 && x === 1 ? fx("place", glass, 212) : glass);
    });
    const part = slab(233, 233, "walnut", 28) + holes;
    return at(ox * 258 - 129, oy * 258 - 129, i === 1 ? fx("spin", part, 701) : part);
  });
  const arrow = path("M-65 29A72 72 0 0 1 63-34", paint("gold"), 11) +
    `<path d="M41-39L75-13L82-56Z" fill="${paint("gold")}"/>`;
  return scene("돌림 오목", parts + path("M-201-57H129", "#fff1a7", 8, 1220),
    arrow + at(-15, 13, stone("ivory", 35)) + at(37, 29, stone("dark", 33)), -8, .83);
}

// Lacquered animal profiles mounted on the same round foot as the game pieces.
function animal(type: "dog" | "hare" | "fox" | "goose") {
  const shapes = {
    dog: "M-31 27Q-18 2-28-22L-28-62L-3-43Q17-41 22-21L44-16Q44 7 15 6L23 27Z",
    hare: "M-24 28Q-22 14-12 8Q-42 7-32-16L-17-29Q-35-90-13-80Q-3-76-1-40Q11-92 30-79Q40-67 15-29Q34-2 14 7L27 28Z",
    fox: "M-13 28Q-58 23-35-21Q-24-6-15 1L-22-14L-30-53L-3-41Q16-47 20-25L46-12Q40 1 19 4L27 28Z",
    goose: "M-26 23Q-42 10-12-7Q8-17 0-34Q-27-29-24-46Q-15-66 8-50Q24-36 11-4L34-9Q37 24 12 25Z",
  };
  const color = type === "dog" ? "walnut" : type === "fox" ? "red" : "ivory";
  const left = type === "goose" || type === "hare";
  const tail = type === "fox" ? '<path d="M-36-20Q-25-5-17 0L-38 5Z" fill="#fff6e3"/>' : "";
  return `<ellipse rx="52" ry="22" cy="37" fill="${paint("shadow")}"/>
    <ellipse rx="37" ry="13" cy="35" fill="#351c16" stroke="#edc682" stroke-width="2"/>
    <ellipse rx="37" ry="11" cy="27" fill="${paint(color)}" stroke="#795336" stroke-width="3"/>
    <path d="${shapes[type]}" fill="${paint(color)}" stroke="#50241c" stroke-width="4" stroke-linejoin="round"/>${tail}
    <circle r="4" cx="${left ? -10 : 11}" cy="${type === "goose" ? -44 : -18}" fill="#201a1a"/>
    ${type === "goose" ? '<path d="M-21-48L-42-39L-21-36Z" fill="#eda133"/>' :
      `<circle r="4.5" cx="${left ? -31 : 40}" cy="-13" fill="#25181b"/>`}`;
}

function hare() {
  const positions = Hare.PLACES.map(p => [(p.col - 2) * 124, (p.row - 1) * 151]);
  const lines = Hare.LINKS.map(([a, b]) => `M${positions[a]}L${positions[b]}`).join("");
  const dog = animal("dog"), rabbit = animal("hare");
  return scene("토끼와 사냥개", slab(595, 422, "jade", 45) + path(lines, "#e1ecac", 6) +
    positions.map(([x, y]) => at(x, y, '<circle r="16" fill="#264e3c" stroke="#f2e7ab" stroke-width="5"/>')).join("") +
    at(-124, -151, dog) + at(-124, 151, dog) + at(-124, 0, fx("hop", dog, 241, -124, 0)) +
    at(124, -151, fx("hop", rabbit, 818, 124, 151)),
    at(-41, 20, dog, "scale(1.16)") + at(44, 22, rabbit, "scale(1.16)"), -6, .86);
}

function fox() {
  const points = Fox.POINTS.map(p => [(p.col - 3) * 72, (p.row - 3) * 72]);
  const lines = Fox.LINKS.map(([a, b]) => `M${points[a]}L${points[b]}`).join("");
  const geese = Fox.createGame().geese.map(i => {
    const [x, y] = points[i];
    const goose = at(0, 0, animal("goose"), "scale(.68)");
    return x === 0 && y === 72 ? at(0, 0, fx("take", fx("hop", goose, 158, 0, 72), 1015)) : at(x, y, goose);
  }).join("");
  const fox = animal("fox");
  return scene("여우와 거위", slab(532, 536, "maple", 61) + path(lines, "#6c4427", 4) +
    points.map(([x, y]) => at(x, y, '<circle r="8" fill="#452816"/>')).join("") + geese +
    at(0, 72, pulse(35, 1301) + fx("hop", fox, 760, 0, -144)),
    at(-44, 20, fox, "scale(1.22)") + at(48, 19, animal("goose"), "scale(1.19)"), -6, .83);
}


function pawn(color: string, scale = 1, royal = false) {
  return at(0, 0, `<ellipse rx="31" ry="13" cy="4" fill="${paint("shadow")}"/>
    <path d="M-20 1Q-20-7-14-9Q-9-17-11-25Q-18-29-10-32H10Q18-29 11-25Q9-17 14-9Q20-7 20 1Q0 13-20 1Z"
       fill="${paint(color)}" stroke="#371e22" stroke-width="2.6"/>
    <path d="M-15-7Q0-1 15-7M-13-27Q0-23 13-27" fill="none" stroke="${paint("gold")}" stroke-width="3"/>
    <circle cy="-40" r="14" fill="${paint(color)}" stroke="#341c23" stroke-width="2.6"/>
    <ellipse cx="-5" cy="-46" rx="5" ry="3" fill="#fff" opacity=".67"/>
    ${royal ? at(0, -57, crown, "scale(.53)") : ""}`, `scale(${scale})`);
}
function tafl() {
  const { board } = Tafl.createGame();
  const knot = path("M-15 0L0-15L15 0L0 15ZM-10-10H10V10H-10Z", paint("gold"), 2);
  const blocks = grid(11, 43, (c, r) => {
    const id = 11 * r + c;
    if (Tafl.CORNERS.includes(id) || id === Tafl.THRONE) return square(42, "#59281a") + knot;
    return square(42, (r + c) % 2 ? "#e1ad6e" : "#ffda95");
  });
  const men = grid(11, 43, (c, r) => {
    const piece = board[11 * r + c];
    if (!piece || c === 3 && r === 0 || c === 4 && r === 4) return "";
    return pawn(piece === "a" ? "dark" : "ivory", .74, piece === "k");
  });
  const shield = `<circle r="76" fill="${paint("gold")}"/><circle r="68" fill="#673028" stroke="#301915" stroke-width="4"/>
    ${times(12, n => at(0, 0, '<circle cy="-59" r="4" fill="#efc485"/>', `rotate(${n * 30})`))}${crown}`;
  return scene("바이킹 체스", slab(506, 506, "walnut") + blocks + men +
    at(-86, -86, fx("connect", pawn("dark", .74), 310, 0, -129) + pulse(22, 797)) +
    at(-43, -129, fx("connect", pawn("ivory", .74), 852, 0, 86) + pulse(22, 1323)), shield, -7, .84);
}

function amazons() {
  const size = 8;
  const { board } = Amazons.createGame(size);
  const cells = grid(size, 62, (c, r) => square(62.5, (c + r) % 2 ? "#81517a" : "#f9d9ba"));
  const pieces = grid(size, 62, (c, r) => {
    const p = board[r * size + c];
    return p < 0 || (c === 0 && r === 5) ? "" : pawn(p ? "dark" : "ivory", .87, true);
  });
  const arrow = `<path d="M-48 48L9-9" stroke="#301121" stroke-width="10"/><path d="M-46 46L14-14"
      stroke="#ffcd72" stroke-width="5"/>
    <path fill="${paint("gold")}" stroke="#4b2418" stroke-width="2" d="M-18-1L20-20L1 18L-2 2ZM-31 32L-34 49L-53 68L-50 50L-68 53L-49 34Z"/>`;
  const crest = `<path d="M-74-31Q41-96 72 57L-49 43Z" fill="none" stroke="#fff4cf" stroke-width="3"/>` +
    path("M-77-32Q36-100 73 62", paint("gold"), 12) + at(16, -21, arrow, "scale(1.34)");
  return scene("아마존스", slab(530, 530, "walnut") + cells + pieces +
    at(-93, 93, fx("connect", pawn("ivory", .87, true), 259, -124, 0)) +
    at(93, -93, fx("light", square(61, "#53223f"), 1120) + pulse(27, 1190) + fx("fly", arrow, 877)), crest, -7, .83);
}

function baseball() {
  const seams = "M-52-56Q-8 0-52 56M52-56Q8 0 52 56";
  const ball = `<circle r="78" fill="${paint("ivory")}" stroke="#74462c" stroke-width="3"/>
    ${path(seams, "#c4332c", 3)}<path d="${seams}" fill="none" stroke="#b23226" stroke-width="14" stroke-dasharray="4 7"/>`;
  const digits = [2, 8, 5].map((v, i) => at((i - 1) * 153, -44,
    slab(127, 154, "dark", 11, "#06090e") +
    fx("place", `<text y="41" fill="#fff2b5" text-anchor="middle" font-family="monospace" font-size="116" font-weight="900">${v}</text>`,
      172 + 186 * i) + path("M-60 1H60", "#090d18b3", 3))).join("");
  const lights = ["S", "B", "O"].map((letter, i) => at((i - 1) * 154, 104,
    `<text x="-47" y="14" fill="#fffbdf" font-size="39" font-weight="800" text-anchor="middle">${letter}</text>` +
    times(i === 1 ? 3 : 2, j => at(-5 + j * 31, 0,
      '<circle r="13" fill="#14191d" stroke="#747567" stroke-width="2"/>' +
      (i < 2 && j === 0 ? fx("light", stone(i ? "jade" : "gold", 13), 896 + 262 * i) + pulse(16, 1020 + 211 * i) : "")))
  )).join("");
  return scene("숫자야구", slab(562, 385, "dark", 22, "#051719") + digits + lights +
    times(20, k => at(-237 + k * 25, -161, `<circle r="5" fill="${paint("gold")}"/>`)),
    at(0, 0, ball, "rotate(25)"), -5, 1);
}

function wallRace() {
  const map = grid(9, 55, (c, r) => at(0, 4, square(47, "#371917", 5)) +
    square(47, (c + r) % 2 ? "#db9754" : "#e6aa63", 5));
  const fence = `<rect x="-53" y="-15" width="106" height="20" rx="4" fill="#70321c" stroke="#2e190f" stroke-width="3"/>
    <rect x="-52" y="-20" width="104" height="9" rx="3" fill="${paint("gold")}"/>`;
  const board = slab(529, 529, "walnut") + map +
    at(-82.5, -27.5, fence, "rotate(90)") + at(82.5, -82.5, fence) + at(-27.5, 137.5, fence, "rotate(90)") +
    at(0, -55, fx("hop", pawn("blue", 1.05), 207, 0, -55)) +
    at(27.5, -27.5, pulse(37, 1182) + fx("place", fence, 822)) + at(0, 110, pawn("red", 1.05));
  return scene("길막기", board,
    at(-39, 36, pawn("red", 1.81)) + at(41, 36, pawn("blue", 1.81)) + at(0, 49, fence, "scale(1.18)"), -8, .84);
}

function dominoes() {
  const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const tile = (a: number, b: number) => slab(188, 92, "ivory", 11, "#aa8b60") +
    path("M0-35V35", "#412d28", 3) + '<circle r="5" fill="#ae7d41"/>' +
    [a, b].map((k, i) => at(i ? 47 : -47, 0, pips[k].map(n =>
      at((n % 3 - 1) * 23, (Math.floor(n / 3) - 1) * 23, '<circle r="8.7" fill="#161b22"/>')
    ).join(""))).join("");
  const domino = (x: number, y: number, a: number, b: number, angle: number, delay: number) =>
    at(x, y, fx("connect", at(0, 0, tile(a, b), `rotate(${angle})`), delay, 40, -100));
  return scene("도미노",
    at(-149, -147, tile(3, 5)) + domino(0, -147, 5, 5, 90, 181) +
    domino(149, -147, 5, 2, 0, 389) + domino(196, 2, 2, 6, 90, 605) +
    domino(149, 151, 4, 6, 0, 818) + domino(-46, 151, 1, 4, 0, 1044) +
    domino(-195, 151, 1, 1, 90, 1252),
    at(0, -4, tile(5, 6), "rotate(-24) scale(.95)"), -9, .88);
}

export const strategyScenes: Record<string, () => string> = {
  gonu, checkers, "dots-and-boxes": dots, hex, mancala, "four-in-a-row": four, "twist-five": twist,
  "hare-and-hounds": hare, "fox-and-geese": fox, hnefatafl: tafl, "game-of-the-amazons": amazons,
  "number-baseball": baseball, "wall-race": wallRace, dominoes,
};
