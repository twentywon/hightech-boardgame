"""Rebuild the game title illustrations with python3 -B make.py /path/to/fonts.

Needs fontTools. Use the OFL fonts in google/fonts (ofl/<family>/<filename>.ttf).
Only the finished illustrations, including outlines of each title, ship in the game.
"""
from functools import lru_cache
from pathlib import Path
import sys
from xml.etree import ElementTree

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

import classic
import deck
import modern
import table

ROOT = Path(__file__).resolve().parents[2] / "src/assets/opening-titles"
MARKS = {**classic.marks, **modern.marks, **table.marks, **deck.marks}
# Font filename, keyline, optical boldening, slant. A separate cut for each mood.
FACES = {
    "brush": ("NanumBrushScript-Regular", 8, 2, -6),
    "royal": ("GowunBatang-Bold", 7, 1, 0),
    "block": ("BlackHanSans-Regular", 10, 0, 0),
    "race": ("BlackHanSans-Regular", 10, 0, -12),
    "chip": ("Gugi-Regular", 8, .8, 0),
    "round": ("Jua-Regular", 10, .6, 0),
    "sport": ("DoHyeon-Regular", 9, 1, -8),
}
# Corner chosen for the negative space in the last shot. A slash denotes a line break.
DESIGNS = {
    "spider": ("스파이더", "tl", "chip", "9ceaff", "17254e"),
    "indian-poker": ("인디언 포커", "br", "block", "ffc568", "4a1435"),
    "old-maid": ("도둑잡기", "tl", "round", "ffcc67", "541030"),
    "hula": ("훌라", "tl", "sport", "ff858e", "491533"),
    "one-card": ("원카드", "bl", "race", "fff173", "192756"),
    "klondike": ("클론다이크", "br", "royal", "ffd97e", "222214"),
    "freecell": ("프리셀", "tl", "block", "88ffe2", "093e48"),
    "world-tour": ("세계마블", "br", "round", "ffdf67", "122f5e"),
    "ludo": ("루도", "bl", "round", "fff284", "16236b"),
    "snakes-and-ladders": ("뱀과 사다리", "tr", "sport", "a8fc57", "142e32"),
    "backgammon": ("백개먼", "tr", "royal", "ffcf78", "511517"),
    "royal-game-of-ur": ("우르/왕실 게임", "tr", "royal", "ffdd66", "102e63"),
    "gomoku": ("오목", "tl", "brush", "ffb24c", "331609"),
    "reversi": ("리버시", "br", "block", "56ffd3", "032e2c"),
    "chess": ("체스", "bl", "royal", "ffcd64", "291126"),
    "yacht": ("요트 다이스", "tl", "race", "fff175", "1a2645"),
    "janggi": ("장기", "bl", "brush", "ff9661", "511705"),
    "yut-nori": ("윷놀이", "br", "brush", "ffca50", "58220c"),
    "hexa-germ-war": ("헥사 세균전", "tl", "chip", "72fff0", "172955"),
    "nine-men's-morris": ("나인 멘스/모리스", "tl", "royal", "ffd377", "361708"),
    "gonu": ("고누", "br", "brush", "b3e6dc", "152321"),
    "checkers": ("체커", "bl", "sport", "ffcd3d", "561327"),
    "dots-and-boxes": ("닷츠 앤/박시스", "bl", "round", "ff8070", "162b63"),
    "hex": ("헥스", "tr", "chip", "ff9974", "19305c"),
    "mancala": ("만칼라", "tl", "round", "ffdc50", "093262"),
    "battleship": ("배틀십", "bl", "sport", "6fddff", "051f44"),
    "four-in-a-row": ("사목", "br", "block", "ffd12e", "082567"),
    "twist-five": ("돌림 오목", "bl", "sport", "ffce69", "471809"),
    "hare-and-hounds": ("토끼와/사냥개", "bl", "round", "fff08a", "234220"),
    "fox-and-geese": ("여우와 거위", "br", "round", "ffaf40", "59200c"),
    "hnefatafl": ("바이킹 체스", "bl", "royal", "ffe170", "291b0d"),
    "game-of-the-amazons": ("아마존스", "bl", "royal", "fee07e", "143120"),
    "number-baseball": ("숫자야구", "bl", "sport", "ffff79", "132953"),
    "wall-race": ("길막기", "tl", "block", "ffce43", "4a160d"),
    "dominoes": ("도미노", "tr", "block", "78f6cc", "091d25"),
    "alkkagi": ("알까기", "bl", "race", "ffe059", "562008"),
    "carrom": ("카롬", "br", "sport", "ffbc42", "441724"),
    "tile-rummy": ("루미큐브", "tr", "round", "ffb243", "103674"),
    "chinese-checkers": ("차이니즈/체커", "bl", "round", "ffe865", "651238"),
    "tic-tac-toe": ("틱택토", "br", "round", "ff8064", "172e66"),
    "go": ("바둑", "bl", "brush", "ffdfab", "201915"),
    "bowling": ("볼링", "tl", "race", "7ffaff", "500f62"),
    "nim": ("님 게임", "tl", "round", "ffc362", "3e1e0c"),
    "laser-chess": ("레이저 체스", "tl", "chip", "67fafe", "101e42"),
    "number-code": ("다빈치 코드", "bl", "royal", "8bffd9", "05271d"),
    "continent-conquest": ("주사위 대륙/쟁탈전", "br", "block", "ffe65a", "321e43"),
    "tactical-battle": ("택틱스코어", "bl", "race", "ff9738", "300e25"),
    "hex-conquest": ("헥스 정복전", "br", "block", "ffbb58", "17264a"),
    "marble-push": ("구슬/밀어내기", "tr", "sport", "fce895", "331c19"),
    "russian-roulette": ("러시안 룰렛", "bl", "royal", "ffa870", "340a1b"),
}


@lru_cache(None)
def face(file):
    return TTFont(Path(sys.argv[1]) / (file + ".ttf"), recalcTimestamp=False)


def lettering(text, font, width, height):
    """Fit the visible ink rather than the font's em square in the title area."""
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()

    def draw(pen):
        x = 0
        for char in text:
            glyph = glyphs[cmap[ord(char)]]
            glyph.draw(TransformPen(pen, (1, 0, 0, 1, x, 0)))
            x += glyph.width if char != ' ' else .26 * font['head'].unitsPerEm

    bounds = BoundsPen(glyphs)
    draw(bounds)
    x0, y0, x1, y1 = bounds.bounds
    scale = min(width / (x1 - x0), height / (y1 - y0))
    dx, dy = -scale * (x0 + x1) / 2, scale * y1
    # Draw at 10x so that path coordinates are compact integers.
    path = SVGPathPen(glyphs, ntos=lambda x: str(round(x * 10)))
    draw(TransformPen(path, (scale, 0, 0, -scale, dx, dy)))
    return path.getCommands(), round(scale * (y1 - y0))


def illustration(kind, label, corner, style, light, dark):
    file, outline, bold, slant = FACES[style]
    rows = label.split("/")
    accent, ink = "#" + light, "#" + dark
    edge = f'fill="{ink}" stroke="{ink}" stroke-linejoin="round"'
    mark = " ".join(MARKS[kind].split())
    defs = [
        f'<linearGradient id="t-face" x2="0" y2="1"><stop stop-color="#fffffa"/>'
        f'<stop offset=".46" stop-color="#fffef5"/><stop offset="1" stop-color="{accent}"/></linearGradient>',
        f'<g id="t-symbol">{mark}</g>',
    ]
    # The outline behind the ornament keeps fine details clear over the 3D board.
    body = [
        f'<g transform="translate(93 7) scale(1.45)" color="{accent}">'
        f'<use href="#t-symbol" {edge} stroke-width="4.5"/><use href="#t-symbol" fill="#fffcee"/></g>'
    ]
    y = 73
    for index, row in enumerate(rows):
        small = index < len(rows) - 1
        path, height = lettering(row, face(file), 256 if small else 323,
                                 52 if small else 127 if style == "brush" else 107)
        ref = f't-row-{index}'
        defs.append(f'<path id="{ref}" d="{path}" transform="scale(.1)"/>')
        fill = accent if small else 'url(#t-face)'
        depth = 3 if small or style in ("brush", "royal") else 6
        body.append(
            f'<g transform="translate({180 + slant * height * .009:.1f} {y}) skewX({slant})">'
            f'<use href="#{ref}" {edge} stroke-width="{outline * 10}" y="{depth}"/>'
            f'<use href="#{ref}" {edge} stroke-width="{outline * 10}"/>'
            f'<use href="#{ref}" fill="{fill}" stroke="{fill}" stroke-width="{bold * 10}"/></g>'
        )
        y += height + 13
    name = label.replace("/", " ")
    return "\n".join([
        f'<svg class="opening-title" aria-label="{name}" data-corner="{corner}" '
        f'viewBox="0 0 360 {y}" xmlns="http://www.w3.org/2000/svg">',
        "<defs>", *defs, "</defs>", *body, "</svg>", ""
    ])


if __name__ == "__main__":
    assert set(MARKS) == set(DESIGNS)
    ROOT.mkdir(exist_ok=True)
    for key, params in DESIGNS.items():
        svg = illustration(key, *params)
        ElementTree.fromstring(svg)
        (ROOT / f'{key}.svg').write_text(svg, encoding="utf-8")
