# Opening title artwork

Each title is a standalone SVG illustration. The Korean words are outlines, so there is no runtime font dependency or system font substitution. The letterforms, small emblems and their keylines are drawn together. No individual font files are distributed.

To change a design, edit `DESIGNS` in `make.py` and the corresponding ornament in `classic.py`, `modern.py`, `table.py` or `deck.py`. Use the final frame of the film to choose the corner. The two letters specify top or bottom and left or right. A slash in the name is a line break. Only one title is mounted at a time.

To regenerate, install Python 3 and fontTools, put the six TTF files listed in `FACES` in one local folder and run `python3 -B tools/opening-titles/make.py /path/to/fonts` at the project root. The generated SVGs are tracked in `src/assets/opening-titles`. Ordinary builds do not need Python or network access for these graphics.

The title artwork uses the following typefaces from Google Fonts under the SIL Open Font License 1.1. Each linked directory includes its license and copyright information.

- [Nanum Brush Script](https://github.com/google/fonts/tree/main/ofl/nanumbrushscript) by NHN Corporation
- [Gowun Batang](https://github.com/google/fonts/tree/main/ofl/gowunbatang) by the Gowun Batang Project Authors
- [Black Han Sans](https://github.com/google/fonts/tree/main/ofl/blackhansans) by the Black Han Sans Project Authors
- [Gugi](https://github.com/google/fonts/tree/main/ofl/gugi) by TAE System & Typefaces Co.
- [Jua](https://github.com/google/fonts/tree/main/ofl/jua) by the Jua Project Authors
- [Do Hyeon](https://github.com/google/fonts/tree/main/ofl/dohyeon) by the Do Hyeon Project Authors
