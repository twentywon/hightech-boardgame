// Position after f5 f6 d3 e3 f4 g5 g4 c2 d2 c3 f7 c5 b3 g7 b6 c4 e6.
// White plays B5 and sandwiches C5 through F5 against G5.
const rows = [
  "........",
  "..wb....",
  ".bwbb...",
  "..bwbbb.",
  ".+xxxxw.",
  ".b..bw..",
  ".....bw.",
  "........",
];

// Project the rails, corners, grid and discs through one tilted camera.
function project(file: number, rank: number) {
  const col = file - 4, row = rank - 4;
  const depth = .96 * row - .28 * col, size = 1 / (1 - .028 * depth);
  const x = 346 + 62 * (.96 * col + .28 * row) * size;
  const y = 254 + 44 * depth * size;
  return { at: `${x.toFixed(1)} ${y.toFixed(1)}`, scale: size.toFixed(3) };
}

function board() {
  const p = (x: number, y: number) => project(x, y).at;
  const rim = (a: number, b = 8 - a) => `M${p(a, a)}L${p(b, a)}L${p(b, b)}L${p(a, b)}Z`;
  const grid = Array.from({ length: 7 }, (_, j) => j + 1)
    .map(j => `M${p(j, 0)}L${p(j, 8)}M${p(0, j)}L${p(8, j)}`).join("");
  const stars = [2, 6].flatMap(x => [2, 6].map(y =>
    `<ellipse transform="translate(${p(x, y)})" rx="6" ry="4.5"/>`)).join("");
  return `<g stroke-linejoin="round">
    <ellipse cx="400" cy="453" rx="386" ry="156" fill="url(#rv-shade)" transform="rotate(-12 400 453)"/>
    <path d="${rim(-.4)}" transform="translate(0 22)" stroke="#001615" stroke-width="10" fill="#001615"/>
    <path d="${rim(-.4)}" transform="translate(0 14)" stroke="#987451" stroke-width="7" fill="#073839"/>
    <path d="${rim(-.4)}" transform="translate(0 12)" stroke="#063031" stroke-width="7" fill="#063031"/>
    <path d="${rim(-.4)}" stroke="url(#rv-brass)" stroke-width="6" fill="url(#rv-lacquer)"/>
    <path d="${rim(-.13)}" fill="none" stroke="url(#rv-brass)" stroke-width="3"/>
    <path d="${rim(0)}" fill="url(#rv-green)" stroke="#062c29" stroke-width="4"/>
    <path d="${grid}" transform="translate(0 2)" stroke="#a3ffd6" stroke-opacity=".29" stroke-width="2"/>
    <path d="${grid}" stroke="#074733" stroke-width="2.4"/>
    <g fill="#093a2e">${stars}</g>
    <path d="M${p(0, 0)}L${p(6.4, 0)}L${p(1, 8)}L${p(0, 8)}Z" fill="#dbffe0" opacity=".07"/>
  </g>`;
}

function discs() {
  return rows.flatMap((line, row) => [...line].map((piece, col) => {
    if (piece === ".") return "";
    const { at, scale } = project(col + .5, row + .5);
    const effect = piece === "+" ? "rv-place" : piece === "x" ? "rv-turn" : "";
    const delay = piece === "+" ? 280 : 650 + 125 * (col - 2);
    const face = piece === "b" ? "black" : "white";
    return `<g transform="translate(${at}) scale(${scale})" class="${effect}" ${effect ? `style="--rv-at:${delay}ms"` : ""}>
      <ellipse class="rv-shadow" cx="2" cy="3" rx="33" ry="24" fill="url(#rv-shade)"/>
      ${effect ? '<ellipse class="rv-ring" rx="30" ry="22" fill="none" stroke="#ffec98" stroke-width="3"/>' : ""}
      <g class="rv-jump">
        ${piece === "x" ? '<use class="rv-front" href="#rv-black"/>' : ""}
        <use class="rv-back" href="#rv-${face}"/>
      </g>
    </g>`;
  })).join("");
}

export function reversi() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600">
    <defs>
      <radialGradient id="rv-shade">
        <stop stop-color="#001914"/><stop offset=".62" stop-color="#001817" stop-opacity=".8"/>
        <stop offset="1" stop-color="#001516" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="rv-brass" x2=".91" y2=".48">
        <stop stop-color="#ffe6a1"/><stop offset=".34" stop-color="#b98743"/>
        <stop offset=".67" stop-color="#ffedb0"/><stop offset="1" stop-color="#bf8b4e"/>
      </linearGradient>
      <linearGradient id="rv-lacquer" x2=".51" y2="1">
        <stop stop-color="#041919"/><stop offset=".4" stop-color="#317064"/><stop offset=".47" stop-color="#0d403d"/>
        <stop offset=".88" stop-color="#052123"/><stop offset="1" stop-color="#0c4741"/>
      </linearGradient>
      <linearGradient id="rv-green" x2=".52" y2="1">
        <stop stop-color="#0b6d53"/><stop offset=".4" stop-color="#2ca775"/>
        <stop offset=".75" stop-color="#1b9768"/><stop offset="1" stop-color="#086548"/>
      </linearGradient>
      <linearGradient id="rv-ivory" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".6" stop-color="#fffbe4"/><stop offset="1" stop-color="#ecc888"/>
      </linearGradient>
      <linearGradient id="rv-onyx" x2=".38" y2="1">
        <stop stop-color="#748b91"/><stop offset=".36" stop-color="#233136"/>
        <stop offset=".64" stop-color="#080e14"/><stop offset="1" stop-color="#0f1a20"/>
      </linearGradient>
      <g id="rv-black">
        <ellipse rx="26" ry="18" cy="-1" fill="#b0a99c"/>
        <ellipse rx="26.4" ry="18.3" cy="-5" fill="#010708"/>
        <ellipse rx="26.5" ry="18.5" cy="-9" fill="url(#rv-onyx)" stroke="#010508"/>
        <path d="M-24 -12Q-18 -29 8 -25Q-13 -26 -24 -12" fill="#fff" opacity=".84"/>
        <path d="M-18 2Q2 15 23 -3Q7 14 -18 2" fill="#698487"/>
      </g>
      <g id="rv-white">
        <ellipse rx="26" ry="18" cy="-1" fill="#101718"/>
        <ellipse rx="26.4" ry="18.3" cy="-5" fill="#b9ab91"/>
        <ellipse rx="26.5" ry="18.5" cy="-9" fill="url(#rv-ivory)" stroke="#fffde9"/>
        <path d="M-22 -9Q-15 -27 10 -22Q-10 -21 -22 -9" fill="#fff"/>
      </g>
      <path id="rv-spark" d="M0-20Q2-2 15 0Q2 2 0 20Q-2 2-15 0Q-2-2 0-20" fill="#fff1b9"/>
      <!-- 리버시, drawn as beveled letterforms -->
      <path id="rv-letters" fill-rule="evenodd" d="M0 11H88V79H27V105Q57 106 96 98V122Q64 131 0 129V56H61V35H0Z
        M107 0H134V146H107Z M156 10H181V45H208V10H234V126H156Z M181 68V103H208V68Z
        M240 52H268V0H295V146H268V77H240Z
        M349 9H377V45Q377 77 416 104L400 125Q371 103 363 84Q355 107 325 129L309 108Q348 80 349 44Z M427 0H454V146H427Z"/>
    </defs>

    <g transform="translate(16 21) scale(.93)">
      <g class="rv-table">${board()}${discs()}</g>
    </g>
    <g transform="translate(941 195) scale(.92)">
      <g class="rv-crest">
        <g fill="none" stroke="url(#rv-brass)">
          <path stroke-width="2" d="M-241 0H-114A119 119 0 0 1 114 0H241"/>
          <path stroke-width="5" d="M-215 12H-101A104 104 0 0 1 101 12H215"/>
          <path stroke-width="2" stroke="#ead194" d="M-190 25H-112M112 25H190"/>
        </g>
        <g transform="translate(-47 1) rotate(-35) scale(2.53)">
          <use href="#rv-black" class="rv-dark"/>
        </g>
        <g transform="translate(47 18) rotate(32) scale(2.53)">
          <use href="#rv-white" class="rv-light"/>
        </g>
        <g transform="translate(-93 -41)"><use href="#rv-spark" class="rv-glint"/></g>
      </g>
    </g>
    <g class="rv-title">
      <g transform="translate(732 285) scale(.92)">
        <use href="#rv-letters" y="11" fill="#011e1b" stroke="#011e1b" stroke-width="10"/>
        <use href="#rv-letters" y="7" fill="#a6793d"/>
        <use href="#rv-letters" fill="url(#rv-ivory)" stroke="#fff8d0" stroke-width="1.5"/>
      </g>
      <g transform="translate(941 472)" class="rv-flair" fill="url(#rv-brass)">
        <path d="M-201 -1L-32 -3L-29 0L-32 3ZM201 -1L32 -3L29 0L32 3ZM-19 0L0-13L19 0L0 13Z"/>
      </g>
    </g>
    <g transform="translate(1149 286)"><use href="#rv-spark" class="rv-glint" style="animation-delay:1.19s"/></g>
  </svg>`;
}
