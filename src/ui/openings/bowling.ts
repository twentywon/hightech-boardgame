// A rack seen down the lane. The head pin moves first, then the two wings.
// Start x/y, landing x/y, angle, final scale and ms after the head pin is hit.
const rack = [
  [492, 330, 118, 402, -70, .65, 115], [564, 330, 429, 368, 25, .81, 100],
  [636, 330, 767, 357, 29, .76, 90], [708, 330, 1083, 370, 67, .64, 110],
  [515, 347, 326, 247, -26, .94, 65], [600, 347, 875, 240, 19, .91, 60],
  [685, 347, 825, 493, 115, .82, 70], [552, 364, 380, 496, -116, .78, 30],
  [648, 364, 943, 381, 53, 1.26, 35], [600, 384, 264, 375, -49, 1.28, 0],
];

function pins() {
  return rack.map(([x, y, endX, endY, turn, size, delay]) => `
    <g transform="translate(${x} ${y})" style="--bwl-delay:${delay}ms">
      <g class="bwl-arc"><use href="#bwl-pin" class="bwl-toss"
        style="--from:${(y - 200) / 200};--dx:${endX - x}px;--dy:${endY - y}px;--turn:${turn}deg;--to:${size}"/>
      </g>
    </g>`).join("");
}

function sparks() {
  return Array.from({ length: 28 }, (_, i) => {
    const x = 235 + i * 91 % 280, y = -175 + i * 113 % 302;
    return `<g transform="translate(${i % 2 ? -x : x} ${y}) scale(${.25 + (i % 5) * .18})"
      fill="${["#ffce62", "#77ffff", "#ffd9f5"][i % 3]}">
      ${i % 3 === 0 ? '<path d="M0 -19Q2 -2 13 0Q2 2 0 19Q-2 2 -13 0Q-2 -2 0 -19"/>' : '<circle r="5"/>'}
    </g>`;
  }).join("");
}

export function bowling(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600">
  <defs>
    <linearGradient id="bwl-floor" x2="0" y2="1">
      <stop stop-color="#7489ff" stop-opacity=".25"/><stop offset=".8" stop-color="#8689ff" stop-opacity=".45"/>
      <stop offset="1" stop-color="#3666fa" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="bwl-light" x2="0" y2="1">
      <stop stop-color="#ff80ee"/><stop offset=".65" stop-color="#6cffff"/>
      <stop offset="1" stop-color="#95d9ff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="bwl-glaze">
      <stop stop-color="#93edff"/><stop offset=".12" stop-color="#d9f6ff"/>
      <stop offset=".36" stop-color="#fff"/><stop offset=".6" stop-color="#e9eaff"/>
      <stop offset=".9" stop-color="#664fc9"/><stop offset="1" stop-color="#ff99f3"/>
    </linearGradient>
    <linearGradient id="bwl-stripe">
      <stop stop-color="#e32862"/><stop offset=".24" stop-color="#ff807e"/>
      <stop offset=".5" stop-color="#ff193e"/><stop offset="1" stop-color="#870a52"/>
    </linearGradient>
    <g id="bwl-pin">
      <path fill="url(#bwl-glaze)" stroke="#483883" stroke-width="1.5" d="M-19 97
        C-29 82 -33 66 -33 46 C-33 16 -13 -6 -13 -34 C-13 -53 -20 -62 -20 -77
        C-20 -107 20 -107 20 -77 C20 -62 13 -53 13 -34 C13 -6 33 16 33 46
        Q33 76 19 97 Q0 104 -19 97"/>
      <path fill="url(#bwl-stripe)" d="M-15 -51Q0 -47 15 -51L13.2 -41Q0 -37 -13.2 -41Z
        M-13 -36Q0 -32 13 -36L13.5 -26Q0 -22 -13.5 -26Z"/>
      <path d="M-11 -80Q-10 -90 -2 -90M-22 62Q-27 34 -15 14" stroke="#fff" stroke-linecap="round" stroke-width="5" fill="none"/>
      <path d="M-29 72Q-3 102 31 62Q29 80 19 97Q0 104 -19 97Z" fill="#453093" opacity=".24"/>
    </g>
    <radialGradient id="bwl-resin" cx=".35" cy=".26" r=".79">
      <stop stop-color="#a0fffc"/><stop offset=".21" stop-color="#12beff"/>
      <stop offset=".5" stop-color="#1350dd"/><stop offset=".78" stop-color="#111762"/>
      <stop offset=".91" stop-color="#2f1a74"/><stop offset="1" stop-color="#ff6de1"/>
    </radialGradient>
    <radialGradient id="bwl-flare">
      <stop stop-color="#90edff"/><stop offset="1" stop-color="#0432ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bwl-shade">
      <stop stop-color="#060525"/><stop offset=".52" stop-color="#120b41" stop-opacity=".87"/>
      <stop offset="1" stop-color="#180d54" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bwl-chrome" x2="0" y2="1">
      <stop stop-color="white"/><stop offset=".5" stop-color="#e8ffff"/><stop offset="1" stop-color="#76f4ff"/>
    </linearGradient>
    <!-- Hand-lettered 볼링 -->
    <path id="bwl-type" fill-rule="evenodd" d="M15 0H41V18H116V0H142V61H15Z M41 34V44H116V34Z
      M66 68H92V81H157V99H0V81H66Z M14 107H143V156H41V165H145V184H14V137H117V126H14Z
      M183 0H282V55H209V68H285V89H183V35H256V22H183Z M302 0H329V97H302Z
      M326 144A69 44 0 1 1 188 144A69 44 0 1 1 326 144Z M298 144A41 22 0 1 0 216 144A41 22 0 1 0 298 144Z"/>
  </defs>
  <path fill="url(#bwl-floor)" d="M520 292H680L1130 600H70Z"/>
  <path fill="url(#bwl-light)" d="M520 292L68 600H40ZM680 292L1132 600H1160ZM480 292L14 556H0Z
    M720 292L1186 556H1200ZM548 292L265 600H258ZM652 292L935 600H942Z"/>
  <ellipse cx="600" cy="515" rx="320" ry="51" fill="url(#bwl-flare)"/>
  <g transform="translate(600 380)">
    <g class="bwl-strike">
      <ellipse rx="500" ry="232" fill="url(#bwl-flare)"/>
      <path fill="url(#bwl-light)" d="M-74 -22L-448 -173L-174 -36L-536 -84L-155 14L-513 100L0 41
        L484 122L195 14L547 -74L136 -19L452 -194L94 -54L216 -208L0 -63L-198 -190Z"/>
    </g>
    <g class="bwl-sparks">${sparks()}</g>
  </g>
  ${pins()}
  <g transform="translate(600 401)">
    <g class="bwl-ball">
      <!-- The footprint stays at the bottom of the ball, even during compression. -->
      <ellipse cy="117" rx="132" ry="17" fill="url(#bwl-shade)"/>
      <circle r="117" fill="url(#bwl-resin)" stroke="#adfaff" stroke-width="2"/>
      <path fill="#85fcff" opacity=".37" d="M-113 0Q-95 -105 -12 -113Q-106 -75 -113 0
        M-102 48Q-34 127 88 -40Q64 24 38 35Q-62 127 -102 48"/>
      <g class="bwl-spin" fill="#080c35" stroke="#abfaff" stroke-width="2">
        <ellipse cx="12" cy="-49" rx="14" ry="12"/><ellipse cx="55" cy="-31" rx="13" ry="14"/>
        <ellipse cx="6" cy="10" rx="17" ry="18"/>
      </g>
      <path d="M-83 -52Q-56 -96 7 -96L-25 -78Q-53 -72 -76 -47Z" fill="#fff" opacity=".9"/>
      <path d="M-88 -34L-69 -42L-77 -16L-95 -9Z" fill="#dfffff" opacity=".8"/>
      <path d="M109 -3Q104 80 24 105Q115 92 109 -3" fill="#ff91fb"/>
    </g>
  </g>
  <g transform="translate(600 142)">
    <g class="bwl-word">
      <path fill="#ff68b0" d="M-400 -31H-212L-217 -12ZM-358 8H-221L-225 22ZM400 -31H234L230 -12ZM363 8H225L221 22Z"/>
      <g transform="translate(-166 -91) skewX(-10) scale(1.12 .95)">
        <use href="#bwl-type" y="8" fill="#ff4b9d" stroke="#180f47" stroke-width="10" paint-order="stroke"/>
        <use href="#bwl-type" fill="url(#bwl-chrome)" stroke="#180f47" stroke-width="8" paint-order="stroke"/>
      </g>
    </g>
  </g>
</svg>`;
}
