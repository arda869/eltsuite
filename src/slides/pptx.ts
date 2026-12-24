// Slides as a PowerPoint file: text boxes, tables, shapes, pictures and sound a teacher can change. Made on this
// computer: nothing is sent anywhere. The library that writes the file is loaded only when one is made.
import type PptxGenJS from 'pptxgenjs';
import { SLIDE, type Deck, type El, type Para, type Shape, type Slide, type TR } from './deck';
import { FACE_NAME } from './metrics';
import { plainOf } from './text';

const bare = (c: string) => c.replace('#', '').toUpperCase();
const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Characters a slide's file can't hold. */
// eslint-disable-next-line no-control-regex
const clean = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
/** What a decoration has in place of words, until it is marked as one. */
const NONE = 'decoration only';
const SHAPE: Record<Shape, string> = { rect: 'rect', round: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', bubble: 'wedgeRoundRectCallout', arrow: 'rightArrow', down: 'downArrow' };
type Slide1 = PptxGenJS.Slide;
type Runs = PptxGenJS.TextProps[];

/** An empty text with a size keeps its line. */
function textRuns(paras: Para[], align?: Para['align']): Runs {
  return paras.flatMap((p, k) => {
    const runs: TR[] = p.runs.length ? p.runs : [{ t: ' ', face: 'calibri', size: 18, color: '#262420' }];
    return runs.map((r, i): PptxGenJS.TextProps => ({
      text: clean(r.t) || (r.br ? '' : ' '),
      options: {
        fontFace: FACE_NAME[r.face], fontSize: r.size, color: bare(r.color), lang: 'en-GB', align: p.align ?? align ?? 'left',
        lineSpacing: p.lead, ...(p.before && k ? { paraSpaceBefore: p.before } : {}),
        ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}), ...(r.strike ? { strike: 'sngStrike' as const } : {}), ...(r.hl ? { highlight: bare(r.hl) } : {}), ...(r.sup ? { superscript: true } : {}),
        ...(r.u || r.uc ? { underline: { style: 'sng' as const, ...(r.uc ? { color: bare(r.uc) } : {}) } } : {}),
        ...(r.link ? { hyperlink: { url: xml(r.link) } } : {}),
        ...(r.br && i ? { softBreakBefore: true } : {}), ...(p.hang ? { tabStops: [{ position: p.hang }] } : {}),
        ...(i === runs.length - 1 && k < paras.length - 1 ? { breakLine: true } : {}),
      },
    }));
  });
}
/** Letters sit low in their line, so words in the middle of a box are moved up to where the middle looks to be. */
const lift = (paras: Para[]) => Math.max(0, ...paras.flatMap((p) => p.runs.map((r) => r.size))) * 0.17;
/** Two hundredths of an inch more, so a line that fits here is never broken by the last fraction of a letter. */
const ROOM = 0.02;

function put(s: Slide1, pptx: PptxGenJS, el: El) {
  switch (el.k) {
    case 'text': {
      const [t, r, low, l] = (el.pad ?? [0, 0, 0, 0]).map((x) => x * 72), boxed = el.shape || el.fill || el.line, b = low + (boxed && el.shape !== 'ellipse' && el.valign === 'middle' ? lift(el.paras) : 0);
      s.addText(textRuns(el.paras), {
        x: el.x - (boxed ? 0 : ROOM), y: el.y, w: el.w + (boxed ? 0 : ROOM * 2), h: el.h, objectName: el.name, margin: [l, r, b, t] as [number, number, number, number], valign: el.valign ?? 'top', wrap: true, fit: 'none',
        ...(el.shape ? { shape: SHAPE[el.shape] as PptxGenJS.ShapeType, ...(el.shape === 'round' ? { rectRadius: Math.min(el.radius ?? 0.1, el.h / 2, el.w / 2) } : {}) } : {}),
        ...(el.fill ? { fill: { color: bare(el.fill) } } : {}), ...(el.line ? { line: { color: bare(el.line), width: el.lw ?? 1, ...(el.dash ? { dashType: 'dash' as const } : {}) } } : {}),
      });
      return;
    }
    case 'shape':
      s.addShape(SHAPE[el.shape] as PptxGenJS.ShapeType, { x: el.x, y: el.y, w: el.w, h: el.h, objectName: el.name, ...(el.shape === 'round' ? { rectRadius: Math.min(el.radius ?? 0.1, el.h / 2, el.w / 2) } : {}), ...(el.turn ? { rotate: el.turn } : {}), ...(el.fill ? { fill: { color: bare(el.fill), ...(el.clear ? { transparency: el.clear } : {}) } } : {}), ...(el.line ? { line: { color: bare(el.line), width: el.lw ?? 1, ...(el.dash ? { dashType: 'dash' as const } : {}) } } : {}) });
      return;
    case 'line':
      s.addShape('line' as PptxGenJS.ShapeType, { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1), objectName: el.name, flipH: el.x2 < el.x1, flipV: el.y2 < el.y1, line: { color: bare(el.color), width: el.lw, ...(el.dash ? { dashType: 'dash' as const } : {}), ...(el.arrow ? { endArrowType: 'triangle' as const } : {}), ...(el.arrow === 'both' ? { beginArrowType: 'triangle' as const } : {}) } });
      return;
    case 'table': {
      const [py, px] = el.pad.map((x) => x * 72), none = { type: 'none' as const }, side = (c: string) => (c ? { type: 'solid' as const, color: bare(c), pt: 1 } : none);
      const rows = el.rows.map((_, r) => el.cells.filter((c) => c.r === r).sort((a, b) => a.c - b.c).map((c): PptxGenJS.TableCell => ({
        text: textRuns(c.paras, c.align) as PptxGenJS.TableCell[],
        options: { valign: c.valign ?? 'top', align: c.align ?? 'left', margin: [Math.max(1, py), Math.max(0, px), Math.max(0, py + (c.valign === 'middle' && px ? lift(c.paras) : 0)), Math.max(0, px)], ...(c.fill ? { fill: { color: bare(c.fill) } } : {}), ...(c.cs > 1 ? { colspan: c.cs } : {}), ...(c.rs > 1 ? { rowspan: c.rs } : {}), border: c.lines.map(side) as [PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps] },
      })));
      s.addTable(rows, { x: el.x, y: el.y, w: el.w, h: el.h, colW: el.cols, rowH: el.rows, objectName: el.name });
      return;
    }
    case 'pic': s.addImage({ data: el.data, x: el.x, y: el.y, w: el.w, h: el.h, altText: el.alt || NONE, objectName: el.name, ...(el.link ? { hyperlink: { url: xml(el.link) } } : {}) }); return;
    case 'media': s.addMedia({ type: el.video ? 'video' : 'audio', data: el.data, extn: el.ext, ...(el.cover ? { cover: el.cover } : {}), x: el.x, y: el.y, w: el.w, h: el.h, objectName: el.name } as PptxGenJS.MediaProps); return;
  }
  void pptx;
}

export async function deckPptx(deck: Deck): Promise<Uint8Array> {
  const [{ default: Pptx }, { unzipSync, zipSync, strFromU8, strToU8 }] = await Promise.all([import('pptxgenjs'), import('fflate')]);
  const { theme: th } = deck, pptx = new Pptx();
  pptx.defineLayout({ name: 'WIDE', width: SLIDE.w, height: SLIDE.h });
  pptx.layout = 'WIDE';
  pptx.title = xml(clean(deck.title)); pptx.author = 'ELT Suite'; pptx.company = ''; pptx.subject = '';
  pptx.theme = { headFontFace: FACE_NAME[th.heading], bodyFontFace: FACE_NAME[th.read] };
  const number: PptxGenJS.SlideNumberProps = { x: SLIDE.w - 1.55, y: 6.92, w: 0.8, h: 0.36, fontFace: FACE_NAME[th.label], fontSize: 18, color: bare(th.soft), align: 'right', margin: 0, valign: 'middle' };
  pptx.defineSlideMaster({ title: 'Lesson', background: { color: bare(th.back) }, slideNumber: number });
  for (const slide of deck.slides) {
    const s = pptx.addSlide({ masterName: 'Lesson' });
    s.background = { color: bare(slide.back) };
    if (slide.number) s.slideNumber = number;
    slide.els.forEach((el) => put(s, pptx, el));
    s.addNotes(clean(slide.notes.join('\n').replace(/\n{3,}/g, '\n\n').trim()));
  }
  const files = unzipSync(new Uint8Array((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer));
  const read = (name: string) => strFromU8(files[name]), save = (name: string, text: string) => { files[name] = strToU8(text); };
  deck.slides.forEach((slide, i) => { const name = `ppt/slides/slide${i + 1}.xml`; if (files[name]) save(name, tidySlide(read(name), slide)); });
  // The class colour is the file's own accent, so what a teacher adds matches.
  for (const name of Object.keys(files).filter((n) => /ppt\/theme\/theme\d+\.xml$/.test(n))) save(name, read(name).replace(/<a:accent1>.*?<\/a:accent1>/s, `<a:accent1><a:srgbClr val="${bare(th.accent)}"/></a:accent1>`).replace(/<a:hlink>.*?<\/a:hlink>/s, `<a:hlink><a:srgbClr val="${bare(th.accent)}"/></a:hlink>`));
  save('[Content_Types].xml', read('[Content_Types].xml').replace('ContentType="image/jpg"', 'ContentType="image/jpeg"').replace('ContentType="audio/mp3"', 'ContentType="audio/mpeg"').replace('ContentType="audio/m4a"', 'ContentType="audio/mp4"'));
  // The same picture or sound on several slides is kept once.
  const kept = new Map<string, string>(), moved = new Map<string, string>();
  for (const name of Object.keys(files).filter((n) => n.startsWith('ppt/media/') && !n.endsWith('/'))) {
    const print = await fingerprint(files[name]) + name.slice(name.lastIndexOf('.'));
    const first = kept.get(print);
    if (!first) kept.set(print, name); else { moved.set(name.slice('ppt/media/'.length), first.slice('ppt/media/'.length)); delete files[name]; }
  }
  if (moved.size) for (const name of Object.keys(files).filter((n) => n.endsWith('.rels'))) { const text = read(name); if (text.includes('../media/')) save(name, text.replace(/\.\.\/media\/([^"]+)"/g, (all, f: string) => (moved.has(f) ? `../media/${moved.get(f)}"` : all))); }
  for (const name of Object.keys(files)) if (name.endsWith('/')) delete files[name];
  return zipSync(files, { level: 6 });
}
async function fingerprint(bytes: Uint8Array) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...d.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** What the library doesn't write itself: hanging lines, the slide's title, words for pictures, sound as sound. */
function tidySlide(text: string, slide: Slide): string {
  let out = text.replace(/<a:pPr([^>]*?) indent="0" marL="0">((?:(?!<\/a:pPr>).)*?<a:tabLst><a:tab pos="(\d+)")/gs, (_all, more: string, rest: string, at: string) => `<a:pPr${more} marL="${at}" indent="-${at}">${rest}`);
  // The first slide has no number: the library copies the layout's.
  if (!slide.number) out = out.replace(/<p:sp>(?:(?!<\/p:sp>).)*?type="sldNum"(?:(?!<\/p:sp>).)*<\/p:sp>/gs, '');
  // Every thing on the slide has its own number.
  let id = 1;
  out = out.replace(/<p:cNvPr id="\d+"/g, () => `<p:cNvPr id="${id++}"`);
  // The slide's title, for the outline and for anyone who listens to the slides.
  const heading = ['Title', 'Section title', 'Instruction', 'Task title', 'Task number'].find((n) => out.includes(`name="${n}"`));
  if (heading) out = out.replace(new RegExp(`(name="${heading}">(?:(?!<p:cNvSpPr).)*)<p:cNvSpPr[^>]*/>(<p:nvPr>)(</p:nvPr>)`, 's'), '$1<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>$2<p:ph type="title"/>$3');
  const tables = slide.els.filter((e): e is Extract<El, { k: 'table' }> => e.k === 'table'), media = slide.els.filter((e): e is Extract<El, { k: 'media' }> => e.k === 'media');
  let t = 0, m = 0;
  out = out.replace(/(<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr [^>]*?)\/>/g, (all, start: string) => { const el = tables[t++]; return el ? `${start} descr="${xml(clean(plainOf(el.cells.filter((c) => c.r === 0).flatMap((c) => c.paras)).replace(/\n/g, ', ').slice(0, 200)) || el.name)}"/>` : all; });
  // A picture that is only decoration says so.
  out = out.replace(new RegExp(`(<p:cNvPr id="\\d+" name="[^"]*" descr=")${NONE}">`, 'g'), (_all, start: string) => `${start}"><a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>`);
  out = out.replace(/(<p:cNvPr id="\d+" name="[^"]*")(><a:hlinkClick r:id="" action="ppaction:\/\/media"\/><\/p:cNvPr>(?:(?!<p:pic>).)*?)<a:videoFile/gs, (_all, start: string, rest: string) => { const el = media[m++]; return `${start} descr="${xml(clean(el?.alt ?? ''))}"${rest}<a:${el && !el.video ? 'audioFile' : 'videoFile'}`; });
  return out;
}
