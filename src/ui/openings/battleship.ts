// Bearings are clockwise from north, matching the sweep from -120° to 360°.
function contact(bearing: number, distance: number) {
  const fraction = (bearing + 120) / 480;
  return `<g transform="rotate(${bearing}) translate(0 -${distance})" style="--bts-fraction:${fraction}">
    <circle class="bts-echo" r="12" stroke="#ffb06a" stroke-width="2"/>
    <use href="#bts-contact" class="bts-ping"/>
  </g>`;
}

/** A painted broadside and radar contacts. Nothing is derived from the players' fleets. */
export function battleship(): string {
  return `<svg viewBox="0 0 1200 600" xmlns="http://www.w3.org/2000/svg">
    <title>배틀십</title>
    <defs>
      <linearGradient id="bts-beam" x1="0" y1="0" x2="1" y2=".65">
        <stop stop-color="#56ffdb" stop-opacity="0"/><stop offset="1" stop-color="#56ffdb" stop-opacity=".48"/>
      </linearGradient>
      <linearGradient id="bts-steel" x2="0" y2="1">
        <stop stop-color="#eaf9fd"/><stop offset=".6" stop-color="#86b2c8"/><stop offset="1" stop-color="#416988"/>
      </linearGradient>
      <linearGradient id="bts-hull" x1="0" y1="0" x2=".15" y2="1">
        <stop stop-color="#9cbed0"/><stop offset=".68" stop-color="#497595"/><stop offset="1" stop-color="#204061"/>
      </linearGradient>
      <linearGradient id="bts-title" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".63" stop-color="#e6fffb"/><stop offset="1" stop-color="#87dbe6"/>
      </linearGradient>
      <g id="bts-gun">
        <path d="M0 0v-7h56v7" fill="#294965"/>
        <path d="M28-15l53-22m-44 24 46-18" stroke="#557e99" stroke-width="5"/>
        <path d="M28-17l53-22m-44 24 46-18" stroke="#e5f8ff" stroke-width="2"/>
        <path d="M4-7l6-16h28l11 6 4 10" fill="url(#bts-steel)"/>
        <path d="M33-7l5-16 11 6 4 10" fill="#254761"/>
      </g>
      <g id="bts-contact">
        <circle r="7" fill="#ff6747"/><circle r="3" fill="#fff4bd"/>
        <circle r="12" stroke="#ff9877" fill="none" stroke-width="1.5"/>
      </g>
      <!-- Cut lettering, 배 / 틀 / 십 -->
      <path id="bts-word" fill-rule="evenodd" d="
        M0 4h14v28h21V4h14v85H0Z M14 46v29h21V46Z
        M60 1h14v36h11V0h14v103H85V52H74v47H60Z
        M119 1h86v11h-71v5h68v10h-68v5h72v11h-87Z
        M112 48h100v11H112Z M119 64h86v24h-71v5h73v11h-88V79h71v-5h-71Z
        M252 1h17q0 25 27 37l-9 12q-17-8-26-23-8 16-27 24l-9-12q27-12 27-38Z
        M304 0h15v51h-15Z M236 56h15v12h53V56h15v48h-83Z M251 80v12h53V80Z"/>
    </defs>

    <g transform="translate(600 300)" fill="none" stroke="#50e7da">
      <g class="bts-dial">
        <circle r="269" stroke-opacity=".48" stroke-dasharray="1.8 7.59" stroke-width="8"/>
        <circle r="269" stroke-dasharray="3 67.42" stroke-width="14"/>
        <circle r="256" stroke-width="2" opacity=".65"/>
        <circle r="188" opacity=".48"/><circle r="122" opacity=".42"/>
        <path d="M-435 0H435M0-256V256M-181-181l362 362m0-362-362 362" opacity=".33"/>
        <path d="M-425-7V7m55-14V7m740-14V7m55-14V7" stroke-width="3"/>
        <g class="bts-sweep">
          <path d="M0 0l-221.7-128A256 256 0 0 1 0-256Z" fill="url(#bts-beam)" stroke="none"/>
          <path d="M0 0V-256" stroke="#a5ffde" stroke-width="3"/>
        </g>
        ${contact(-36, 228)}
        ${contact(36, 214)}
        ${contact(168, 221)}
      </g>
    </g>

    <g class="bts-ship">
      <!-- Bridge, antennae, funnel and deck guns -->
      <path fill="#173655" d="M402 249l15-42 77-5 10-32 62-11 70 13 23 42 71 4 9 21Z"/>
      <path d="M500 195l-11-46h-42l13 52" fill="url(#bts-steel)"/>
      <path d="M446 157l-3-12h46l3 12" fill="#132d48"/>
      <path d="M431 215h72v-24h-58Zm70-39 14-16h43v34h-57" fill="#84a5c0"/>
      <path d="M557 172l12-79 13 77m-25-41h57m-88 19h77M569 92V61" fill="none" stroke="#b1dfea" stroke-width="4"/>
      <path d="M569 67c-21-11-33 10-56-2l12 12-10 10c22 9 33-12 54-2Z" fill="#ff6746"/>
      <path d="M546 102l44-10 2 10-44 10Zm47 67 12-43h8l8 43Z" fill="url(#bts-steel)"/>
      <path d="M542 224l14-57 21-11h66l-12 22 19 43" fill="url(#bts-steel)"/>
      <path d="M603 219l11-40 17-1 19 43" fill="#345876"/>
      <path d="M551 177l-2-15h102l-5 14Z" fill="#c4e4ed"/>
      <path d="M552 168h95" stroke="#102b47" stroke-dasharray="10 3" stroke-width="7"/>
      <path d="M605 168h25" stroke="#ffca56" stroke-dasharray="10 3" stroke-width="5"/>
      <path d="M472 229v-24h47v-15h74v33Z" fill="url(#bts-steel)"/>
      <path d="M523 200h57" stroke="#24445f" stroke-dasharray="6 6" stroke-width="6"/>
      <use href="#bts-gun" transform="translate(414 232) scale(-.85 .85)"/>
      <use href="#bts-gun" x="649" y="216"/><use href="#bts-gun" x="731" y="213"/>
      <!-- Faceted hull and waterline -->
      <path d="M307 233l343-14 19-9 219-25-54 99-67 17-409-8Z" fill="url(#bts-hull)"/>
      <path d="M307 233l343-14 19-9 219-25-75 34-480 26Z" fill="#cbecf3"/>
      <path d="M332 245l140-8-43 45-71 5Zm180-10 76-4-21 21-75 3Zm151-8 146-7-102 71Z" fill="#335574"/>
      <path d="M813 219l75-34-54 99-64 10Z" fill="#143254"/>
      <path d="M385 255l253-14" stroke="#172c47" stroke-width="6" stroke-dasharray="6 13"/>
      <path d="M387 284l453-14-7 16-416 11Z" fill="#ee5443"/>
      <path d="M666 241l34-2m-28 9 22-1" stroke="#e5fdff" stroke-width="4"/>
      <!-- Bow spray moves independently of the bridge. -->
      <g class="bts-spray">
        <path d="M215 307l162-23-48-20q83 5 123 27l270-9 64-16-14-10q33-1 52 7 27-31 68-34l-24 26 65-11-31 30 94 17-213 31-410 4Z" fill="#1598b6"/>
        <path d="M302 296l88-9-31-15q51 7 94 25l273-7 83-16-18-8 36 5 49-31-23 30 54-14-34 26 67 4-112 9-103 11-326 4Z" fill="#8bf1f3"/>
        <path d="M416 304l268-8 98-3 61-23-22 19 63-10-29 13-40 8-152 6-49 7Z" fill="white"/>
        <path d="M856 251l42-42-29 37Zm48 13 45-14-34 18Zm-138 12-37-10 24 11Z" fill="#d9ffff"/>
        <path d="M895 235h1m18-12h2m-150 41h2m-442 16h3m499-31h1" stroke="#edffff" stroke-width="7" stroke-linecap="round"/>
      </g>
    </g>

    <g class="bts-lock">
      <path d="M327 371v-34h43m463 0h42v34m-548 76v34h43m463 0h42v-34" stroke="#ff7251" fill="none" stroke-width="6"/>
      <g transform="translate(393 340) scale(1.36 1.27) skewX(-7)">
        <use href="#bts-word" fill="#052038" stroke="#052038" stroke-width="12" y="5"/>
        <use href="#bts-word" fill="#2c8b9f" y="5"/>
        <use href="#bts-word" fill="url(#bts-title)"/>
      </g>
    </g>
  </svg>`;
}
