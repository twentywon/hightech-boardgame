"""Sports, abstract and strategy crests. All artwork uses a 120 × 36 canvas."""


def _pair(left):
    return left + f'<g transform="translate(120) scale(-1 1)">{left}</g>'


def _five(x, y, angle, size=1):
    return (f'<g transform="translate({x} {y}) rotate({angle}) scale({size})">'
            '<rect x="-10" y="-10" width="20" height="20" rx="4"/>'
            '<path d="M-9 6Q-9 9-6 9H6Q9 9 9 6V4Q8 7 5 7H-6Q-8 7-9 6" fill="currentColor"/>'
            '<g fill="#17171f"><circle r="1.9"/><circle cx="-5" cy="-5" r="1.9"/>'
            '<circle cx="-5" cy="5" r="1.9"/><circle cx="5" cy="-5" r="1.9"/>'
            '<circle cx="5" cy="5" r="1.9"/></g></g>')


def _marble(x, dark=False):
    fill = ' fill="#17171f" stroke="currentColor" stroke-width="1.5"' if dark else ''
    return (f'<g transform="translate({x} 19)"><circle r="9"{fill}/>'
            '<path fill="white" d="M-6-1Q-5-7 1-6Q-3-5-6-1"/>'
            '<path opacity=".3" fill="#17171f" d="M7-3Q8 9-5 6Q4 6 7-3"/></g>')


marks = {
    "battleship": (
        '<path d="M14 19H79L84 17H106L95 27H25Z'
        'M30 17L32 13H43L46 17ZM41 12L54 11V14H41Z'
        'M72 17L74 13H85L87 17ZM83 13L98 10V13L84 15Z'
        'M48 19V8H54V12H58V7H68V19ZM55 6V4H61V1H63V4H70V6Z"/>'
        '<path fill="#17171f" d="M60 9H67V11H60ZM72 21H88L85 23H72Z"/>'
        '<path fill="currentColor" d="M2 27L27 29H99L118 26L104 31H14ZM34 33H88L70 35H46Z"/>'
    ),
    "hexa-germ-war": (
        _pair('<path fill="currentColor" d="M18 18L23 10H32L37 18L32 26H23Z"/>'
              '<path fill="#17171f" d="M22 18L25 13H30L33 18L30 23H25Z"/>'
              '<path d="M6 18L9 14H14L16 18L14 22H9ZM35 8L38 3H44L47 8L44 13H38Z"/>')
        + '<g fill="currentColor"><circle cx="60" cy="18" r="12"/>'
        + ''.join(f'<path transform="rotate({i} 60 18)" d="M58 8L57 2H63L62 8Z"/>' for i in range(0, 360, 60))
        + '</g><path fill="#17171f" d="M53 15L59 17V20Q53 21 53 15ZM67 15L61 17V20Q67 21 67 15Z"/>'
          '<ellipse cx="56" cy="11" rx="2.5" ry="1.5"/>'
    ),
    "laser-chess": (
        '<path fill="currentColor" d="M2 26L32 23H57L73 6H106L116 9H75L59 27H24Z"/>'
        '<path d="M5 25H58L74 7H106L75 8L59 26Z"/>'
        '<path fill="#17171f" stroke="currentColor" stroke-width="2" d="M40 34L82 14L76 27L55 34Z"/>'
        '<path d="M36 34L88 9L82 15L43 34ZM54 20L43 11L56 17L60 1L61 18L69 19L61 23L56 33L54 24L43 28Z"/>'
        '<path fill="currentColor" d="M9 16L16 9H23L16 16ZM20 16L27 9H34L27 16Z"/>'
    ),
    "continent-conquest": (
        _pair(_five(28, 22, -12, .89))
        + '<circle cx="60" cy="22" r="13"/><path fill="currentColor" d="M58 11V1H76L72 5L76 8H61V11Z"/>'
          '<path fill="#17171f" d="M49 20L53 14L59 15L55 19L58 22L63 23L57 32L55 25Z'
          'M62 12L68 15L71 21L66 20L65 23L60 18Z"/>'
        + _pair('<path fill="currentColor" d="M1 16L15 18V20ZM5 23H15V25Z"/>')
    ),
    "tactical-battle": (
        _pair('<path d="M31 1L39 3L76 25L73 29L36 7Z'
              'M68 31L78 18L81 20L71 33ZM75 30L79 26L87 31L84 35Z"/>'
              '<path fill="currentColor" d="M11 22H37L41 25H20ZM25 28H43L46 31H34Z"/>')
        + '<path fill="currentColor" stroke="#17171f" stroke-width="2" d="M60 4L76 9Q76 26 60 34Q44 26 44 9Z"/>'
          '<path fill="#17171f" d="M60 8L72 12Q71 23 60 30Q49 23 48 12Z"/>'
          '<path d="M60 11L62 16L68 18L62 20L60 26L58 20L52 18L58 16Z"/>'
    ),
    "hex-conquest": (
        _pair('<path fill="currentColor" d="M6 15L21 21L22 27L8 20ZM19 13L34 19L34 24L21 18Z"/>'
              '<path d="M45 21V2H48V21ZM48 2H58L55 6L58 10H48Z"/>')
        + '<path fill="currentColor" d="M31 23L46 16H74L89 23L74 30H46Z"/>'
          '<path d="M31 26L46 33H74L89 26V29L75 35H45L31 29Z"/>'
          '<path fill="#17171f" d="M52 21V13H56V16H59V13H62V16H65V13H69V21L73 25H62V21H59V25H48Z"/>'
    ),
    "russian-roulette": (
        _pair('<path fill="currentColor" d="M5 16L35 10L32 7L43 10L36 17V14ZM14 26L38 21L41 24Z"/>')
        + '<circle cx="60" cy="18" r="17"/><circle cx="60" cy="18" r="14" fill="#17171f"/>'
          '<circle cx="60" cy="18" r="2.3"/><circle cx="60" cy="9" r="3.8" fill="currentColor"/>'
        + ''.join(f'<circle cx="60" cy="9" transform="rotate({i} 60 18)" r="3.4"/>' for i in range(60, 360, 60))
    ),
    "hex": (
        '<g transform="translate(60 18)"><path fill="currentColor" d="'
        'M-8-5L0-10L8-5V5L0 10L-8 5Z M-26 4L-18-1L-10 4V12L-18 17L-26 12Z'
        'M26-4L18 1L10-4V-12L18-17L26-12Z M-44-5L-36-10L-28-5V5L-36 10L-44 5Z'
        'M44 5L36 10L28 5V-5L36-10L44-5Z"/>'
        '<path fill="none" stroke="#17171f" stroke-width="2" d="M-36 0L-18 8L0 0L18-8L36 0"/>'
        '<g stroke="#17171f" stroke-width="1.5"><circle r="3.5"/><circle cx="-36" r="3.5"/>'
        '<circle cx="-18" cy="8" r="3.5"/><circle cx="18" cy="-8" r="3.5"/><circle cx="36" r="3.5"/></g></g>'
    ),
    "marble-push": (
        '<path d="M1 18L22 16V19ZM6 12L22 13V15ZM10 24L22 21V23Z"/>'
        + _marble(34, True) + _marble(56, True) + _marble(78, True) + _marble(103)
        + '<path fill="currentColor" d="M90 16L82 4L89 9L92 1L93 9L101 5Z'
          'M90 22L82 33L89 29L92 35L93 29L101 33Z"/>'
    ),
    "carrom": (
        '<path fill="currentColor" d="M3 22L45 14L37 10L61 13L41 26L46 19ZM26 26L49 22L43 26Z"/>'
        '<circle cx="78" cy="18" r="17"/><circle cx="78" cy="18" r="14" fill="#17171f"/>'
        '<path fill="none" stroke="currentColor" stroke-width="1.6" d="M64 21L78 34M68 12L88 29M73 5L92 21'
        'M69 28L86 7M76 33L91 15M64 21L78 4"/>'
        '<circle cx="69" cy="13" r="11" stroke="#17171f" stroke-width="1.5"/>'
        '<circle cx="69" cy="13" r="7" fill="none" stroke="#17171f" stroke-width="2"/>'
    ),
    "number-baseball": (
        _pair('<path fill="currentColor" d="M30 7Q29 1 36 2L54 13L85 30L88 28L90 31L87 35L84 34V32L51 17Z"/>')
        + '<circle cx="60" cy="18" r="16" stroke="#17171f" stroke-width="2"/>'
        + _pair('<path fill="none" stroke="#17171f" stroke-width="2" d="M50 7Q60 18 50 29M49 14L55 12M'
                '51 18H57M49 22L55 24"/><path d="M5 14L31 17V20ZM13 24L29 22V24Z"/>')
    ),
    "bowling": (
        _pair('<g transform="rotate(-34 44 20)">'
              '<path d="M39 34Q35 28 40 19Q43 14 41 9Q39 3 44 3Q49 3 47 9Q45 14 48 19Q53 28 49 34Z"/>'
              '<path fill="currentColor" d="M41 10H47V13H41ZM41 14H47V17H41Z"/></g>'
              '<path fill="currentColor" d="M3 13L32 20L33 24L12 20ZM19 26L34 27L36 31Z"/>')
        + '<path d="M60 1L63 7L71 3L67 11H53L49 3L57 7Z"/>'
          '<circle fill="currentColor" stroke="#17171f" stroke-width="2" cx="60" cy="22" r="12"/>'
          '<path d="M50 22Q50 13 60 12Q54 15 50 22Z"/>'
          '<g fill="#17171f"><circle cx="61" cy="16" r="1.8"/><circle cx="66" cy="17" r="1.8"/>'
          '<circle cx="63" cy="21" r="1.8"/></g>'
    ),
    "yacht": (
        _pair(_five(14, 24, -12, .88) + _five(36, 18, -6))
        + _five(60, 13, 0, 1.2)
        + '<path fill="currentColor" d="M33 34L51 30L60 33L69 30L87 34L69 33L60 35L51 33Z"/>'
    ),
}
