# Makes the test PDFs for Edit text (test/pdf-edit-*.mjs). Every word and picture here is our own.
# Real producers on purpose: LibreOffice (as Word files are saved), Chromium (designed pages) and
# ReportLab (press-style pages: CMYK, letter spacing, forms, turned pages, protection).
#   python3 test/fixtures/pdf-edit/make.py            then commit the PDFs
import math, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.mkdtemp()
out = lambda n: os.path.join(HERE, n)

# --- 1 and 6: a Word-like worksheet, plain and tagged --------------------------------------------
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
def worksheet(path):
    d = Document()
    d.core_properties.title = 'Daily routines worksheet'
    d.core_properties.author = 'Deniz Kaya'
    st = d.styles['Normal']; st.font.name = 'Carlito'; st.font.size = Pt(11.5)
    h = d.add_heading('Daily routines', 1)
    for r in h.runs: r.font.name = 'Carlito'; r.font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)
    p = d.add_paragraph(); p.add_run('Teacher: ').bold = True; p.add_run('Deniz Kaya, 0532 555 01 23')
    p = d.add_paragraph('Maria gets up at seven o’clock every morning. She has a quick breakfast with her brother and then she walks to the station. The train is often late, so she reads a book while she waits. ')
    p.add_run('She never').italic = True
    p.add_run(' drives to work because parking in the centre is expensive.')
    d.add_paragraph('Read the text and answer the questions.').runs[0].bold = True
    for t in ['What time does Maria get up?', 'Who does she have breakfast with?', 'Why does she read a book at the station?']:
        d.add_paragraph(t, style='List Number')
    p = d.add_paragraph('This paragraph is justified, as many handouts are. It has several lines so that the spaces between the words are stretched to reach both edges of the page, and the last line is left as it is.')
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p = d.add_paragraph('Name: ______________________   Date: ____________')
    p = d.add_paragraph('Homework for Monday'); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.runs[0].underline = True
    t = d.add_table(rows=2, cols=3); t.style = 'Table Grid'
    for i, w in enumerate(['always', 'usually', 'sometimes', 'I always eat fruit.', 'We usually walk home.', 'They sometimes cook.']): t.cell(i // 3, i % 3).text = w
    d.save(path)
docx = os.path.join(TMP, 'worksheet.docx'); worksheet(docx)
def soffice(src, name, opts):
    subprocess.run(['soffice', '--headless', '-env:UserInstallation=file://' + TMP + '/lo', '--convert-to', 'pdf:writer_pdf_Export:' + opts, '--outdir', TMP, src], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.replace(os.path.join(TMP, os.path.basename(src).rsplit('.', 1)[0] + '.pdf'), out(name))
soffice(docx, 'worksheet.pdf', '{"UseTaggedPDF":{"type":"boolean","value":"false"}}')
soffice(docx, 'tagged.pdf', '{"UseTaggedPDF":{"type":"boolean","value":"true"}}')

# --- a photo of our own: a painted harbour at dusk with grain ------------------------------------
def photo(path, w=900, h=600):
    y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None, :]
    r = 250 - 120 * y + 20 * np.sin(6 * x); g = 170 - 60 * y + 14 * np.cos(5 * x); b = 120 + 70 * y + 0 * x
    a = np.stack([r, g, b], 2); rng = np.random.default_rng(4); a += rng.normal(0, 7, a.shape)
    im = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    d.ellipse([640, 90, 740, 190], fill=(255, 226, 170))
    d.polygon([(0, 380), (180, 250), (330, 370), (520, 230), (760, 390), (900, 300), (900, 430), (0, 430)], fill=(86, 78, 104))
    d.rectangle([0, 425, 900, 600], fill=(70, 92, 124))
    for i in range(26): d.line([(30 + i * 34, 450 + (i * 37) % 130), (90 + i * 34, 450 + (i * 37) % 130)], fill=(150, 160, 180), width=2)
    d.polygon([(330, 470), (520, 470), (490, 505), (355, 505)], fill=(150, 44, 40)); d.line([(425, 470), (425, 340)], fill=(40, 34, 40), width=5); d.polygon([(432, 345), (432, 455), (505, 455)], fill=(240, 236, 226))
    im.filter(ImageFilter.GaussianBlur(0.8)).save(path, quality=86)
photo(os.path.join(TMP, 'harbour.jpg'))

# --- 2: a coursebook-style page, two columns on a tint, printed by Chromium ----------------------
html = '''<!doctype html><meta charset=utf-8><title>Unit 7 A weekend by the sea</title><style>
@font-face{font-family:F;src:url(file://%(r)s/public/fonts/Fraunces-Regular.ttf)}@font-face{font-family:K;src:url(file://%(r)s/public/fonts/Karla-Regular.ttf)}
@page{size:210mm 270mm;margin:0}*{box-sizing:border-box}body{margin:0;width:210mm;height:270mm;background:linear-gradient(170deg,#fdf1de,#e4eef0);font:10.4pt/1.5 F;color:#2b2723;padding:14mm 15mm;print-color-adjust:exact;-webkit-print-color-adjust:exact;position:relative}
.k{font:9pt K;letter-spacing:.14em;text-transform:uppercase;color:#a8432f}h1{font:30pt/1.1 F;margin:1mm 0 6mm;color:#1d4f5c}
.ph{height:62mm;border-radius:4mm;overflow:hidden;position:relative;margin-bottom:7mm}.ph img{position:absolute;inset:0;width:100%%;height:100%%;object-fit:cover}.ph span{position:absolute;left:6mm;bottom:5mm;color:#fff;font:17pt F}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:9mm}.cols p{margin:0 0 3mm}.cols p+p{text-indent:4mm}.box{background:#fff9;border-left:1.2mm solid #a8432f;padding:4mm;font:9.6pt/1.5 K}
.box b{display:block;font-size:11pt;color:#1d4f5c}.pg{position:absolute;bottom:8mm;right:15mm;font:9pt K;color:#fff;background:#1d4f5c;padding:1mm 3mm;border-radius:2mm}</style>
<div class=k>Unit 7 · Reading</div><h1>A weekend by the sea</h1><div class=ph><img src=file://%(t)s/harbour.jpg><span>The harbour at Alova, early evening</span></div>
<div class=cols><div><p>When Lena first arrived in Alova, she did not expect to stay for more than two days. The town was small, the hotel was old and the weather was not very good.</p><p>On the second morning, however, the rain stopped. She walked down to the harbour and found a little café with blue chairs. The owner offered her a coffee and told her about the island.</p><p>“You should go today,” he said. “The boat leaves at noon and it is almost always on time.”</p></div>
<div><p>Lena bought a ticket from a woman with a yellow umbrella. The journey took forty minutes and nobody on the boat said a word.</p><p>The island was quiet and green. There were no cars, only bicycles and a few donkeys.</p><div class=box><b>Think about it</b>Would you like to spend a weekend in a place like this? Why, or why not? Talk to a partner and find two things you both agree on.</div></div></div><div class=pg>72</div>''' % {'r': os.path.abspath(os.path.join(HERE, '../../..')), 't': TMP}
page = os.path.join(TMP, 'c.html'); open(page, 'w').write(html)
import glob
chrome = sorted(glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome') + glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome')))[-1]
subprocess.run([chrome, '--headless', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files', '--no-pdf-header-footer', '--print-to-pdf=' + out('coursebook.pdf'), 'file://' + page], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# --- ReportLab: press-style page (CMYK, letter spacing, shading), accents and IPA, turned page, forms, scan, protected
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.colors import CMYKColor, Color, CMYKColorSep
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
F = '/usr/share/fonts/truetype/'
for n, p in [('Serif', 'liberation/LiberationSerif-Regular.ttf'), ('SerifB', 'liberation/LiberationSerif-Bold.ttf'), ('Deja', 'dejavu/DejaVuSans.ttf'), ('Cal', 'crosextra/Caladea-Regular.ttf')]: pdfmetrics.registerFont(TTFont(n, F + p))
def lines(c, x, y, lead, rows, font=None, size=None):
    if font: c.setFont(font, size)
    for r in rows: c.drawString(x, y, r); y -= lead
    return y
def new(name, size=(595.28, 841.89), **k):
    c = canvas.Canvas(out(name), pagesize=size, invariant=1, pageCompression=1, **k); c.setTitle(name[:-4]); return c

c = new('press.pdf')
c.linearGradient(0, 842, 0, 0, (Color(.98, .93, .84), Color(.83, .91, .93)))
c.setFillColor(CMYKColorSep(0, .55, .85, .05, spotName='PANTONE 158 C', density=1)); c.rect(0, 770, 596, 72, stroke=0, fill=1)
c.setFillColor(CMYKColor(0, 0, 0, 0)); t = c.beginText(48, 796); t.setFont('Helvetica-Bold', 24); t.setCharSpace(1.6); t.textOut('GRAMMAR FOCUS'); c.drawText(t)
c.setFillColor(CMYKColor(.2, .1, 0, .85)); t = c.beginText(48, 730); t.setFont('Cal', 12); t.setLeading(17); t.setCharSpace(.12); t.setWordSpace(.6)
for r in ['We use the present perfect to talk about experiences', 'in our lives when we do not say exactly when they', 'happened. We often use ever in questions and never', 'in negative sentences.']: t.textLine(r)
c.drawText(t)
c.setFillAlpha(.35); c.setFillColor(CMYKColor(.6, 0, .3, 0)); c.roundRect(48, 560, 240, 70, 8, stroke=0, fill=1); c.setFillAlpha(1)
c.setFillColor(CMYKColor(0, 0, 0, 1)); lines(c, 60, 606, 16, ['Have you ever eaten octopus?', 'No, I have never tried it.'], 'Helvetica', 12)
c.drawImage(os.path.join(TMP, 'harbour.jpg'), 320, 540, 230, 153)
c.setFont('Helvetica', 9); c.drawCentredString(435, 526, 'A fishing boat in the bay')
c.showPage(); c.save()

c = new('ipa.pdf')
c.setFont('Deja', 20); c.drawString(56, 770, 'Sounds and accents')
lines(c, 56, 730, 18, ['Çağla and Zoë met at a café in Kraków.', 'Şule’s résumé says she’s fluent in Português.'], 'Deja', 12)
lines(c, 56, 670, 22, ['think /θɪŋk/', 'measure /ˈmeʒə/', 'chair /tʃeə/', 'singing /ˈsɪŋɪŋ/'], 'Deja', 14)
lines(c, 56, 560, 17, ['The schwa /ə/ is the most common vowel sound in English.', 'It is never stressed: compare about /əˈbaʊt/ and sofa /ˈsəʊfə/.'], 'Serif', 12)
c.showPage(); c.save()

c = new('rotated.pdf'); c.setPageRotation(90)
c.saveState(); c.translate(841.89, 0); c.rotate(90)
c.setFont('Serif', 22); c.drawString(50, 780, 'A page saved sideways')
lines(c, 50, 740, 18, ['This page is turned in the file, as many scanned and landscape', 'handouts are. The words read the right way up on the screen,', 'and they must still do so after they are changed.'], 'Serif', 13)
c.saveState(); c.translate(540, 300); c.rotate(90); c.setFont('Helvetica', 12); c.drawString(0, 0, 'Fold along this line'); c.restoreState()
c.restoreState(); c.showPage(); c.save()

c = new('forms.pdf')
c.beginForm('head'); c.setFillColorRGB(.12, .31, .36); c.rect(0, 0, 595, 60, stroke=0, fill=1); c.setFillColorRGB(1, 1, 1); c.setFont('Helvetica-Bold', 18); c.drawString(48, 22, 'Green Lane Language School'); c.endForm()
c.beginForm('para'); lines(c, 0, 40, 16, ['Our summer course starts on the first of July. Lessons', 'are in the morning, and there are trips in the afternoon.', 'Please bring a notebook and a pen.'], 'Serif', 12); c.endForm()
for n in (1, 2):
    c.saveState(); c.translate(0, 782); c.doForm('head'); c.restoreState()
    c.saveState(); c.translate(48, 640); c.scale(1.1, 1.1); c.doForm('para'); c.restoreState()
    c.setFont('Serif', 12); c.drawString(48, 580, 'Page %d has its own line under the shared words.' % n); c.showPage()
c.save()

im = Image.new('RGB', (1240, 1754), (250, 248, 242)); d = ImageDraw.Draw(im)
from PIL import ImageFont
f = lambda s: ImageFont.truetype(F + 'liberation/LiberationSerif-Regular.ttf', s)
d.text((110, 150), 'Unit 4: Travel stories', font=f(56), fill=(40, 38, 36))
for i, r in enumerate(['Last summer Maria went to Lisbon with her sister.', 'They took the train from Madrid and stayed', 'in a small hotel near the river.']): d.text((110, 290 + i * 62), r, font=f(36), fill=(50, 48, 44))
im = im.rotate(.6, fillcolor=(250, 248, 242), resample=Image.BICUBIC); im.save(os.path.join(TMP, 'scan.jpg'), quality=80)
c = new('scan.pdf'); c.drawImage(os.path.join(TMP, 'scan.jpg'), 0, 0, 595.28, 841.89); c.showPage(); c.save()

for name, k in [('restricted.pdf', dict(userPassword='', ownerPassword='owner', canModify=0, canCopy=1, canPrint=1)), ('locked.pdf', dict(userPassword='open', ownerPassword='owner'))]:
    c = new(name, encrypt=StandardEncryption(strength=128, **k)); lines(c, 56, 760, 18, ['The words in this PDF are protected by its maker.'], 'Helvetica', 13); c.showPage(); c.save()
