"""Tabletop ornaments. All geometry is in the same 120 × 36 frame."""


def circle(x, y, r, color="currentColor"):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/>'


def spots(xs, y, r, color="currentColor"):
    return "".join(circle(x, y, r, color) for x in xs)


def reflect(left):
    return left + f'<g transform="translate(120) scale(-1 1)">{left}</g>'


ink = "#17171f"
marks = {
    "reversi": (
        circle(20, 20, 14, "ivory") + circle(20, 20, 11, ink)
        + '<ellipse cx="60" cy="15" rx="13" ry="4" transform="rotate(-28 60 15)"/>'
        + '<path d="M48 10Q54 0 70 3l-3-3 11 5-12 4 4-4Q59 3 48 10Z" fill="currentColor"/>'
        + '<path d="M49 24Q65 22 73 11Q70 23 49 24Z" fill="#17171f"/>' + circle(100, 20, 14, "ivory")
    ),
    "dots-and-boxes": (
        '<path stroke="currentColor" stroke-width="3" fill="none" d="M5 30H115V6H30V30M60 6V30M90 6V30"/>'
        '<path d="M36 11H54V25H36ZM66 11H84V25H66Z" fill="currentColor"/>'
        + spots((30, 60, 90, 115), 6, 4, "ivory") + spots((5, 30, 60, 90, 115), 30, 4, "ivory")
    ),
    "four-in-a-row": (
        spots((15, 45, 75, 105), 18, 12)
        + '<path d="M0 18H120" stroke="ivory" stroke-width="3"/>'
        + spots((15, 45, 75, 105), 18, 4, "ivory")
    ),
    "wall-race": (
        '<path fill="currentColor" d="M6 32V12H18V7H1V32ZM11 23H32V4H27V18H11ZM114 4V24H102V29H119V4ZM109 13H88V32H93V18H109Z"/>'
        '<path d="M26 29H49Q54 25 56 14H64Q66 25 71 29H94V33H26Z"/>' + circle(60, 9, 8, "ivory")
    ),
    "hare-and-hounds": (
        '<path d="M50 16Q38 3 46 1Q50 0 55 13Q54 3 59 2Q66 4 59 16Q70 30 57 34H48Q33 27 50 16Z"/>'
        + circle(47, 23, 2, ink) + circle(58, 23, 2, ink)
        + '<path fill="currentColor" d="M74 23Q82 13 90 23Q102 33 92 32Q82 29 72 32Q62 33 74 23Z"/>'
        + spots((76, 86), 10, 4) + spots((68, 96), 16, 3)
        + '<path d="M3 31L31 28L32 32ZM115 32L102 28V32ZM16 20L35 19V22Z"/>'
    ),
    "fox-and-geese": (
        '<path fill="currentColor" d="M40 1L54 9H66L80 1L76 24L60 35L44 24Z"/>'
        '<path d="M43 17Q55 18 60 31Q65 18 77 17L76 24L60 35L44 24Z"/>'
        + spots((53, 67), 17, 2, ink) + circle(60, 30, 3, ink)
        + reflect('<path d="M3 25Q19 22 21 14Q24 2 32 11L39 14L31 16Q30 35 9 31Z"/>' + circle(28, 12, 1.5, ink))
    ),
    "tile-rummy": (
        reflect('<rect x="19" y="6" width="22" height="27" rx="4" transform="rotate(-12 30 20)"/>'
                '<path fill="#17171f" d="M23 14L36 11L32 27L28 28L31 16L24 18Z"/>')
        + '<rect x="47" y="2" width="26" height="31" rx="4" fill="currentColor"/>'
        + circle(60, 18, 10, ink) + spots((56, 64), 15, 1.5, "ivory")
        + '<path d="M54 19Q60 24 66 19Q60 30 54 19Z"/>'
    ),
    "dominoes": (
        reflect('<rect x="2" y="6" width="48" height="24" rx="4"/><path stroke="#17171f" stroke-width="2" d="M26 9V27"/>'
                + spots((9, 19, 33, 43), 13, 2.7, ink) + spots((9, 19, 33, 43), 23, 2.7, ink)
                + circle(14, 18, 2.7, ink)) + '<path fill="currentColor" d="M60 5L66 18L60 31L54 18Z"/>'
    ),
    "tic-tac-toe": (
        reflect('<path d="M10 5L36 31M36 5L10 31" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>')
        + '<circle cx="60" cy="18" r="13" fill="none" stroke="ivory" stroke-width="7"/>'
    ),
    "mancala": (
        reflect('<path d="M2 10Q26 26 51 10Q45 49 2 10Z"/>'
                + spots((21, 36), 11, 6) + circle(28, 4, 3, "ivory"))
        + circle(60, 27, 7) + circle(60, 13, 4, "ivory")
    ),
    "number-code": (
        reflect('<rect x="19" y="9" width="21" height="24" rx="3"/><path stroke="#17171f" stroke-width="4" d="M24 21H35"/>')
        + '<path fill="none" stroke="currentColor" stroke-width="5" d="M51 15V12A9 9 0 1 1 69 12V15"/>'
        '<rect x="45" y="14" width="30" height="20" rx="3" fill="currentColor"/>'
        + circle(60, 22, 4, ink) + '<path d="M58 23H62L64 31H56Z" fill="#17171f"/>'
    ),
    "twist-five": (
        '<path fill="currentColor" d="M22 32A14 14 0 1 1 38 12L42 6L43 22L28 16L35 15A10 10 0 1 0 22 26Z'
        'M98 4A14 14 0 1 1 82 24L78 30L77 14L92 20L85 21A10 10 0 1 0 98 10Z"/>'
        + spots((54, 66), 12, 5, "ivory") + spots((54, 66), 24, 5, "ivory")
    ),
    "nim": (
        '<path fill="currentColor" d="M7 25H113V32H7ZM18 21V4H22V21ZM98 21V4H102V21Z"/>'
        + ''.join(f'<ellipse cx="{x}" cy="{20-i*7}" rx="11" ry="3"/>' for x, count in [(34, 1), (60, 3), (86, 2)] for i in range(count))
    ),
}
