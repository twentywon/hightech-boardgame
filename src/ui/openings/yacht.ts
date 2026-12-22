// Pip indices on a 3 × 3 grid. The face opposite five is always two.
const faces = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

function dieFaces() {
  return faces.map((pips, i) => {
    const dots = pips.map(n => {
      const x = ((n % 3) - 1) * 23, y = (Math.floor(n / 3) - 1) * 23;
      return `<circle cx="${x}" cy="${y}" r="${n === 4 ? 9.5 : 8.5}" fill="${n === 4 ? "#f34831" : "#073654"}"/>`;
    });
    return `<g id="yht-face-${i + 1}" stroke="#ffffed" stroke-width="1.5">
      <rect x="-44" y="-44" width="88" height="88" rx="16" fill="url(#yht-ivory)"/>
      ${dots.join("")}
    </g>`;
  }).join("");
}

function throwFive(i: number) {
  const x = 581 + 108 * i;
  const side = [3, 6, 1, 4, 3][i];
  return `<g transform="translate(${x} 391)" style="--yht-delay:${310 + i * 82}ms">
    <ellipse class="yht-shadow" cy="52" rx="50" ry="8" fill="#032d48" opacity=".62"/>
    <g class="yht-throw">
      <rect x="-45" y="-38" width="90" height="89" rx="17" fill="#418298"/>
      <rect x="-45" y="-41" width="90" height="88" rx="17" fill="#8db9c3"/>
      <rect x="-45" y="-44" width="90" height="88" rx="16" fill="#e4f2f1"/>
      <use class="yht-out" href="#yht-face-2"/>
      <g class="yht-side"><use class="yht-in" href="#yht-face-${side}"/></g>
      <use class="yht-final" href="#yht-face-5"/>
    </g>
  </g>`;
}

export function yacht() {
  return `<svg viewBox="0 0 1200 600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="yht-sun" x2="0" y2="1">
        <stop stop-color="#ffe97a"/><stop offset=".72" stop-color="#ff993a"/><stop offset="1" stop-color="#ff6a3c"/>
      </linearGradient>
      <linearGradient id="yht-silk" x2="1" y2=".18">
        <stop stop-color="#bedde2"/><stop offset=".31" stop-color="#fff"/><stop offset=".83" stop-color="#fff7dc"/><stop offset="1" stop-color="#ffd89f"/>
      </linearGradient>
      <linearGradient id="yht-ivory" x2=".46" y2="1">
        <stop stop-color="#fff3ce"/><stop offset=".46" stop-color="white"/><stop offset="1" stop-color="#c6e1e9"/>
      </linearGradient>
      <clipPath id="yht-sky"><path d="M0 0H1200V360H0Z"/></clipPath>
      ${dieFaces()}
      <!-- Geometric lettering for 요트 다이스 -->
      <g id="yht-word" fill="none" stroke-width="16">
        <circle cx="47" cy="29" r="23"/>
        <path d="M30 62V89M64 62V89M0 91H94 M199 12H125V65H200M126 38H195M113 91H209
                 M303 14H256V81H305M326 0V104M326 46H349 M442 0V104
                 M465 91H561M514 1Q513 40 470 62M510 24Q533 49 556 62"/>
        <ellipse cx="389" cy="47" rx="22" ry="35"/>
      </g>
      <path id="yht-spark" d="M0-23Q2-2 17 0Q2 2 0 23Q-2 2-17 0Q-2-2 0-23" fill="#fffad7"/>
    </defs>
    <g clip-path="url(#yht-sky)">
      <circle class="yht-sun" cx="314" cy="266" r="183" fill="url(#yht-sun)"/>
      <path class="yht-cloud" fill="#fffadc" opacity=".68" d="M51 207L124 202Q145 186 165 196Q183 183 203 201L247 207Z M84 218L144 214L199 218Z M380 147L479 141L514 146Z"/>
      <path fill="#1a6380" opacity=".75" d="M23 361L99 347L135 324L162 329L187 318L273 361 M879 361L998 325L1032 329L1088 292L1152 340L1196 361Z"/>
      <path fill="#064664" d="M0 361L126 346L155 330L191 339L222 361M995 361L1061 333L1096 320L1166 357L1200 361Z"/>
      <path fill="#ffdeaa" d="M1052 339V328H1069V335H1077V316H1094V330H1109V343H1080V339ZM1121 352V339H1138V351Z"/>
      <path fill="#e75331" d="M1075 317L1085 309L1096 317ZM1118 340L1129 334L1140 340Z"/>
    </g>
    <g class="yht-gulls" fill="none" stroke="#fff6ce" stroke-width="5" stroke-linecap="round">
      <path d="M932 120Q951 114 965 128Q974 109 993 107M1002 94Q1011 89 1026 97Q1030 85 1044 82"/>
    </g>
    <path fill="#ffd067" d="M62 361L309 358L830 361L373 365L529 370L347 373L438 380L243 379L277 371L144 370L221 365Z"/>
    <g class="yht-reflection" fill="#ffdb80">
      <path d="M225 413L376 411L410 416L300 419ZM178 428L259 426L243 431ZM304 438L461 435L385 443ZM194 451L305 449L274 455ZM239 475L363 471L331 477ZM291 495L382 491L343 496Z"/>
    </g>
    <path fill="#3bbdbe" d="M17 398L153 391L221 397ZM51 445L111 438L178 442ZM54 488L187 481L121 489ZM359 461L563 452L472 463ZM429 502L707 491L529 503ZM673 471L971 462L859 471ZM769 514L1100 504L929 513ZM937 449L1187 432L1017 451ZM1088 394L1179 392L1132 397Z"/>
    <g class="yht-boat">
      <path d="M322 73L171 341M325 80L481 350" stroke="#4d5455" fill="none" stroke-width="2"/>
      <path d="M324 61V341" stroke="#083651" stroke-width="6"/>
      <path d="M323 63L267 69L323 82Z" fill="#f7442b"/>
      <g class="yht-sail">
        <path fill="url(#yht-silk)" d="M318 84Q204 200 180 307L318 321Z"/>
        <path fill="#f34b2c" d="M318 118Q284 151 256 182L239 182Q274 129 318 84Z"/>
        <path d="M216 220L318 227M193 269L318 281" stroke="#86b9c8" stroke-width="2" opacity=".44"/>
        <path fill="url(#yht-silk)" d="M331 80Q499 178 470 318Q405 288 332 325Q369 204 331 80Z"/>
        <path fill="#fff" d="M331 80Q476 183 470 318Q448 241 410 182Z"/>
        <path fill="#267d99" d="M343 279Q411 255 474 280L473 295Q407 270 339 295Z"/>
        <path fill="#e93e28" d="M338 300Q409 274 473 301L470 318Q405 288 332 325Z"/>
      </g>
      <path d="M185 311L324 326" stroke="#153e51" stroke-width="5"/>
      <path fill="#fffcdf" d="M224 355L271 329H349L388 353Z"/>
      <path fill="#1b6077" d="M258 343L274 334H301V343ZM309 343V334H344L358 343Z"/>
      <path fill="#072945" d="M149 344Q315 359 501 332L453 385Q335 415 190 386Z"/>
      <path fill="#fff6d8" d="M149 344Q315 359 501 332L480 355Q341 391 167 362Z"/>
      <path fill="#ed4332" d="M169 364Q341 394 478 357L470 366Q334 399 177 372Z"/>
      <path stroke="#123747" stroke-width="6" stroke-dasharray="9 13" d="M247 363Q311 369 405 359" fill="none"/>
      <path fill="#79e4de" d="M52 396L242 386L326 395Q408 372 440 376L482 357L472 383L503 374Q483 393 406 397L453 401L252 405Z"/>
      <path fill="#fff" d="M78 393L206 386L178 379L235 387L334 394L230 392ZM347 393Q437 379 460 369L490 351L475 376L505 367L464 388L473 378Z"/>
    </g>
    <g class="yht-title">
      <g transform="translate(525 170) skewX(-8)">
        <use href="#yht-word" y="11" stroke="#053453" stroke-width="22"/>
        <use href="#yht-word" y="5" stroke="#069093"/>
        <use href="#yht-word" stroke="#fffee8"/>
      </g>
      <path fill="#ffdd75" d="M555 309Q787 274 1055 296Q798 287 545 316Z"/>
    </g>
    ${Array.from({ length: 5 }, (_, i) => throwFive(i)).join("")}
    <g transform="translate(539 350)"><use class="yht-flash" href="#yht-spark"/></g>
    <g transform="translate(1055 343)"><use class="yht-flash" href="#yht-spark" style="animation-delay:1270ms"/></g>
  </svg>`;
}
