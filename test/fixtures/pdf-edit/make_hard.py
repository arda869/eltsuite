# The awkward things real page exports do, written instruction by instruction: letters placed one by
# one to reach both edges, joined letters (fi, fl), words broken with hyphens, text in many small
# pieces, two subsets of one font, codes nobody explains, accents drawn over letters, and scripts
# that run right to left. Every word is our own.   python3 test/fixtures/pdf-edit/make_hard.py
import io, os, zlib
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
F = '/usr/share/fonts/truetype/'
HERE = os.path.dirname(os.path.abspath(__file__))
class Pdf:
    def __init__(s): s.o = [None]
    def add(s, body): s.o.append(body if isinstance(body, bytes) else body.encode('latin1')); return len(s.o) - 1
    def stream(s, data, extra=''): z = zlib.compress(data); return s.add(f'<</Length {len(z)}/Filter/FlateDecode{extra}>>stream\n'.encode() + z + b'\nendstream')
    def save(s, path, root):
        b = b'%PDF-1.6\n%\xe2\xe3\xcf\xd3\n'; at = []
        for i, o in enumerate(s.o[1:], 1): at.append(len(b)); b += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
        x = len(b); b += f'xref\n0 {len(s.o)}\n0000000000 65535 f \n'.encode() + b''.join(b'%010d 00000 n \n' % a for a in at)
        open(path, 'wb').write(b + f'trailer<</Size {len(s.o)}/Root {root} 0 R>>\nstartxref\n{x}\n%%EOF\n'.encode())
class Font:
    # kind: 'cid' two-byte codes · 'win' one-byte Windows codes · 'odd' one-byte codes handed out in turn
    def __init__(s, pdf, path, text, name, kind='cid', say=True):
        t = TTFont(F + path); s.kind = kind
        opt = Options(); opt.notdef_outline = True; opt.layout_features = []; opt.name_IDs = []
        ss = Subsetter(opt); ss.populate(unicodes=[ord(c) for c in set(text) | {' '}]); ss.subset(t)
        s.map = {c: t.getGlyphID(n) for c, n in ((chr(u), n) for u, n in t.getBestCmap().items())}
        s.em = t['head'].unitsPerEm; s.adv = {c: t['hmtx'][t.getGlyphName(g)][0] / s.em for c, g in s.map.items()}
        if kind == 'win': s.code = {c: c.encode('cp1252')[0] for c in s.map}
        elif kind == 'odd': s.code = {c: 33 + i for i, c in enumerate(sorted(s.map))}
        else: s.code = s.map
        if kind != 'win':
            from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
            if kind == 'cid': del t['cmap']
            else:
                m = CmapSubtable.newSubtable(4); m.platformID, m.platEncID, m.language = 3, 0, 0; m.cmap = {0xf000 + k: t.getGlyphName(s.map[c]) for c, k in s.code.items()}; t['cmap'].tables = [m]
        f = io.BytesIO(); t.save(f); ff = pdf.stream(f.getvalue())
        fd = pdf.add(f'<</Type/FontDescriptor/FontName/{name}/Flags {32 if kind == "win" else 4}/FontBBox[-200 -300 1200 1000]/ItalicAngle 0/Ascent 890/Descent -216/CapHeight 650/StemV 80/FontFile2 {ff} 0 R>>')
        u16 = lambda c: {'\ufb01': 'fi', '\ufb02': 'fl'}.get(c, c).encode('utf-16-be').hex()
        tu = ''
        if say:
            w = 4 if kind == 'cid' else 2
            cm = f'begincmap 1 begincodespacerange <{"0" * w}> <{"f" * w}> endcodespacerange {len(s.code)} beginbfchar ' + ' '.join(f'<{k:0{w}x}> <{u16(c)}>' for c, k in s.code.items()) + ' endbfchar endcmap'
            tu = f'/ToUnicode {pdf.stream(cm.encode())} 0 R'
        if kind == 'cid':
            w = ' '.join(f'{g}[{s.adv[c] * 1000:.0f}]' for c, g in sorted(s.map.items(), key=lambda x: x[1]))
            d = pdf.add(f'<</Type/Font/Subtype/CIDFontType2/BaseFont/{name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor {fd} 0 R/DW 1000/W[{w}]/CIDToGIDMap/Identity>>')
            s.ref = pdf.add(f'<</Type/Font/Subtype/Type0/BaseFont/{name}/Encoding/Identity-H/DescendantFonts[{d} 0 R]{tu}>>')
        else:
            inv = {k: c for c, k in s.code.items()}; lo, hi = min(inv), max(inv)
            w = ' '.join(f'{s.adv[inv[k]] * 1000:.0f}' if k in inv else '0' for k in range(lo, hi + 1))
            s.ref = pdf.add(f'<</Type/Font/Subtype/TrueType/BaseFont/{name}/FirstChar {lo}/LastChar {hi}/Widths[{w}]/FontDescriptor {fd} 0 R{"/Encoding/WinAnsiEncoding" if kind == "win" else ""}{tu}>>')
    def hex(s, t): return '<' + ''.join(f'{s.code[c]:0{4 if s.kind == "cid" else 2}x}' for c in t) + '>'
    def width(s, t, z): return sum(s.adv[c] for c in t) * z
S, B, D = 'liberation/LiberationSerif-Regular.ttf', 'liberation/LiberationSerif-Bold.ttf', 'dejavu/DejaVuSans.ttf'
lig = lambda t: t.replace('fi', '\ufb01').replace('fl', '\ufb02')

pdf = Pdf(); pdf.add('<</Type/Catalog/Pages 2 0 R>>'); pdf.add('')  # 1, 2
J = [lig(x) for x in ['The first flight of the day leaves at five, before the', 'city is awake. In the office a tired woman finds the infor\u00ad', 'mation she needs and fills in a final form. Her well-', 'known smile hides how difficult the week has been, but', 'the flowers on her desk reflect a kinder story.']]
P = ['A new reading room opens in the old station this sum-', 'mer. There is no ticket and no timetable, only shelves', 'of books and a long table by the window. In summer the', 'doors stay open until ten.']
R = 'שלום לכולם means hello, everyone'; H = 'नमस्ते means hello in Hindi'
N1, N2 = ['Nobody has told this page what its letters are,', 'so its words can be seen but not safely changed.'], ['These letters use numbers handed out in turn,', 'and no table in the file explains them.']
W = ['Plain Windows letters without a table of their own', 'can still be read, because their numbers are standard.']
f1 = Font(pdf, S, ''.join(J), 'AAAAAA+LibreSerif'); f2 = Font(pdf, S, ''.join(P) + 'Reading for pleasure', 'BBBBBB+LibreSerif'); fb = Font(pdf, B, 'Early morningAt the station', 'CCCCCC+LibreSerif-Bold')
f3 = Font(pdf, S, ''.join(N1), 'DDDDDD+Mystery', say=False); f4 = Font(pdf, S, ''.join(N2), 'EEEEEE+Turns', 'odd', False); f5 = Font(pdf, S, ''.join(W), 'FFFFFF+Windows', 'win', False)
f6 = Font(pdf, D, R, 'GGGGGG+Deja'); f7 = Font(pdf, 'freefont/FreeSans.ttf', H, 'HHHHHH+Free'); f8 = pdf.add('<</Type/Font/Subtype/Type1/BaseFont/Times-Roman/Encoding<</Type/Encoding/Differences[1/acute/grave/dieresis/dotlessi]>>>>')
fonts = lambda: ''.join(f'/F{i} {f if isinstance(f, int) else f.ref} 0 R' for i, f in enumerate([None, f1, f2, fb, f3, f4, f5, f6, f7, f8]) if f)
c = ['0 0 0 rg']
def one(f, i, z, x, y, t): c.append(f'BT /F{i} {z} Tf 1 0 0 1 {x} {y} Tm {f.hex(t)} Tj ET')
one(fb, 3, 16, 60, 770, 'Early morning')
# Letter by letter, spread to both edges, one TJ a line.
y, wide = 740, 300
for k, l in enumerate(J):
    shown = l.replace('\u00ad', '-') if False else l
    extra = (wide - f1.width(l, 12)) / (len(l) - 1) if k < len(J) - 1 else 0
    c.append(f'BT /F1 12 Tf 1 0 0 1 60 {y} Tm [' + ''.join(f'{f1.hex(ch)}{-extra / 12 * 1000:.2f}' for ch in l) + '] TJ ET'); y -= 15
one(fb, 3, 16, 60, 640, 'At the station')
# In pieces of two or three letters, each placed on its own, drawn out of order.
y, bits = 612, []
for l in P:
    x, k = 60, 0
    while k < len(l): n = 2 + (k * 7 + len(l)) % 3; bits.append(f'BT /F2 11.5 Tf 1 0 0 1 {x:.3f} {y} Tm {f2.hex(l[k:k + n])} Tj ET'); x += f2.width(l[k:k + n], 11.5); k += n
    y -= 14.5
c += bits[1::2] + bits[0::2]
for f, i, z, y0, ls in [(f3, 4, 12, 530, N1), (f4, 5, 12, 480, N2), (f5, 6, 12, 430, W)]:
    for k, l in enumerate(ls): one(f, i, z, 60, y0 - 15 * k, l)
vis = R.split(' means')[0][::-1] + ' means' + R.split(' means')[1]
one(f6, 7, 12, 60, 380, vis); one(f7, 8, 12, 60, 350, H)
# “The café is naïve”, its accents drawn over the letters.
import fontTools
c.append('BT /F9 12 Tf 1 0 0 1 60 320 Tm (The caf) Tj 34.67 0 Td (e) Tj 0.97 0 Td <01> Tj 7.36 0 Td (was r) Tj 25.97 0 Td (e) Tj .97 0 Td <01> Tj 4.36 0 Td (opened by Zo) Tj 63.31 0 Td (e) Tj .97 0 Td <03> Tj 7.36 0 Td (in June.) Tj ET')
cs = pdf.stream('\n'.join(c).encode())
pg = pdf.add(f'<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</Font<<{fonts()}>>>>/Contents {cs} 0 R>>')
pdf.o[2] = f'<</Type/Pages/Count 1/Kids[{pg} 0 R]>>'.encode()
pdf.save(os.path.join(HERE, 'hard.pdf'), 1)
