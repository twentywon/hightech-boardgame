"""Card and dice title ornaments in a 120 × 36 frame."""


def _pair(left):
    return left + f'<g transform="translate(120) scale(-1 1)">{left}</g>'


_spade = 'M0-7C-2-4-7-2-7 1C-7 5-3 6-1 3L-3 7H3L1 3C3 6 7 5 7 1C7-2 2-4 0-7Z'
_heart = 'M0 7C-14-2-4-10 0-4C4-10 14-2 0 7Z'
_diamond = 'M0-7L6 0L0 7L-6 0Z'
_club = 'M-3-2A4 4 0 1 1 3-2C10-3 8 8 1 3L3 7H-3L-1 3C-8 8-10-3-3-2Z'


def _card(x, y, symbol, turn=0, size=1, accent=False):
    tint = ' fill="currentColor"' if accent else ''
    return (f'<g transform="translate({x} {y}) rotate({turn}) scale({size})">'
            f'<rect x="-10" y="-14" width="20" height="28" rx="3"{tint}/>'
            f'<path fill="#17171f" d="{symbol}"/></g>')


marks = {
    "spider": (
        _pair('<path d="M2 17L26 15L35 3L31 15L40 17L30 19L35 33L25 20Z"/>'
              '<path fill="currentColor" d="M57 16L46 6L43 1L42 9L53 19L37 10L34 15L51 20'
              'L38 22L36 31L41 25L51 23L45 29L46 35L57 24Z"/>')
        + '<path d="M60 1C57 6 50 8 50 14Q50 19 54 21C46 37 74 37 66 21Q70 19 70 14C70 8 63 6 60 1Z"/>'
          '<path fill="#17171f" d="M60 6L66 14L60 20L54 14Z"/>'
          '<circle fill="#17171f" cx="57" cy="26" r="1.8"/><circle fill="#17171f" cx="63" cy="26" r="1.8"/>'
    ),
    "indian-poker": (
        _pair('<path fill="currentColor" d="M12 20H36V25H12ZM9 28H33V33H9Z"/>'
              '<ellipse cx="24" cy="15" rx="12" ry="3"/>'
              '<path d="M4 7H13L8 10ZM37 3L41 10L36 8Z"/>')
        + _card(60, 11, _spade, size=.71)
        + '<rect x="42" y="18" width="36" height="17" rx="8" fill="currentColor"/>'
          '<rect x="45" y="20" width="30" height="12" rx="6" fill="#17171f"/>'
          '<path d="M52 23H56V29H52ZM64 23H68V29H64Z"/>'
    ),
    "one-card": (
        _pair('<path fill="currentColor" d="M4 18L33 14L38 20ZM19 5L34 9L35 12ZM12 31L36 23L34 27Z"/>')
        + '<path d="M48 4L52 5L43 25L53 32L37 26ZM75 7L82 12L73 32L63 33L74 29L77 14Z"/>'
          '<path fill="currentColor" d="M54 3L59 3L50 30L45 28Z"/>'
        + _card(63, 18, _diamond, 12)
    ),
    "old-maid": (
        _card(18, 21, _heart, -22, .75) + _card(102, 21, _spade, 22, .75)
        + _pair('<path fill="currentColor" d="M33 11Q40-2 55 11L60 1V20H42Q42 9 33 11Z"/>'
                '<circle cx="32" cy="13" r="3.5"/>')
        + '<path d="M42 16Q60 11 78 16L72 29L60 35L48 29Z"/>'
          '<path fill="#17171f" d="M47 18L57 20L54 23L50 22ZM73 18L63 20L66 23L70 22Z'
          'M51 25Q60 29 69 25Q60 36 51 25Z"/>'
    ),
    "klondike": (
        # Seven columns with the face-up ace on the fourth pile.
        _pair(''.join(f'<path fill="currentColor" d="M{x} {y}h12v4H{x}z"/>'
                      f'<rect x="{x}" y="{y+6}" width="12" height="14" rx="2"/>'
                      for x, y in [(3, 14), (18, 10), (33, 6)]))
        + _card(60, 17, _spade, size=1.14)
    ),
    "freecell": (
        # One cell freed by sending a card across to the suit piles.
        '<path fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" '
        'd="M3 16H14V31H3ZM18 16H29V31H18ZM33 16H44V31H33ZM48 16H59V31H48Z"/>'
        '<path fill="currentColor" d="M28 12Q45-3 65 8Q48 3 28 12ZM87 9L99 9L97 5L108 10L97 14L99 11Z"/>'
        + _card(76, 11, _spade, 15, .62)
        + ''.join(_card(72 + 13*i, 26, suit, size=.56, accent=i in (1, 2))
                  for i, suit in enumerate((_club, _diamond, _heart, _spade)))
    ),
    "hula": (
        _pair('<path fill="currentColor" d="M3 12Q13 21 25 15L22 22Q10 23 3 12Z"/>'
              '<path d="M10 28L23 25L20 28Z"/>'
              + _card(37, 20, _heart, -15, .9))
        + _card(60, 16, _heart, size=1.02, accent=True)
    ),
    "world-tour": (
        '<circle cx="60" cy="18" r="17" fill="currentColor"/>'
        '<path fill="#17171f" d="M44 14L52 6L58 9L54 13L55 17L63 19L65 23L58 32L55 25L51 22L52 18Z'
        'M64 6L71 8L75 17L71 21L66 16L62 15L65 11Z"/>'
        '<path d="M35 14Q1 38 79 15Q50 31 25 30C10 29 15 20 35 14Z"/>'
        '<path d="M79 7L86 11L91 9L82 2L89 1L99 7Q112 4 116 8L99 14L92 25L87 26L91 15L82 17L75 8Z"/>'
        '<path fill="currentColor" d="M11 4L13 9L18 11L13 13L11 18L9 13L4 11L9 9Z"/>'
    ),
    "royal-game-of-ur": (
        _pair('<path d="M6 26L22 5L37 26L23 33Z"/>'
              '<path fill="#17171f" d="M22 11L23 30L10 25Z"/>'
              '<circle cx="22" cy="7" r="4" fill="currentColor"/>')
        + '<rect x="44" y="2" rx="3" width="32" height="32"/><rect x="46" y="4" width="28" height="28" fill="#17171f"/>'
        + ''.join(f'<path transform="rotate({angle} 60 18)" fill="currentColor" d="M60 17L56 9L60 5L64 9Z"/>'
                  for angle in range(0, 360, 45))
        + '<circle cx="60" cy="18" r="4"/>'
    ),
    "backgammon": (
        _pair('<path fill="currentColor" d="M3 2H15L9 34ZM27 2H39L33 34Z"/>'
              '<path d="M15 34H27L21 2Z"/>'
              '<circle cx="9" cy="8" r="5" fill="#17171f"/><circle cx="9" cy="19" r="5" fill="#17171f"/>'
              '<circle cx="33" cy="8" r="5" fill="#17171f"/>')
        + '<g transform="rotate(-14 49 20)"><rect x="40" y="11" width="18" height="18" rx="3"/>'
          '<path fill="#17171f" d="M43 14H47V18H43ZM51 22H55V26H51Z"/></g>'
          '<g transform="rotate(14 71 14)"><rect x="62" y="5" width="18" height="18" rx="3" fill="currentColor"/>'
          '<circle cx="71" cy="14" r="3" fill="#17171f"/></g>'
    ),
    "snakes-and-ladders": (
        '<path fill="none" stroke="#fffcee" stroke-width="4" d="M35 34L62 2M59 34L86 2'
        'M55 10H79M48 18H72M41 26H65"/>'
        '<path fill="currentColor" d="M3 22Q18-1 38 13C50 21 65 38 78 12Q85 1 99 9L107 17'
        'Q99 25 85 20C65 50 43 23 30 17Q17 11 3 22Z"/>'
        '<circle cx="94" cy="12" r="2.4" fill="#17171f"/>'
        '<path fill="currentColor" d="M104 17L111 15L117 11L115 16L118 21L111 18Z"/>'
    ),
    "ludo": (
        _pair('<circle cx="24" cy="10" r="8"/><path d="M12 30Q21 18 20 15H28Q27 18 36 30L34 33H14Z"/>'
              '<path fill="currentColor" d="M2 16H9V23H2ZM39 16H46V23H39Z"/>')
        + '<path fill="currentColor" d="M46 4H74L60 18ZM46 32H74L60 18Z"/>'
          '<path d="M46 4V32L60 18ZM74 4V32L60 18Z"/>'
          '<path fill="#17171f" d="M60 10L63 15L69 16L64 20L65 26L60 23L55 26L56 20L51 16L57 15Z"/>'
    ),
}
