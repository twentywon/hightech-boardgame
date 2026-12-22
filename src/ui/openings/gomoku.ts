// The lines, shadows and glints all share this oblique projection of the board.
function point(col: number, row: number) {
  return [54 * col - 27 * row, 12 * col + 39 * row];
}

function stone(col: number, row: number, delay: number, white = false) {
  const [x, y] = point(col, row);
  const color = white ? "porcelain" : "ink";
  return `<g transform="translate(${x} ${y})" style="--land:${delay}ms">
    <ellipse class="go-shadow" cx="5" cy="3" rx="31" ry="24" fill="url(#go-shadow)"/>
    <g class="go-drop">
      <ellipse rx="25" ry="20" fill="${white ? "#a87f51" : "#100e0b"}"/>
      <ellipse cy="-5" rx="25" ry="21" fill="url(#go-${color})"/>
      <path d="M-19-11Q-12-26 7-22Q-10-21-19-11" fill="#fff" opacity=".7"/>
    </g>
  </g>`;
}

// Original brushed lettering for 오목, finished with a small five-stone seal.
const title = `<g transform="translate(208 137) rotate(-6)" fill="#1a2927">
  <g class="go-brush">
    <path fill-rule="evenodd" d="M61 8Q86-7 107 14C139 45 94 88 59 80C24 73 22 20 71 10L59 19Q89 6 98 21Q85 9 61 8ZM77 21C45 21 38 72 73 65C95 61 115 20 77 21Z"/>
    <path d="M64 84Q86 79 86 92L78 119L67 121L68 95L60 87Z"/>
    <path d="M-8 121Q18 124 69 115C131 106 153 104 157 121Q147 118 132 121L145 122Q78 124 21 139Q3 142-8 121M13 141Q40 134 74 131Q37 137 13 141"/>
  </g>
  <g class="go-brush go-second" transform="translate(-14 166)">
    <path d="M29 6Q52 9 54 19L52 63L47 72Q34 67 35 44ZM41 11Q80 7 112 1Q128 1 132 13Q126 15 116 52L101 53L107 18Q76 19 46 27Z"/>
    <path d="M43 52Q109 42 117 46L126 55Q115 54 44 66ZM69 68Q87 66 90 73L84 99L71 100L73 80L65 69Z"/>
    <path d="M1 97Q37 104 127 87Q161 86 163 103L151 101Q65 106 23 116Q9 117 1 97M18 118Q40 114 64 114L18 120"/>
    <path d="M40 128Q63 128 110 119Q129 119 127 132C126 136 111 189 105 183L103 142L106 135Q90 135 57 144Q47 146 40 128"/>
  </g>
  <g class="go-stamp" transform="translate(-50 268) rotate(5)">
    <rect width="39" height="42" rx="5" fill="#ae3928"/>
    <rect x="4" y="4" width="31" height="34" rx="2" fill="none" stroke="#fff1cd" stroke-width="1.5"/>
    <path d="M12 13h.1M27 13h.1M19 21h.1M12 29h.1M27 29h.1" stroke="#fff1cd" stroke-width="6" stroke-linecap="round"/>
  </g>
</g>`;

export function gomoku() {
  const grid = Array.from({ length: 9 }, (_, i) => i * 54 - 216)
    .map(n => `M${n} -216v432M-216 ${n}h432`).join("");
  const grain = Array.from({ length: 36 }, (_, i) =>
    `M-239 ${13 * i - 229}q95 ${4 * Math.sin(i)} 219 0t258 -1`).join("");
  const stars = [-108, 108].flatMap(x => [-108, 108].map(y => `<circle cx="${x}" cy="${y}" r="5"/>`)).join("");
  return `<svg viewBox="0 0 1200 600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="go-ink" cx=".32" cy=".2" r=".79">
        <stop stop-color="#86939a"/><stop offset=".25" stop-color="#374449"/>
        <stop offset=".7" stop-color="#0d1417"/><stop offset=".93" stop-color="#080b0c"/><stop offset="1" stop-color="#42433d"/>
      </radialGradient>
      <radialGradient id="go-porcelain" cx=".34" cy=".21" r=".81">
        <stop stop-color="white"/><stop offset=".6" stop-color="#fffbed"/><stop offset="1" stop-color="#d3bea3"/>
      </radialGradient>
      <radialGradient id="go-shadow">
        <stop stop-color="#2e1200" stop-opacity=".88"/><stop offset=".66" stop-color="#421600" stop-opacity=".59"/>
        <stop offset="1" stop-color="#5f2300" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="go-maple" x2=".45" y2="1">
        <stop stop-color="#f4bd65"/><stop offset=".4" stop-color="#ffe3a0"/><stop offset="1" stop-color="#d78a39"/>
      </linearGradient>
      <linearGradient id="go-left">
        <stop stop-color="white" stop-opacity="0"/><stop offset=".16" stop-color="white"/>
      </linearGradient>
      <mask id="go-haze"><rect width="800" height="600" fill="url(#go-left)"/></mask>
      <linearGradient id="go-ridge" x2="0" y2="1">
        <stop stop-color="#425f5a"/><stop offset="1" stop-color="#799184" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="go-sun" x2="0" y2="1">
        <stop stop-color="#cc4a31"/><stop offset="1" stop-color="#f29451"/>
      </linearGradient>
    </defs>
    <g class="go-valley" mask="url(#go-haze)">
      <circle cx="414" cy="155" r="71" fill="url(#go-sun)"/>
      <path d="M17 342L98 275L122 272L172 223L191 232L222 209L307 258L410 180L420 181L475 142L505 161L570 107L730 254L774 430H17Z" fill="url(#go-ridge)" opacity=".39"/>
      <path d="M37 427L79 390L91 392L154 349L175 352L203 332L231 338L273 316L357 347L510 236L668 389V514H37Z" fill="url(#go-ridge)" opacity=".49"/>
      <path d="M75 496L184 442L233 460L298 440L340 457L441 393L504 410L586 374L688 499L311 543Z" fill="url(#go-ridge)" opacity=".51"/>
      <path fill="#fff8e7" opacity=".72" d="M298 157Q464 144 542 150L359 158ZM246 171L476 160L401 166Z"/>
      <path fill="#283736" d="M131 196q14-4 21 3q6-11 24-11q-16 4-23 16q-10-8-22-8m-30 30q9-4 15 0q6-8 17-8q-12 4-16 13q-7-5-16-5M186 144q15 0 20 9q10-6 20-2q-10-1-21 7q-3-10-19-14"/>
    </g>
    ${title}
    <g transform="translate(767 291)">
      <g class="go-board">
        <ellipse cx="10" cy="44" rx="320" ry="175" fill="url(#go-shadow)" opacity=".42"/>
        <path fill="#9e5925" d="M-360 120v22l480 107l240-347v-22L120 227Z"/>
        <path fill="#713717" d="M120 227v22l240-347v-22Z"/>
        <g transform="matrix(1 .222222 -.5 .722222 0 0)">
          <rect x="-240" y="-240" width="480" height="480" rx="4" fill="url(#go-maple)" stroke="#b46e28" stroke-width="3"/>
          <path d="${grain}" stroke="#b56321" stroke-opacity=".17" fill="none" stroke-width="2"/>
          <path d="${grid}" stroke="#553315" stroke-width="2"/>
          <g fill="#472610">${stars}<circle r="5"/></g>
        </g>
        ${stone(2, -2, 80)} ${stone(0, -2, 125, true)}
        ${stone(1, -1, 180)} ${stone(-1, -1, 225, true)}
        ${stone(0, 0, 280)} ${stone(1, 0, 325, true)}
        ${stone(-1, 1, 380)} ${stone(0, 2, 425, true)}
        ${stone(-2, 2, 580)}
        <circle class="go-ring" cx="-162" cy="49" r="32" fill="none" stroke="#fff0a3" stroke-width="4"/>
        <path class="go-five" d="M-182 56L182-66" fill="none" stroke="#ffc944" stroke-width="7" stroke-linecap="round" pathLength="1"/>
        <path class="go-five" d="M-182 56L182-66" fill="none" stroke="#fff7b9" stroke-width="3" stroke-linecap="round" pathLength="1"/>
      </g>
    </g>
  </svg>`;
}
