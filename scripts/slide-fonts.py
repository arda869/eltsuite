"""The lesson's fonts, cut for PowerPoint, and how wide their letters are.

PowerPoint can only carry plain cuts of a font in a file (regular, bold, italic), so these are made from the
fonts the lesson itself uses, at the size and weights it uses them. Run by hand when one of those changes:

  pip install fonttools brotli
  npm pack @fontsource-variable/fraunces @fontsource/karla @fontsource/kalam   (unpacked in FOLDER)
  python3 scripts/slide-fonts.py FOLDER

It writes public/fonts/slides/*.ttf and prints the rows of WIDTHS in src/slides/metrics.ts.
All of them are under the SIL Open Font License; none has a reserved name (public/fonts/slides/OFL.txt).
"""
import glob, os, re, sys, tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS, OUT = os.path.join(ROOT, 'public/fonts'), os.path.join(ROOT, 'public/fonts/slides')
CHARS = re.search(r"const CHARS = '((?:\\.|[^'\\])*)'", open(os.path.join(ROOT, 'src/slides/metrics.ts'), encoding='utf-8').read()).group(1)
CHARS = re.sub(r'\\u([0-9a-f]{4})', lambda m: chr(int(m.group(1), 16)), CHARS).replace("\\'", "'").replace('\\\\', '\\')


def cut(font, family, style):
    """One cut: only the letters we have widths for, with names PowerPoint pairs up."""
    s = subset.Subsetter(subset.Options(layout_features=['kern', 'mark', 'mkmk', 'ccmp'], notdef_outline=True, name_IDs=['*'], hinting=False, glyph_names=False))
    s.populate(text=CHARS)
    s.subset(font)
    bold, italic = style == 'Bold', style == 'Italic'
    names = font['name']
    kept = {i: names.getDebugName(i) for i in (0, 5, 13, 14)}
    names.names = []
    for i, t in {**kept, 1: family, 2: style, 3: f'ELT Suite slides: {family} {style}', 4: family if style == 'Regular' else f'{family} {style}', 6: f'{family}-{style}'}.items():
        if t: names.setName(t, i, 3, 1, 0x409)
    font['OS/2'].usWeightClass = 700 if bold else 400
    font['OS/2'].fsType = 0  # may be put in a document
    font['OS/2'].fsSelection = (font['OS/2'].fsSelection & ~0b1100001) | (0b100000 if bold else 1 if italic else 0b1000000)
    font['head'].macStyle = 1 if bold else 2 if italic else 0
    if 'STAT' in font: del font['STAT']
    font.flavor = None
    font.save(os.path.join(OUT, f"{family.replace(' ', '')}-{style}.ttf"))


def joined(paths, axes=None):
    """The Latin part of a font and the rest of its letters, as one font."""
    with tempfile.TemporaryDirectory() as d:
        parts = []
        for i, p in enumerate(paths):
            f = TTFont(p)
            if axes: f = instantiateVariableFont(f, axes)
            for t in ('STAT', 'GSUB', 'GPOS', 'GDEF', 'MVAR', 'avar'):
                if t in f: del f[t]
            f.flavor = None
            f.save(os.path.join(d, f'{i}.ttf')); parts.append(os.path.join(d, f'{i}.ttf'))
        m = Merger().merge(parts)
        m.save(os.path.join(d, 'all.ttf'))
        return TTFont(os.path.join(d, 'all.ttf'), lazy=False)


def b36(n):
    d = '0123456789abcdefghijklmnopqrstuvwxyz'
    n = max(0, min(1295, n))
    return d[n // 36] + d[n % 36]


def widths(path):
    f = TTFont(path); cmap, hmtx, em = f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm
    return ''.join(b36(round(hmtx[cmap[ord(c)]][0] * 1000 / em)) if ord(c) in cmap else '--' for c in CHARS)


if __name__ == '__main__':
    src = sys.argv[1]
    find = lambda name: [glob.glob(os.path.join(src, '**', name.replace('latin', part)), recursive=True)[0] for part in ('latin', 'latin-ext')]
    os.makedirs(OUT, exist_ok=True)
    # As on screen: 17 to 18 px, half soft; what is bold in a lesson is 600.
    look = lambda w: {'opsz': 18, 'wght': w, 'SOFT': 50, 'WONK': 0}
    cut(instantiateVariableFont(TTFont(f'{FONTS}/Fraunces.ttf'), look(400)), 'Fraunces', 'Regular')
    cut(instantiateVariableFont(TTFont(f'{FONTS}/Fraunces.ttf'), look(600)), 'Fraunces', 'Bold')
    cut(joined(find('fraunces-latin-full-italic.woff2'), look(400)), 'Fraunces', 'Italic')
    cut(instantiateVariableFont(TTFont(f'{FONTS}/Karla.ttf'), {'wght': 400}), 'Karla', 'Regular')
    cut(instantiateVariableFont(TTFont(f'{FONTS}/Karla.ttf'), {'wght': 600}), 'Karla', 'Bold')
    cut(joined(find('karla-latin-400-italic.woff')), 'Karla', 'Italic')
    cut(joined(find('kalam-latin-400-normal.woff')), 'Kalam', 'Regular')
    cut(joined(find('kalam-latin-700-normal.woff')), 'Kalam', 'Bold')
    cut(TTFont(f'{FONTS}/atkinson/Regular.ttf'), 'Atkinson Hyperlegible', 'Regular')
    cut(TTFont(f'{FONTS}/atkinson/Bold.ttf'), 'Atkinson Hyperlegible', 'Bold')
    cut(TTFont(f'{FONTS}/atkinson/Italic.ttf'), 'Atkinson Hyperlegible', 'Italic')
    for name, file in (('fraunces', 'Fraunces'), ('karla', 'Karla'), ('kalam', 'Kalam'), ('atkinson', 'AtkinsonHyperlegible')):
        regular, bold = widths(f'{OUT}/{file}-Regular.ttf'), widths(f'{OUT}/{file}-Bold.ttf')
        print(f"  {name}: [\n    '{regular}',\n    '{bold}',\n  ],")
