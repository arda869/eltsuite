import { TIMELINE_CSS } from './paperPieces';
import { fitActivity, foldColumns } from './activityFit';
import { SHARES, TIGHT, WIDE_SHARE, planDense, planPages } from './densePlan';
import { worksheetMeasurementScript } from './worksheetMeasure';
import { collectionLevel, collectionLevelColour, openFloorSvg, packArtOf, packColour, packSvg, usesOpenFloor } from './collectionHeader';
import { identityCss, identityHtml, isLevel, learnerHtml, refHtml, versionLetter, versionSignHtml } from './identity';
import { printActivity, type ActivityPrintPiece } from '../communicative/print';
import { CARDS_PAPER, lettersLine, paperKind, VERSIONS_PAPER, WIDE_KINDS, isPairSheet, type PaperForm } from '../communicative/paperKinds';
import { ACTIVITY_LABELS } from '../communicative/model';
import { layoutWorksheets } from './worksheetPages';
import { equationHtml } from '../collab/math/mathml';
import printCss from '../communicative/print.css?raw';
import boardShapesCss from '../communicative/boardShapes.css?raw';
import { picOnly } from './picOnly';
import { drawBeside, keepWithGap, youngSheetCss } from './youngWorksheet';
import { examSheetCss } from './examWorksheet';
import { numberingCss, themeWorksheetCss } from './themeWorksheet';
import { YoungArt, youngIconLabel } from '../lessons/young';
import { strongAccent } from './lessonStyle';
import { resolveTable, tableBaseCss, tableHtml } from './tableModel';
import { credit, hubShare } from './brand';
import { creditLines, CREDITS_TITLE } from './pictureCredits';
import { BoxFrame, type BoxAttrs } from '../editor/TextBox';
import { BoxMedia, ReadingPiece } from '../editor/ReadingFrame';
import { isReading, WORD_BOX } from '../editor/readingLooks';
import readingCss from '../editor/reading-styles.css?raw';
import { MARK } from '../components/Wordmark';
import { currentOrg } from './admin';
import { numberLines } from './lineNumbers';
import appCss from '../styles.css?raw';
import extrasCss from './extras.css?raw';
import { translationsFor } from './langs';
import { LinkMark } from '../editor/Prosody';
import { SubstSlot } from '../editor/Subst';
import { PhonView } from '../editor/Phonemes';
import { DictCutout } from '../editor/DictCut';
import { timelineSvgString } from '../editor/Timeline';
import { figureDataUrl } from '../editor/FigureNodes';
import { calendarPaperHtml } from '../editor/CalendarNode';
import { CLOCK_PAPER_CSS, clockPaperHtml } from './clockPaper';
import { SCORE_PAPER_CSS, scorePaperHtml } from './surveyPaper';
import { optionLetter } from './surveyScore';
import { snakeSvg } from './snake';
import { cueCardsPaperHtml, CUE_PAPER_CSS } from './cueCards';
import { panelsPaperHtml, PANELS_PAPER_CSS } from './picturePanels';
import type { JSONContent } from '@tiptap/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { oldIcon } from '../emoji/icons';
import { inWords } from '../../functions/emoji/teaching.js';
import { emojiHtml } from '../emoji/pictures';
import { Sym } from '../editor/Symbols';
import { byTask, liftParts, linesHtml, noteParts, partBlocks, type NotePart } from './teacherNotes';
import { blankEm } from './gapLength';
import { codeHeading, flattenTask, hasRealAnswers, keyLines, mediaNumbers, type Block, type BoxPiece, type FormItem, type MediaNumber, type Options, type Run, timeLimit, type WsItem, type WsTask } from './worksheet';
import { layoutOf } from '../editor/diagramTree';

// The printed worksheet or test, laid out like a coursebook photocopiable: a grey header band
// with a Name box, the ELT Suite logo and a class-colour graphic; section headings;
// numbered exercises in normal text size; mark boxes for exams. Pages are laid out in the
// browser before printing, so an exercise is never split between two columns or two pages
// (unless it is longer than a whole column).

export const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LET = 'abcdefghijklmnop';
const SIZES: Record<string, [number, number]> = { A4: [210, 297], Letter: [215.9, 279.4], A5: [148, 210] };

// Where things go on the page, in mm, for the print and for the Paper view in the lesson editor
// (SheetView.tsx), so the two lay out the same. Cozy is the roomy one-column page; Dense is two
// columns with tighter spacing (Exam Prep stays one column). Only positions and spacing change.
export type SheetLayout = { dense: boolean; cols: 1 | 2; side: number; band: number; pad: number; foot: number; gap: number; unitGap: number; sectionGap: number };
export const PART_PAGE_MM = 45; // the least room worth using above or under a wide task on its page
export const SHARE_OUT_MM = 30; // a column that ends early with this much space or less shares it out
export const SHARE_GAP_MM = 8; // never more than this added to one gap
export const isDense = (opts: Pick<Options, 'density' | 'paper'>) => opts.density === 'dense' && opts.paper !== 'A5';
export function sheetLayout(opts: Pick<Options, 'density' | 'paper' | 'lessonStyle' | 'columns'>): SheetLayout {
  const small = opts.paper === 'A5';
  if (isDense(opts)) {
    const cols = 2;
    return { dense: true, cols, side: 11, band: 20, pad: 5, foot: 14, gap: cols === 2 ? 7 : 0, unitGap: opts.lessonStyle === 'young' ? 8 : 4.5, sectionGap: 2 };
  }
  const cols = opts.columns ?? 2;
  return { dense: false, cols, side: small ? 10 : 13, band: 30, pad: small ? 5 : 7, foot: small ? 11 : 14, gap: cols === 2 ? (small ? 6 : 9) : 0, unitGap: small ? 3.5 : 5, sectionGap: small ? 2 : 3 };
}

/** The width of a task's text in its column, in mm: a task's text is set in under its number. */
const textWide = (opts: Parameters<typeof sheetLayout>[0]) => { const L = sheetLayout(opts), [w] = SIZES[opts.paper ?? 'A4'] ?? SIZES.A4; return (w - 2 * L.side - (L.cols - 1) * L.gap) / L.cols - 8; };
// Dense: the same elements, placed closer. Body text 9.6pt with line spacing 1.3 (Young learner keeps
// its own sizes; Exam Prep keeps its exam type), writing lines 6.8mm apart, smaller QR codes and a
// lower header band with the same contents.
function denseCss(opts: Options) {
  const own = opts.lessonStyle === 'young';
  const L = sheetLayout(opts), line = opts.lessonStyle === 'young' ? 9 : 6.8, mm = (n: number) => n.toFixed(2) + 'mm';
  // A few lines too many for the page: everything a little closer (densePlan.ts), the type the same size.
  const closer = [1, 2].map((t) => `.unit.unit.t${t} { line-height: ${own ? [1.42, 1.34][t - 1] : [1.24, 1.18][t - 1]}; padding-bottom: ${mm(L.unitGap * TIGHT[t])}; }
.unit.unit.section.t${t} { padding-bottom: ${mm(L.sectionGap * TIGHT[t])}; }
.t${t} p { margin-bottom: ${mm(1.1 * TIGHT[t])}; } .t${t} .ex-head { margin-bottom: ${mm((own ? 2.8 : 1.2) * TIGHT[t])}; } .t${t} .line { height: ${mm(line * [1, 0.94, 0.89][t])}; }`).join('\n');
  return `
/* Dense */
.band { height: 20mm; }
.band h1 { font-size: 13pt; }
.band-title { margin-bottom: 2.4mm; }
.namebox { height: 8mm; }
.brand, .pchip { bottom: 2.4mm; }
.org-logo { max-height: 28pt; }
.band.has-qr { grid-template-columns: 1fr 47mm 29%; }
.band-qr { width: 45mm; gap: 1.8mm; padding: .6mm 1.6mm .6mm .8mm; border-radius: 1.8mm; } .band-qr .qr-code { width: 17.6mm; height: 17.6mm; } .bq-t b { font-size: 7.8pt; }
.cols { padding-top: 5mm; }
.unit { padding-bottom: 4.5mm; }
.section { padding-bottom: 2mm; }
${own ? '' : 'body { font-size: 9.6pt; line-height: 1.3; }'}
p { margin-bottom: 1.1mm; }
.ex-head { margin-bottom: 1.2mm; }
.line { height: 6.8mm; } .mine-text { line-height: 6.8mm; }
.qr-code { width: 16mm; height: 16mm; }
.col table.grid td, .col table.grid th { overflow-wrap: anywhere; }
.col .unit table { --dn-side: .6; }
.col .pic img { max-width: 100%; }
/* Every element's own space, above, below and between its rows; a box, mostly frame, gives the most. */
.col .unit { --dn-space: ${own ? 0.7 : 0.6}; }
.col .unit .tbox { --dn-space: .5; --dn-side: .7; }
.col .wordbox { width: fit-content; max-width: 100%; } .col .cal-p td { height: 6.6mm; } .col .ck-p-face { width: 30mm; height: 30mm; } .col .cuew-card { padding-block: 2.4mm; } .col .ws-ref { padding-bottom: .8mm; margin-bottom: 1.4mm; } .col .tl { margin: 1.2mm 0 2.4mm; } .col .fs { row-gap: 1.8mm; }
.col table.grid:not(.board) td { height: ${own ? 6 : 5.4}mm; }
.col > .unit:last-child:not(.section, .goes-on) { padding-bottom: 0; }
${closer}
`;
}

const logo = (accent: string) => `<span class="logo"><span class="logo-mark">${MARK(accent)}</span>ELT Suite</span>`;

// Safari (and iPhone printing) paints SVG colours given as var() or color-mix() black, so the cover
// gets plain colours here.
const hexMix = (hex: string, t: number) => {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return '#' + c.map((v) => Math.round(v * t + 255 * (1 - t)).toString(16).padStart(2, '0')).join('');
};
export const plainCoverColours = (svg: string, accent: string) =>
  svg.replace(/color-mix\(in srgb,\s*var\(--accent\)\s*(\d+)%,\s*(?:white|#fff(?:fff)?)\)/g, (_m, p) => hexMix(accent, Number(p) / 100)).replace(/var\(--accent\)/g, accent);

// A card's words with their marks (bold, colour, IPA, word stress…), printed in place of its plain words.
const cardWords = (t: WsTask) => (item: { id: string }, key: string) => { const r = t.activityRuns?.[item.id]?.[key]; return r?.length ? runs(r) : ''; };
// Fields with their marks (src/editor/richWords.ts), printed, for drawings made elsewhere (a clock, a calendar).
const richHtml = (rich?: Record<string, Run[]>): Record<string, string> => Object.fromEntries(Object.entries(rich ?? {}).map(([k, r]) => [k, runs(r)]));
function runs(rs: Run[]): string {
  let stack = '';
  const inline = rs
    .map((r) => {
      if (r.aref) return refHtml(r.aref);
      if (r.num !== undefined) return `<b class="qn">${esc(String(r.num))}</b>`;
      if (r.ol) return `<b class="ml">${esc(r.ol)}</b>`;
      if (r.letters) return `<span class="lgp">${r.letters.split(' ').map((w) => `<span class="lgp-w">${Array.from(w).map((c) => (c === '_' ? '<i></i>' : `<b>${esc(c)}</b>`)).join('')}</span>`).join('')}</span>`;
      if (r.blank) return `<span class="blank" style="width:${r.wide === undefined ? `${blankEm(r.blank).toFixed(1)}em` : `calc(100% - ${(r.wide + 0.5).toFixed(1)}em)`}"></span>`;
      // A learner's own copy rings the options they chose.
      if (r.options) return `<span class="opts">${r.options.map((o, i) => (r.picked?.includes(i) ? `<span class="pick">${esc(o)}</span>` : picOnly(o) ? `<span class="pic-w">${esc(o)}</span>` : esc(o))).join(' / ')}</span>`;
      if (r.stack) {
        stack = `<span class="stack${STYLE === 'exam' && r.stack.length <= 3 && r.stack.join('').length <= ROW_LETTERS ? ' in-row' : ''}">${r.stack.map((o, i) => `<span>${esc(o).replace(/^(\w)\s+/, '<b class="ml">$1</b>').replace(/^(<b class="ml">\w<\/b>)?([\s\S]*)$/, (_, letter = '', rest) => { const marked = r.stackRuns?.[i]?.length ? ' ' + runs(r.stackRuns[i]) : picOnly(rest) ? `<span class="pic-w">${rest}</span>` : rest; return letter + (r.picked?.includes(i) ? `<span class="pick">${marked}</span>` : marked); })}</span>`).join('')}</span>`;
        return '';
      }
      if (r.ipa) return `<span class="ipa">${r.ipa.show ? `<span class="ipa-acc">${r.ipa.accent === 'GA' ? 'US' : 'UK'}</span>` : ''}/${esc(r.ipa.text)}/</span>`;
      if (r.stress) return `<span class="stw st-${esc(r.stress.style)}">${r.stress.syl.map((s, i) => `<span class="${i === r.stress!.on ? 'on' : ''}">${esc(s)}</span>`).join('')}</span>`;
      if (r.math) return equationHtml(r.math);
      if (r.icon) return oldIcon(r.icon.name)?.[0] ?? '';
      if (r.sym) return symHtml(r.sym);
      if (r.pic) {
        const useBw = MONO && !!r.pic.bw;
        const pk = useBw ? r.pic.bw! : r.pic.key ?? r.pic.src;
        const src = useBw ? MEDIA[pk]?.data ?? (/^(media:|private-activity:|activity-picture:|comparison-picture:)/.test(pk) ? '' : pk) : MEDIA[r.pic.key ?? r.pic.src]?.data ?? MEDIA[r.pic.src]?.data ?? (r.pic.src.startsWith('media:') ? '' : r.pic.src);
        const dots = (r.pic.pts ?? []).map((p, i) => `<span class="pic-pt" style="left:${p.x}%;top:${p.y}%">${i + 1}</span>`).join('');
        const tags = (r.pic.tags ?? []).map((t) => `<span class="pic-tag" style="left:${t.x}%;top:${t.y}%">${t.runs ? runs(t.runs) : esc(t.text)}</span>`).join('');
        // Match the existing screen/print presets: 300 screen px is 46 mm on paper.
        // A custom width still fits its paper column, including in two-column worksheets.
        const placement = r.pic.placement;
        const customW = Number(r.pic.w);
        const paperMm = Number(r.pic.mm);
        const hmm = !placement && Number(r.pic.hmm) > 0 ? Number(r.pic.hmm) : 0;
        const width = placement ? ` style="width:${placement.widthMm}mm;max-width:100%"` : paperMm > 0 ? ` style="width:${paperMm}mm;max-width:100%"` : Number.isFinite(customW) && customW > 0 ? ` style="width:min(100%,${Math.max(9.2, Math.round(customW * 46 / 300 * 10) / 10)}mm)"` : '';
        return `<span class="ws-picture pic-${esc(r.pic.size)}"${width}${r.pic.componentId ? ` data-component-id="${esc(r.pic.componentId)}"` : ''}${placement ? ` data-placement="${esc(JSON.stringify(placement))}"` : ''}><span class="pic${tags ? ' has-tags' : ''}${hmm ? ' pic-fixed-h' : ''}"${placement ? ` style="width:100%;height:${placement.heightMm}mm"` : hmm ? ` style="width:100%;height:${hmm}mm;overflow:hidden"` : ''}>${src ? `<img${useBw ? ' class="bw-version"' : ''} src="${esc(src)}" ${MEDIA[pk] ? 'width="'+MEDIA[pk].w+'" height="'+MEDIA[pk].h+'"' : ''} alt="${esc(r.pic.alt ?? '')}"${placement ? ` style="width:100%;height:100%;object-fit:${placement.fit}"` : hmm ? ` style="width:100%;height:100%;object-fit:cover"` : ''}>` : '<span class="pic-wait"></span>'}${r.pic.label ? `<span class="pic-label">${esc(r.pic.label)}</span>` : ''}${dots}${tags}</span>${r.pic.caption?.length ? `<span class="ws-picture-caption">${runs(r.pic.caption)}</span>` : ''}</span>`;
      }
      if (r.pl) return renderToStaticMarkup(createElement(LinkMark, { k: r.pl.k, s: r.pl.s }));
      if (r.phon) return renderToStaticMarkup(createElement(PhonView, { type: r.phon.type, a: r.phon.a }));
      if (r.subs) return renderToStaticMarkup(createElement(SubstSlot, { options: r.subs }));
      let t = esc(r.t ?? '').replace(/\n/g, '<br>');
      if (r.kw) return `<span class="kw${r.stem ? ' stem' : ''}">${t}</span>`;
      if (r.bold) t = `<b>${t}</b>`;
      if (r.italic) t = `<i>${t}</i>`;
      if (r.u) t = `<u>${t}</u>`;
      if (r.s) t = `<s>${t}</s>`;
      const style = [r.color ? `color:${r.color}` : '', r.hl ? `background:${r.hl}` : ''].filter(Boolean).join(';');
      if (style) t = `<span style="${style}">${t}</span>`;
      if (r.def) t = `<span class="defw">${t}</span>`;
      if (r.ex) return `<span class="ex-ans">${esc(r.t ?? '')}</span>`;
      for (const w of [...(r.wrap ?? [])].reverse()) t = `<span ${Object.entries(w).map(([k, v]) => `${k === 'className' ? 'class' : k}="${esc(v)}"`).join(' ')}>${t}</span>`;
      return t;
    })
    .join('');
  return (STYLE === 'young' ? keepWithGap(inline) : inline) + stack;
}

// Symbols, drawn the same way as in the app.
const symHtml = (y: { text: string; shape: string; tone: string }) => (y.shape === 'mont' ? renderToStaticMarkup(createElement(Sym, { text: y.text, shape: 'mont', tone: y.tone } as never)) : `<span class="sym sym-${esc(y.shape)} tone-${esc(y.tone)}${y.text.length > 2 ? ' wide' : ''}">${esc(y.text)}</span>`);

// Small drawings for paper forms: stars, faces and thumbs to circle or colour in.
const STAR = '<svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z"/></svg>';
const face = (mouth: string) => `<svg viewBox="0 0 24 24" width="1.5em" height="1.5em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/><path d="${mouth}"/></svg>`;
// The same faces and thumbs as on screen (Survey.tsx, five; ReflectBlock.tsx, four).
const FACES = ['M8 17c2-3 6-3 8 0', 'M8.5 16.5c2-1.5 5-1.5 7 0', 'M8.5 15.5h7', 'M8.5 14.5c2 1.5 5 1.5 7 0', 'M8 14c2 3.5 6 3.5 8 0'].map(face);
const FACES4 = ['M8 16.5c1.2-1.4 2.5-2 4-2s2.8.6 4 2', 'M8.5 15.5h7', 'M8 14.5c1.2 1.3 2.5 2 4 2s2.8-.7 4-2', 'M7.5 13.5c1.2 2.2 2.7 3.3 4.5 3.3s3.3-1.1 4.5-3.3'].map(face);
const THUMB = (turn: number) => `<svg viewBox="0 0 24 24" width="1.4em" height="1.4em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" ${turn ? `style="transform:rotate(${turn}deg)"` : ''}><path d="M7 10.5v9H4.5v-9zM7 10.5l3.6-6.3c1.4 0 2.2 1 1.9 2.4l-.6 2.9h5.4c1.3 0 2.2 1.2 1.9 2.4l-1.5 6.1c-.3 1.1-1.2 1.5-2.2 1.5H7"/></svg>`;
function formItem(it: FormItem, i: number): string {
  const head = `<p class="fi-q"><b class="qn">${i + 1}</b>${esc(it.prompt)}</p>`;
  const ends = (inner: string) => `<div class="fi-scale">${it.low ? `<span class="fi-end">${esc(it.low)}</span>` : ''}${inner}${it.high ? `<span class="fi-end">${esc(it.high)}</span>` : ''}</div>`;
  switch (it.type) {
    case 'stars':
      return head + ends(`<span class="fi-stars">${STAR.repeat(Math.max(3, Math.min(10, it.points ?? 5)))}</span>`);
    case 'faces':
      return head + `<div class="fi-faces">${(it.points === 5 ? FACES : FACES4).join('')}</div>`;
    case 'thumbs':
      return head + `<div class="fi-faces">${[180, 90, 0].map(THUMB).join('')}</div>`;
    case 'scale':
      return head + ends(`<span class="fi-boxes">${Array.from({ length: Math.max(2, Math.min(10, it.points ?? 5)) }, (_, k) => `<span>${k + 1}</span>`).join('')}</span>`);
    case 'choice':
    case 'checklist':
    case 'rank':
      return head + `<div class="fi-opts">${(it.options ?? []).filter(Boolean).map((o, k) => `<span><i class="fi-${it.type}"></i>${it.letters ? `<b class="ml">${optionLetter(k)}</b>` : ''}${esc(o)}</span>`).join('')}</div>`;
    default:
      return head + `<div class="lines">${'<span class="line"></span>'.repeat(2)}</div>`;
  }
}

// The widths of pictures standing side by side with nothing else on their line, as grid columns; null for any other line.
function pictureRow(list: Run[]): string | null {
  const pics = list.flatMap((r) => (r.pic ? [r.pic] : []));
  if (pics.length < 2 || list.some((r) => !r.pic && (r.t === undefined || r.t.trim() || r.t.includes('\n')))) return null;
  const preset: Record<string, number> = { s: 28, m: 46, l: 70 };
  const wide = pics.map((p) => p.placement?.widthMm ?? (Number(p.mm) > 0 ? Number(p.mm) : Number(p.w) > 0 ? Math.max(9.2, Math.round(Number(p.w) * 460 / 300) / 10) : preset[p.size]));
  return wide.map((w) => `minmax(0,${w ? w + 'mm' : '1fr'})`).join(' ');
}

// A diagram on paper: the same layout as on screen, the lines drawn for the layout's fixed places.
const RINGP: Record<string, [number, number]> = { T: [1, 2], TR: [1, 3], R: [2, 3], BR: [3, 3], B: [3, 2], BL: [3, 1], L: [2, 1], TL: [1, 1] };
const MINDP = ['L', 'R', 'T', 'B', 'TL', 'TR', 'BR', 'BL'];
const CYCLEP: Record<number, string[]> = { 3: ['T', 'BR', 'BL'], 4: ['T', 'R', 'B', 'L'], 5: ['T', 'R', 'BR', 'BL', 'L'], 6: ['TL', 'TR', 'R', 'BR', 'BL', 'L'] };
const endHtml = (b: Extract<Block, { kind: 'diagram' }>, i: number) => (b.labelRuns?.[i]?.length ? runs(b.labelRuns[i]!) : esc(b.labels[i] ?? ''));
function diagramHtml(b: Extract<Block, { kind: 'diagram' }>): string {
  const k = b.dkind;
  const n = b.cells.length;
  const inner = (c: { label: string; blocks: Block[]; labelRuns?: Run[] }) => `${c.label ? `<span class="dgw-l">${c.labelRuns?.length ? runs(c.labelRuns) : esc(c.label)}</span>` : ''}${c.blocks.map(block).join('')}`;
  const at = (i: number): [number, number] | null => (k === 'mind' ? (i ? RINGP[MINDP[(i - 1) % 8]] : [2, 2]) : k === 'cycle' ? RINGP[(CYCLEP[n] ?? CYCLEP[6])[i % 6]] : null);
  const cellsHtml = b.cells.map((c, i) => { const g = at(i); return `<div class="dgw-c c${i}${i === 0 && (k === 'mind' || k === 'tree') ? ' main' : ''}"${g ? ` style="grid-row:${g[0]};grid-column:${g[1]}"` : ''}>${inner(c)}</div>`; });
  let body = '';
  // Branches on branches: a chart that branches down the page, the same boxes and lines for a tree and a mind map.
  const lay = (k === 'mind' || k === 'tree') ? layoutOf(k, b.cells) : null;
  // Roughly how wide a box's longest word is, in mm, and the width there is for the diagram.
  const wordMm = (c: (typeof b.cells)[number]) => 1.9 * Math.max(4, ...c.blocks.flatMap((x) => (x.kind === 'p' ? x.runs.map((q) => (q.blank ? q.blank / 2 : Math.max(0, ...(q.t ?? '').split(/\s+/).map((w) => w.length)))) : [8])));
  const roomMm = SHEET_COLS > 1 ? 76 : 168;
  if (lay) {
    const kidsOf = (i: number) => lay.parent.flatMap((p, j) => (p === i ? [j] : []));
    const flat = k === 'mind' && !lay.depth.some((d) => d > 1);
    // More than eight branches round the middle: half at its right and half at its left, as on screen.
    const longest = Math.max(0, ...b.cells.slice(1).map(wordMm));
    if (lay.deep && flat && 2 * (longest + 9) + wordMm(b.cells[0]) + 18 <= roomMm) {
      const side = (s: number) => `<ul class="dgw-side ${s > 0 ? 'r' : 'l'}">${lay.places.flatMap((p, i) => (p.side === s ? [`<li>${cellsHtml[i]}</li>`] : [])).join('')}</ul>`;
      return `<figure class="dgw k-mind">${b.title ? `<figcaption class="dgw-t">${b.titleRuns?.length ? runs(b.titleRuns) : esc(b.title)}</figcaption>` : ''}<div class="dgw-s dgw-mid">${side(-1)}${cellsHtml[0]}${side(1)}</div></figure>`;
    }
    // Branches that don't fit beside each other across the sheet go down it, each under the box it hangs on.
    const across = b.cells.reduce((w, c, i) => w + (kidsOf(i).length ? 0 : wordMm(c) + 10), 0);
    if ((lay.deep || k === 'tree') && across > roomMm) {
      const down = (i: number): string => { const kids = kidsOf(i); return `<li>${cellsHtml[i]}${kids.length ? `<ul>${kids.map(down).join('')}</ul>` : ''}</li>`; };
      return `<figure class="dgw k-${k}">${b.title ? `<figcaption class="dgw-t">${b.titleRuns?.length ? runs(b.titleRuns) : esc(b.title)}</figcaption>` : ''}<div class="dgw-s"><ul class="dgw-out">${down(0)}</ul></div></figure>`;
    }
  }
  if (lay?.deep) {
    const branch = (i: number): string => {
      const kids = lay.parent.map((p, j) => (p === i ? j : -1)).filter((j) => j >= 0);
      return `<li>${cellsHtml[i]}${kids.length ? `<ul>${kids.map(branch).join('')}</ul>` : ''}</li>`;
    };
    return `<figure class="dgw dgw-deep k-${k}">${b.title ? `<figcaption class="dgw-t">${b.titleRuns?.length ? runs(b.titleRuns) : esc(b.title)}</figcaption>` : ''}<div class="dgw-s"><ul class="dgw-tree">${branch(0)}</ul></div></figure>`;
  }
  if (k === 'mind' || k === 'cycle') {
    const pt = (g: [number, number]) => [(g[1] - 0.5) * 100, (g[0] - 0.5) * 100];
    const pts = b.cells.map((_, i) => pt(at(i)!));
    const segs = k === 'mind' ? pts.slice(1).map((q) => [pts[0], q]) : pts.map((q, i) => [q, pts[(i + 1) % n]]);
    const lines = segs.map(([a, c]) => { const dx = c[0] - a[0]; const dy = c[1] - a[1]; const s = k === 'cycle' ? 0.3 : 0; return `<line x1="${a[0] + dx * s}" y1="${a[1] + dy * s}" x2="${c[0] - dx * s}" y2="${c[1] - dy * s}"${k === 'cycle' ? ' marker-end="url(#dgw-a)"' : ''}/>`; }).join('');
    body = `<svg class="dgw-svg" viewBox="0 0 300 300" preserveAspectRatio="none"><defs><marker id="dgw-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6"/></marker></defs>${lines}</svg><div class="dgw-grid">${cellsHtml.join('')}</div>`;
  } else if (k === 'flow') body = `<div class="dgw-row">${cellsHtml.join('<span class="dgw-ar">→</span>')}</div>`;
  else if (k === 'steps') body = `<div class="dgw-steps">${cellsHtml.join('<svg class="dgw-down" viewBox="0 0 20 14" aria-hidden="true"><path d="M6.5 0H13.5V6H20L10 14L0 6H6.5Z"/></svg>')}</div>`;
  else if (k === 'tree') body = `<div class="dgw-root">${cellsHtml[0] ?? ''}</div><div class="dgw-kids" style="grid-template-columns:repeat(${Math.max(1, n - 1)},1fr)">${cellsHtml.slice(1).join('')}</div>`;
  // A cline whose words are too long to stand side by side runs down the sheet, as it does on a phone.
  else if (k === 'cline' && Math.max(...b.cells.map(wordMm)) + 3 > roomMm / n) body = `<div class="dgw-fall"><span>${endHtml(b, 0)}</span><div><i class="up"></i>${cellsHtml.join('')}<i class="dn"></i></div><span>${endHtml(b, 1)}</span></div>`;
  else if (k === 'cline') body = `<div class="dgw-scale"><span>${endHtml(b, 0)}</span><i></i><span>${endHtml(b, 1)}</span></div><div class="dgw-cols" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${cellsHtml.join('')}</div>`;
  else if (k === 'quad') body = `<span class="dgw-ax x0">${endHtml(b, 0)}</span><span class="dgw-ax x2">${endHtml(b, 2)}</span><div class="dgw-q">${cellsHtml.join('')}</div><span class="dgw-ax x3">${endHtml(b, 3)}</span><span class="dgw-ax x1">${endHtml(b, 1)}</span>`;
  else if (k === 'pyramid') body = `<div class="dgw-pyr">${b.cells.map((c, i) => { const w = ((i + 0.5) / n + 0.35) / 1.35; const t = ((i / n + 0.35) / 1.35) / w; /* The words keep inside the band's top, its narrowest line. */ return `<div class="dgw-c" style="width:${(w * 100).toFixed(1)}%;padding-inline:calc(${((1 - t) * 50 * w).toFixed(1)}% + 1mm);clip-path:polygon(${((1 - t) * 50).toFixed(1)}% 0,${(100 - (1 - t) * 50).toFixed(1)}% 0,100% 100%,0 100%)">${inner(c)}</div>`; }).join('')}</div>`;
  else body = `<div class="dgw-cols" style="grid-template-columns:${k === 'venn' ? '1fr .7fr 1fr' : `repeat(${n},1fr)`}">${cellsHtml.join('')}</div>`;
  return `<figure class="dgw k-${k}">${b.title ? `<figcaption class="dgw-t">${b.titleRuns?.length ? runs(b.titleRuns) : esc(b.title)}</figcaption>` : ''}<div class="dgw-s">${body}</div></figure>`;
}

function block(b: Block): string {
  if (b.kind === 'pagebreak') return '<div class="ws-pb"></div>';
  if (b.kind === 'nextcolumn') return ''; // taskUnit makes the columns
  switch (b.kind) {
    // Only slides read these: paper has their activity, cards and answers in places of their own.
    case 'live': return '';
    case 'activity': return HERE.get(b.at) ?? '';
    case 'form':
      return `<div class="form">${b.title ? `<p class="form-t">${esc(b.title)}</p>` : ''}${b.peer ? '<p class="form-name">Classmate’s name <span class="line"></span></p>' : ''}${b.items.map(formItem).join('')}${b.score ? scorePaperHtml(b.score) : ''}</div>`;
    case 'draw':
      return `${b.prompt ? `<p>${esc(b.prompt)}</p>` : ''}<div class="draw-box"></div>`;
    case 'media': {
      const info = SOUNDS[b.id];
      // A Collab document prints a code for each recording; a lesson has one code for them all, at its end.
      if ((b.game || b.mini || QR_ON) && info?.svg) return `<div class="qr-block"><span class="qr-code">${info.svg}</span><span class="qr-text"><span class="qr-kind">${b.game || b.mini ? 'Scan to play' : b.video ? 'Scan to watch' : 'Scan to listen'}</span><strong>${esc(b.title)}</strong>${b.game && !b.guest ? '<span>Sign in with your class account.</span>' : ''}<span class="qr-url">${esc(b.guest || b.mini ? info.url.replace(/^https?:\/\//, '') : info.url.replace(/^https?:\/\//, '').split('/')[0])}</span></span></div>`;
      // Said on the line of its instruction (mediaChips).
      if (LIFTED.has(b)) return '';
      const n = MEDIA_NO[b.id];
      return `<p class="qr-plain"><span class="qr-kind">${b.mini ? GAME : b.video ? FILM : SOUND}${n?.label ?? (b.mini ? 'Game' : b.video ? 'Video' : 'Listening')}</span>${n?.title || (!n && b.title) ? ` <strong>${esc(n?.title || b.title)}</strong>` : ''}</p>`;
    }
    case 'dict':
      return `<div class="dcut-wrap">${renderToStaticMarkup(createElement(DictCutout, { word: b.word, d: {...b.d,image:b.d.image?MEDIA[b.d.image]?.data??(b.d.image.startsWith('media:')?'':b.d.image):''} }))}</div>`;
    case 'glossary':
      return `<div class="gloss"><span class="gloss-h">Glossary</span>${b.items
        .map(({ word, d }) => `<p>${d.image&&(MEDIA[d.image]?.data||!d.image.startsWith('media:'))?`<img style="width:90px;height:90px;object-fit:contain;float:right" src="${esc(MEDIA[d.image]?.data||d.image)}" alt="${esc(d.imageAlt||word)}">`:''}<b>${esc(word)}</b>${d.pos ? ` <i>(${esc(d.pos)})</i>` : ''}${d.ipa ? ` <span class="ipa">${esc(d.ipa)}</span>` : ''}${d.meaning ? ` ${esc(d.meaning)}` : ''}${translationsFor(d, null).map(([l, v]) => ` <span class="gloss-tr">${esc(l)}: ${esc(v)}</span>`).join('')}</p>`)
        .join('')}</div>`;
    case 'p':
      if (b.as) return `<p class="bx-l bx-${esc(b.as)}"><span>${runs(b.runs)}</span></p>`;
      if (b.heading) return `<p class="sub">${runs(b.runs)}</p>`;
      if (b.list === 'number' && b.mark !== undefined) return `<p class="li label"><span class="mk">${esc(b.mark)}</span><span>${runs(b.runs)}</span></p>`;
      if (b.list === 'bullet' && b.mark === '') return `<p class="li"><span class="mk"></span><span>${runs(b.runs)}</span></p>`;
      if (b.list) return `<p class="li ${b.list}"><span class="mk"></span><span>${runs(b.runs)}</span></p>`;
      if (!b.align) { const row = pictureRow(b.runs); if (row) return `<p class="pics" style="grid-template-columns:${row}">${runs(b.runs)}</p>`; }
      return `<p${b.align ? ` style="text-align:${b.align}"` : ''}>${runs(b.runs)}</p>`;
    case 'diagram':
      return diagramHtml(b);
    case 'calendar':
      return calendarPaperHtml(b.attrs, b.n, richHtml(b.rich));
    case 'clock':
      return clockPaperHtml(b.attrs, b.n, richHtml(b.rich));
    case 'panels':
      return panelsPaperHtml(b.look, b.cols, b.panels.map((p) => ({ ...p, html: p.blocks.map(block).join('') })));
    case 'cue':
      return cueCardsPaperHtml(b.attrs, richHtml(b.rich));
    case 'snake':
      return `<div class="ws-snk">${snakeSvg(b.letters)}</div>`;
    case 'figure': {
      // Charts and maps print as a sharp picture of the same drawing, with the caption under it.
      const src = figureDataUrl(b.figure);
      return `<figure class="ws-fig ws-fig-${b.figure.kind}">${src ? `<img src="${src}" alt="${esc(b.figure.title || (b.figure.kind === 'chart' ? 'Chart' : 'Map'))}">` : ''}${b.caption ? `<figcaption>${b.rich?.caption ? runs(b.rich.caption) : esc(b.caption)}</figcaption>` : ''}</figure>`;
    }
    case 'timeline':
      return `<figure class="tl">${b.a.title ? `<figcaption class="tl-title">${b.rich?.title ? runs(b.rich.title) : esc(b.a.title)}</figcaption>` : ''}${timelineSvgString(b.a, 'var(--accent, #a6463a)', SHEET_WIDE)}${b.a.sentence ? `<p class="tl-sentence">${b.rich?.sentence ? runs(b.rich.sentence) : esc(b.a.sentence)}</p>` : ''}</figure>`;
    case 'note':
      return `<p class="note">${esc(b.text.replace(/^\[|\]$/g, ''))}</p>`;
    case 'box':
      return `<div class="wordbox">${b.words.map((w, i) => `<span${b.used?.some((u) => u.trim().toLowerCase() === w.trim().toLowerCase()) ? ' class="w-used"' : ''}>${b.rich?.[i]?.length ? runs(b.rich[i]!) : esc(w)}</span>`).join('')}</div>`;
    case 'lines': {
      const hint = b.prompt ? `<span class="lines-hint">${esc(b.prompt)}</span>` : '';
      if (!b.text) return `<div class="lines">${hint}${'<span class="line"></span>'.repeat(b.count)}</div>`;
      // A learner's own answer, written on the lines: enough lines for what they wrote.
      const paras = b.text.split('\n');
      const need = paras.reduce((sum, p) => sum + Math.max(1, Math.ceil(p.length / 78)), 0);
      return `<div class="lines">${hint}<div class="lines-mine"><span class="mine-text">${paras.map(esc).join('<br>')}</span>${'<span class="line"></span>'.repeat(Math.max(b.count, need))}</div></div>`;
    }
    case 'match': {
      const n = Math.max(b.left.length, b.right.length);
      return `<div class="match">${Array.from({ length: n }, (_, i) => `<span class="m-l">${b.left[i] ? `<b class="qn">${b.n ? b.n + i : i + 1}</b><span class="m-t${picOnly(b.left[i]) ? ' pic-w' : ''}">${b.leftRuns?.[i]?.length ? runs(b.leftRuns[i]!) : esc(b.left[i])}</span><span class="m-ans">${b.mine?.[i] ? `<span class="m-mine">${esc(b.mine[i])}</span>` : ''}</span>` : ''}</span><span class="m-r">${b.right[i] ? `<b class="ml">${LET[i]}</b>${b.rightRuns?.[i]?.length ? runs(b.rightRuns[i]!) : picOnly(b.right[i]) ? `<span class="pic-w">${esc(b.right[i])}</span>` : esc(b.right[i])}` : ''}</span>`).join('')}</div>`;
    }
    case 'table': {
      // Sorting into columns: labelled columns with room to write, as on screen.
      if (b.head) return `<div class="sortcols">${b.rows[0].map((c, ci) => `<div class="sortcol"><span class="sortcol-h">${b.cells?.[0]?.[ci]?.length ? runs(b.cells[0][ci]) : esc(c)}</span>${'<span class="line"></span>'.repeat(b.rows.length - 1)}</div>`).join('')}</div>`;
      if (b.table) {
        // Its widths, colours, merged cells and lines as the teacher set them; with none set, the house look.
        const t = resolveTable(b.table), inside = new Map(t.rows.flatMap((r, ri) => r.cells.flatMap((c, ci) => { const own = b.cellBlocks?.[ri]?.[ci]; return own ? [[c, own.map(block).join('')] as const] : []; })));
        const at = new Map(t.rows.flatMap((r, ri) => r.cells.map((c, ci) => [c, b.cells?.[ri]?.[ci] ?? []] as const)));
        return tableHtml(t, (_n, c) => inside.get(c) ?? runs(at.get(c)!), { className: 'grid' + (t.striped && !t.set ? ' striped' : '') + (t.lines !== 'all' && !t.set ? ` lines-${t.lines}` : '') });
      }
      const puzzle = !b.structure && b.rows.length > 1 && b.rows.slice(1).every((r) => r.every((c) => c.length <= 2));
      return `<table class="${b.board ? `grid board board-${b.board}` : puzzle ? 'puzzle' : 'grid'}"><tbody>${b.rows
        .map((r, ri) => (ri === 0 && puzzle ? '' : `<tr>${r.map((c, ci) => { const rich = b.cells?.[ri]?.[ci]; const inner = rich && !puzzle ? runs(rich) : esc(c); const cell = b.structure?.[ri]?.[ci]; if (cell) { const tag = cell.header ? 'th' : 'td'; return `<${tag} rowspan="${cell.rowspan}" colspan="${cell.colspan}">${inner}</${tag}>`; } return ri === 0 ? `<th>${inner}</th>` : c === '■' ? '<td class="blk"></td>' : `<td>${/^\d+$/.test(c) && puzzle ? `<i>${esc(c)}</i>` : inner}</td>`; }).join('')}</tr>`))
        .join('')}</tbody></table>`;
    }
    case 'subtask':
      return `<div class="subex"><div class="subex-h"><b class="subex-l">${esc(b.letter)}</b><span>${mediaChips(b.blocks)}${b.runs?.length ? runs(b.runs) : esc(b.text)}</span></div><div class="subex-b">${b.blocks.map(block).join('')}</div></div>`;
    case 'callout': {
      // Text boxes print exactly as they look on screen: the same drawing and the same styles.
      if (b.part) return pieceHtml(b.part, b.blocks.map(block).join(''));
      if (b.box) return boxHtml(b.box, b.blocks.map(block).join(''));
      // emails, web pages and notes become a framed text in a sans font, like a coursebook "realia" box;
      // rule and tip boxes get a light grey tint with their label
      const realia = ['paper', 'email', 'web', 'letter', 'message', 'note', 'sticky', 'box', 'names'].includes(b.style) && !b.label;
      return `<div class="callout${realia ? ' realia' : ''}${b.style === 'names' ? ' names' : ''}">${b.label ? `<div class="c-label">${b.labelRuns?.length ? runs(b.labelRuns) : esc(b.label)}</div>` : ''}${b.blocks.map(block).join('')}</div>`;
    }
  }
}

// The task number. Exam Prep calls each task a part, as on screen: “Part 2”, then its questions.
const exNum = (num: number) => STYLE === 'exam' ? `<b class="ex-n"><span class="ex-part">Part </span>${num}</b>` : `<b class="ex-n">${num}</b>`;
const markBox = (n: number) => `<span class="markbox"><span class="mb-blank"></span><span class="mb-max">${n}</span></span>`;

// Two columns, as on screen: what is before the teacher's Next column and what comes after it, across the page. Young
// learners' columns stand one under the other on screen, so they do here. A page break in the task, an activity that
// needs the page's width (a maze, a board), or a side with nothing to print, keeps them one under the other too, as does a task too tall for a page (foldColumns).
function sideBySide(t: WsTask): { at: number; wide: boolean } | null {
  const at = t.blocks.findIndex((b) => b.kind === 'nextcolumn'), b = t.blocks[at];
  if (b?.kind !== 'nextcolumn' || STYLE === 'young' || t.blocks.some((x) => x.kind === 'pagebreak' || (x.kind === 'activity' && isWide(t, x.at)))) return null;
  const has = (list: Block[]) => list.some((x) => block(x).trim());
  return has(t.blocks.slice(0, at)) && has(t.blocks.slice(at + 1)) ? { at, wide: !!b.wide } : null;
}

// A table with a crossword, a calendar, a clock or another drawing in a cell: half a page is too narrow for it.
const drawnInCells = (blocks: Block[]): boolean => blocks.some((b) => b.kind === 'subtask' || b.kind === 'callout' || b.kind === 'live' ? drawnInCells(b.blocks) : b.kind === 'table' && !!b.cellBlocks?.some((r) => r.some((c) => c?.some((x) => !['p', 'box', 'lines', 'note'].includes(x.kind)))));

// The whole phonemic chart is as tall as a column when it stands in one. Across the page its vowels stand side by side
// and its consonants in eights, so it takes half a page and stays whole. On A5 the consonants alone need the width too.
const hasWholeChart = (x: unknown): boolean => {
  if (!x || typeof x !== 'object') return false;
  const phon = (x as { phon?: { type?: string; a?: { part?: unknown } } }).phon;
  return (phon?.type === 'phonChart' && ['all', SMALL ? 'cons' : 'all'].includes(String(phon.a?.part ?? 'all'))) || Object.values(x).some(hasWholeChart);
};

// lead: what stands first under the instruction (which worksheet to take); more: what comes last.
// attrs: data-wide (it needs the width of the page, also in Dense) and data-flow (several parts: it may go on to
// the next page between two of them, and is never made smaller).
function taskUnit(t: WsTask, num: number, marks: boolean, lead = '', more = '', attrs = '') {
  const cols = sideBySide(t);
  if ((cols || drawnInCells(t.blocks) || hasWholeChart(t.blocks)) && !attrs.includes('data-wide')) attrs += ' data-wide="1"';
  const componentId = t.id || `task-${num}`;
  const measuredBlock = (b: Block, i: number) => block(b).replace(/^<([a-z][a-z0-9]*)(?=[\s>])/i, `<$1 data-component-id="${esc(componentId)}-block-${i + 1}"`);
  const head = t.instructions?.trim() || t.title;
  const runsText = (t.instrRuns ?? []).map((r) => r.t ?? '').join('').trim();
  const firstIndex = t.blocks.findIndex(b=>b.kind==='subtask');
  const first = t.blocks[firstIndex];
  // A task with no main instruction and a sub-task: "1  a  The sub-task's instruction"
  // on one line, as in a coursebook.
  if (!cols && !t.instructions?.trim() && !runsText && first?.kind === 'subtask') {
    const rest = t.blocks.slice(firstIndex+1);
    return `<div class="unit task"${attrs} data-component-id="${esc(componentId)}"><div class="ex-head">${exNum(num)}<b class="subex-l">${esc(first.letter)}</b><span class="ex-text">${identityHtml(t.identity)}${exIcons(t)}${mediaChips([...t.blocks.slice(0, firstIndex), ...first.blocks, ...rest])}${esc(first.text)}</span></div><div class="ex-body">${lead}${t.blocks.slice(0,firstIndex).map(block).join('')}<div class="subex-b">${first.blocks.map(measuredBlock).join('')}</div>${rest.map(block).join('')}${more}</div>${marks && t.marks ? `<div class="ex-mark">${markBox(t.marks)}</div>` : ''}</div>`;
  }
  const vl = versionLetter(t.variant);
  return `<div class="unit task"${attrs} data-component-id="${esc(componentId)}"><div class="ex-head">${exNum(num)}${STYLE === 'exam' ? examRange(t) : ''}<span class="ex-text">${identityHtml(t.identity)}${t.variant && vl && !HEADED ? `<span class="ws-vsign">${versionSignHtml(vl)}</span> ` : ''}${exIcons(t)}${mediaChips(t.blocks)}${t.instrRuns ? runs(t.instrRuns) : esc(head)}${t.variant && !vl && !HEADED ? ' · '+esc(t.variant) : ''}</span></div><div class="ex-body">${lead}${cols ? `<div class="ws-two${cols.wide ? ' wide' : ''}"><div>${t.blocks.slice(0, cols.at).map(measuredBlock).join('')}</div><div>${t.blocks.slice(cols.at + 1).map((b, i) => measuredBlock(b, cols.at + 1 + i)).join('')}</div></div>` : STYLE === 'young' ? drawBeside(t.blocks, measuredBlock, SHEET_COLS) : t.blocks.map(measuredBlock).join('')}${more}</div>${marks && t.marks ? `<div class="ex-mark">${markBox(t.marks)}</div>` : ''}</div>`;
}

// Whose sheet it is (Learner A, or a version's own name) is said once, in the heading, never again at each task. A task says
// it only on a page that holds more than one version.
let HEADED = false;
const headingFor = (title: string, items: WsItem[], letter = ''): { title: string; letter: string; headed: boolean } => {
  const names = [...new Set(items.flatMap((i) => (i.kind === 'task' && i.task.variant ? [i.task.variant] : [])))];
  if (letter || names.length !== 1) return { title, letter, headed: !!letter };
  const own = versionLetter(names[0]);
  return { title: own || isLevel(names[0]) ? title : `${title} · ${names[0]}`, letter: own, headed: true };
};

// ---------------------------------------------------------------- Worksheets
// An activity on a sheet of its own is a worksheet after the lesson: Worksheet 1, Worksheet 2, in the order of the
// lesson. The task says which one to take ("Worksheet 2 · One for your group"). The teacher moves an activity there;
// what learners cut, and Learner A and B's sheets, always are one (src/communicative/paperKinds.ts). A task in
// versions is Worksheets 2A, 2B…, and an ordinary task's own cards to cut out are a worksheet in the same series.
export type Worksheet = {
  key: string; // the same every time, so a teacher can choose which to print
  no: number;
  taskId: string;
  taskNo: number;
  title: string;
  form: PaperForm;
  letters: string[]; // A, B… when learners have different sheets
  line: string; // for the learner, in the lesson
  each: string; // for the teacher, on the worksheet: how many to print
  repeat?: boolean; // a small set of cards is printed again on the same page, for another group
  sheets: () => { html: string; form: 'landscape' | 'portrait' | 'cards'; letter?: string; own?: boolean }[];
};
// Tasks printed together in two or more versions (Learner A, Learner B), by family.
function versionFamilies(tasks: WsTask[]) {
  const families = new Map<string, WsTask[]>();
  for (const t of tasks) if (t.family) families.set(t.family, [...(families.get(t.family) ?? []), t]);
  for (const [id, family] of families) if (family.length < 2 || family.some((t) => t.variant && !/^[A-Z]$/.test(t.variant))) families.delete(id);
  return families;
}
// Task numbers as printed: an activity printed in its versions is one task, with one number, as on screen.
export function taskNumbers(items: WsItem[]) {
  const tasks = items.flatMap((i) => (i.kind === 'task' ? [i.task] : []));
  // Whatever its versions are called (A and B, Learner A, two stories), and however they are laid out.
  const sets = new Map<string, number>();
  for (const t of tasks) if (t.family) sets.set(t.family, (sets.get(t.family) ?? 0) + 1);
  const paired = { has: (t: WsTask) => !!t.family && sets.get(t.family)! > 1 };
  const out = new Map<WsTask, number>(), seen = new Map<string, number>();
  let n = 0;
  for (const t of tasks) {
    const family = paired.has(t) ? t.family! : '';
    if (!family || !seen.has(family)) n++;
    if (family && !seen.has(family)) seen.set(family, n);
    out.set(t, family ? seen.get(family)! : n);
  }
  return out;
}
type ActivityConfig = NonNullable<WsTask['activities']>[number];
// One activity printed on its own is always on its sheet.
const kindOf = (t: WsTask, c: ActivityConfig) => paperKind(c, ALONE ? 'sheet' : t.place);
const isInline = (t: WsTask, c: ActivityConfig) => ['none', 'inline'].includes(kindOf(t, c).form);
// An activity that isn't finished, such as a Bingo with too few words, never stops the rest of the lesson from printing.
const printed = (...given: Parameters<typeof printActivity>): ActivityPrintPiece[] => {
  try { return printActivity(...given); } catch (e) { console.warn('An activity could not be printed', e); return []; }
};
const activityPieces = (t: WsTask, c: ActivityConfig) => printed(c, { mono: MONO, media: MEDIA, sheet: !isInline(t, c), renderItem: (item) => (t.activityBlocks?.[item.id] ?? []).map(block).join(''), words: cardWords(t) });
// An activity in several parts is several sheets, so each starts a page of its own.
const sheetPieces = (pieces: ActivityPrintPiece[], form: PaperForm) => pieces.filter((p) => !p.teacher).map((p, i) => ({ html: p.html, form: p.cutout ? ('cards' as const) : form === 'landscape' ? ('landscape' as const) : ('portrait' as const), letter: p.letter, own: i > 0 && !p.cutout }));
// What learners cut out of an activity that prints in the lesson: the role cards of a case conference.
const cutPieces = (t: WsTask, c: ActivityConfig) => isInline(t, c) ? activityPieces(t, c).filter((p) => p.cutout) : [];

// A version's sheet: its task with its activities where they stand, then those that end it or have a design of their own.
const versionHtml = (v: WsTask, no: number) => {
  const pieces = (at: number) => activityPieces(v, v.activities![at]).filter((p) => !p.teacher).map((p) => p.html);
  return withActivities(v, (at) => inPieces(pieces(at)), (own, last) => taskUnit(own, no, false) + (v.activities ?? []).map((c, at) => (last.includes(at) || !isInline(v, c) ? pieces(at).join('') : '')).join(''));
};

/** The worksheets a lesson prints, in order, with their numbers. */
export function worksheetsOf(items: WsItem[], alone = false): Worksheet[] {
  ALONE = alone;
  const tasks = items.flatMap((i) => (i.kind === 'task' ? [i.task] : []));
  const families = versionFamilies(tasks), numbers = taskNumbers(items);
  const out: Worksheet[] = [];
  const add = (w: Omit<Worksheet, 'no'>) => out.push({ ...w, no: out.length + 1 });
  const done = new Set<string>();
  tasks.forEach((t, at) => {
    const base = { taskId: t.id ?? '', taskNo: numbers.get(t)! };
    const id = t.id || `task-${at + 1}`;
    const family = t.family ? families.get(t.family) : undefined;
    if (family) {
      if (done.has(t.family!)) return;
      done.add(t.family!);
      const letters = family.map((v, n) => versionLetter(v.variant) || String.fromCharCode(65 + n));
      add({ ...base, key: `${t.family}:versions`, title: t.title.trim() || 'Versions', form: VERSIONS_PAPER.form, letters, line: VERSIONS_PAPER.line, each: letters.length > 2 ? 'One set for each group' : VERSIONS_PAPER.each,
        sheets: () => family.map((v, n) => ({ html: versionHtml({ ...v, variant: undefined }, base.taskNo), form: 'portrait' as const, letter: letters[n] })) });
    }
    const own = (t.activities ?? []).filter((c) => (isInline(t, c) ? cutPieces(t, c).length > 0 : kindOf(t, c).form !== 'teacher'));
    const cards = (t.cutouts ?? []).filter((c) => c.cards.length);
    // The teacher's own name for the task, when this is its only worksheet; else what the activity is.
    const name = own.length + cards.length === 1 && !/^(untitled )?task\s*\d*$/i.test(t.title.trim()) ? t.title.trim() : '';
    if (!family) for (const c of own) {
      const cut = cutPieces(t, c), kind = cut.length ? { ...CARDS_PAPER, line: 'One role card each' } : kindOf(t, c);
      const letters = kind.form !== 'halves' ? [] : c.kind === 'spot' ? (c.settings.versions ?? []).map((_, n) => String.fromCharCode(65 + n)) : ['A', 'B'];
      add({ ...base, key: `${id}:${c.id}`, title: (cut.length ? cut[0].label : name || c.settings.formTitle?.trim()) || ACTIVITY_LABELS[c.kind], form: kind.form, letters, line: kind.line, each: letters.length > 2 ? 'One set for each group' : kind.each, repeat: !cut.length && kind.form === 'cards' && kind.each === CARDS_PAPER.each,
        sheets: () => sheetPieces(cut.length ? cut : activityPieces(t, c), kind.form) });
    }
    cards.forEach((set, n) => add({ ...base, key: `${id}:cards${n || ''}`, title: name || 'Cards', form: 'cards', letters: [], line: CARDS_PAPER.line, each: CARDS_PAPER.each, repeat: true,
      sheets: () => [{ form: 'cards', html: `<div class="cut-set">${set.cards.map((c) => `<div class="cut-card"><span class="cut-title">${c.titleRuns ? runs(c.titleRuns) : esc(c.title)}</span><div class="cut-body">${c.blocks.map(block).join('')}</div>${set.symbol ? `<span class="cut-sym">${esc(set.symbol)}</span>` : ''}</div>`).join('')}</div>` }] }));
  });
  return out;
}

/** Whether a worksheet goes with this task. Versions share a number, so a task's id decides; the sheet of a task in A and B is the whole family's. */
export const isWorksheetOf = (w: Worksheet, t: WsTask, num: number) => (t.id ? w.taskId === t.id || (!!t.family && w.key === `${t.family}:versions`) : w.taskNo === num);
/** "One each: A or B" and so on: who takes what, in words. */
export const worksheetLine = (w: Worksheet) => w.line + (w.letters.length ? lettersLine(w.letters) : '');

// Under the instruction in the lesson: which worksheet to take. Several in one task get a line each, with the
// activity's name. An activity without a worksheet says where its words are.
function worksheetLines(t: WsTask, sheets: Worksheet[], num: number): string {
  const mine = sheets.filter((w) => isWorksheetOf(w, t, num));
  const own = mine.map((w) => `<p class="ws-ref" data-key="${esc(w.key)}"><b>Worksheet ${w.no}</b>${mine.length > 1 ? `<span class="ws-ref-what">${esc(w.title)}</span>` : ''}<span>${w.letters.length ? `<span class="ws-ref-each">${esc(w.line)}</span>${esc(lettersLine(w.letters))}` : esc(w.line)}</span></p>`);
  const words = (t.activities ?? []).filter((c) => kindOf(t, c).form === 'teacher').map((c) => `<p class="ws-ref ws-ref-plain"><b>${esc(ACTIVITY_LABELS[c.kind])}</b><span>${esc(kindOf(t, c).line)}</span></p>`);
  return [...own, ...words].join('');
}
// The activities that print here, in their task.
const inLesson = (t: WsTask, only?: number) => (t.activities ?? []).flatMap((c, at) => (isInline(t, c) && (only === undefined || only === at) ? activityPieces(t, c).filter((p) => !p.cutout && !p.teacher && (!p.letter || p.letter === 'A')).map((p) => p.html) : []));
const isWide = (t: WsTask, at: number) => { const c = t.activities?.[at]; return !!c && isInline(t, c) && WIDE_KINDS.includes(c.kind); };
const inPieces = (pieces: string[]) => pieces.map((html) => `<div class="pa-piece">${html}</div>`).join('');
/** What a block holds, changed: a box, a part, panels, a diagram and a table with more than text in its cells. */
const within = (b: Block, change: (list: Block[]) => Block[]): Block =>
  b.kind === 'callout' || b.kind === 'subtask' ? { ...b, blocks: change(b.blocks) }
    : b.kind === 'panels' ? { ...b, panels: b.panels.map((p) => ({ ...p, blocks: change(p.blocks) })) }
      : b.kind === 'diagram' ? { ...b, cells: b.cells.map((c) => ({ ...c, blocks: change(c.blocks) })) }
        : b.kind === 'table' && b.cellBlocks ? { ...b, cellBlocks: b.cellBlocks.map((r) => r.map((c) => c && change(c))) } : b;
/** A task's blocks with its activities where they stand, and only those that print here: one on a worksheet of its own,
 *  and a box with nothing else in it, leave nothing behind. */
function activitiesInPlace(t: WsTask, here = (c: ActivityConfig) => isInline(t, c)): Block[] {
  if (!t.activities?.length) return t.blocks;
  const keep = (list: Block[]): Block[] => list.flatMap((b): Block[] => {
    if (b.kind === 'activity') return t.activities![b.at] && here(t.activities![b.at]) ? [b] : [];
    const own = within(b, keep);
    const empty = own.kind === 'callout' && b.kind === 'callout' && !!b.blocks.length && !own.blocks.length;
    return empty && !(isReading(b.box?.style) && (String(b.box?.label ?? '').trim() || b.box?.src)) ? [] : [own];
  });
  return keep(t.blocks);
}
/** The same for Word, which has a line in the place of each activity. */
export const wordBlocks = (t: WsTask) => activitiesInPlace(t, (c) => isInline(t, c) && c.kind !== 'speaking');
// The pieces of the task being printed, by the place of their activity: block() puts each where it stands.
let HERE = new Map<number, string>();
/** Prints a task with each activity's pieces where it stands. draw gets the task, and the activities that end it (last):
 *  they stand under everything, across both columns, and not indented as a part of the task is. */
function withActivities(t: WsTask, pieces: (at: number) => string, draw: (t: WsTask, last: number[]) => string): string {
  const last: number[] = [];
  const ends = (list: Block[]): Block[] => { const b = list.at(-1); if (b?.kind !== 'activity') return list; last.unshift(b.at); return ends(list.slice(0, -1)); };
  let blocks = ends(activitiesInPlace(t));
  const left = (list: Block[]): number => list.reduce((n, b) => { let own = b.kind === 'activity' ? 1 : 0; within(b, (inner) => { own += left(inner); return inner; }); return n + own; }, 0);
  // The only one left ends the last part of the task: it ends the task.
  const part = blocks.at(-1);
  if (part?.kind === 'subtask' && part.blocks.at(-1)?.kind === 'activity' && left(blocks) === 1) blocks = [...blocks.slice(0, -1), { ...part, blocks: ends(part.blocks) }];
  const outer = HERE;
  HERE = new Map((t.activities ?? []).map((_, at) => [at, last.includes(at) ? '' : pieces(at)]));
  try { return draw({ ...t, blocks }, last); } finally { HERE = outer; }
}
// Learner A's half is in the task; the others' are on the last page of the lesson, and the task says which page.
const halves = (t: WsTask) => (t.activities ?? []).filter((c) => isInline(t, c) && isPairSheet(c.kind)).flatMap((c) => activityPieces(t, c).filter((p) => p.letter && p.letter !== 'A').map((p) => ({ ...p, key: `${t.id ?? ''}:${c.id}:${p.letter}` })));
const whoIsWhere = (t: WsTask) => { const others = halves(t); return others.length ? `<p class="ws-ref ab-ref"><span><b>${learnerHtml('A')}</b> This is yours.</span>${others.map((h) => `<span><b>${learnerHtml(h.letter ?? '')}</b> Go to page <b class="ab-page" data-half="${esc(h.key)}">…</b>.</span>`).join('')}</p>` : ''; };
function halvesSource(tasks: WsTask[], numbers: Map<WsTask, number>, band: string): string {
  const bits = tasks.flatMap((t) => halves(t).map((h) => `<div class="ws-bit" data-half="${esc(h.key)}" data-task="${esc(t.id ?? '')}">${taskUnit({ ...t, blocks: [], activities: [] }, numbers.get(t)!, false, `<p class="ws-ref"><span><b>${learnerHtml(h.letter ?? '')}</b> This is yours. Don’t show it to learner A.</span></p>`, `<div class="pa-piece">${h.html}</div>`)}</div>`));
  return bits.length ? `<section class="ws-src" data-form="end">${band}${bits.join('')}</section>` : '';
}
/** A task that is only cards to cut out: no instruction and nothing else in it. */
const onlyCards = (t: WsTask) => {
  const said = t.instructions?.trim() || (t.instrRuns ?? []).some((r) => r.t?.trim());
  const own = (t.activities ?? []).filter((c) => c.kind !== 'speaking'), sets = (t.cutouts ?? []).filter((c) => c.cards.length);
  return !said && !t.blocks.some((b) => b.kind !== 'activity') && own.length + sets.length > 0 && (t.activities ?? []).every((c) => !isInline(t, c) && kindOf(t, c).form === 'cards');
};
function wholeTask(t: WsTask, num: number, marks: boolean, sheets: Worksheet[]): string {
  const attrs = ((t.activities ?? []).some((_, at) => isWide(t, at)) ? ' data-wide="1"' : '') + (inLesson(t).length > 1 ? ' data-flow="1"' : '');
  const pieces = (at: number) => inPieces(inLesson(t, at));
  return withActivities(t, pieces, (own, last) => taskUnit(own, num, marks, worksheetLines(t, sheets, num) + whoIsWhere(t), last.map(pieces).join(''), attrs));
}
// A task in versions: its instruction once, and who takes which worksheet.
const familyTask = (t: WsTask, num: number, sheets: Worksheet[]) => taskUnit({ ...t, variant: undefined, blocks: [] }, num, false, worksheetLines(t, sheets, num));
// A worksheet's sheets, for layoutWorksheets. The first page of each starts with the lesson's own header band: the
// activity's title, a chip with the worksheet's number, and its task and how many to print.
type BandHead = { chip: string; line: string; name: boolean; letter?: string };
function worksheetSource(w: Worksheet, band: (title: string, qr: string, head: BandHead) => string, o: { alone: boolean; only?: boolean; name: boolean; tile: string }): string {
  const sheets = w.sheets(), qr = sheets.some((b) => b.html.includes('qr-plain')) ? o.tile : '';
  const bare = o.alone || o.only;
  const head = (letter = '', name = false) => band(w.title, qr, { letter, chip: `Worksheet${bare ? '' : ` ${w.no}`}`, line: [bare ? '' : `Task ${w.taskNo}`, w.each].filter(Boolean).join(' · '), name: name && o.name });
  // On half a page: whose half it is, and a line for the name.
  const who = (letter: string) => `<div class="ws-who"><b>${learnerHtml(letter)}</b>${o.name ? '<span>Name</span><i></i>' : ''}</div>`;
  return `<section class="ws-src" data-form="${w.form}"${w.repeat ? ' data-repeat="1"' : ''} data-key="${esc(w.key)}" data-task="${esc(w.taskId)}">${w.letters.length ? head() : ''}${sheets.map((b) => `<div class="ws-bit" data-form="${b.form}"${b.letter ? ` data-letter="${esc(b.letter)}"` : ''}${b.own ? ' data-own="1"' : ''}>${head(b.letter, b.form === 'portrait')}${b.letter ? who(b.letter) : ''}${b.html}</div>`).join('')}</section>`;
}
// What only the teacher sees: how a game works, the words to explain or to call. They print with the teacher's notes.
const teacherPieces = (t: WsTask) => (t.activities ?? []).flatMap((c) => activityPieces(t, c)).filter((p) => p.teacher)
  // On the teacher's pages it stands under its task like any note: it never fills a page as its worksheet does.
  .map((p) => ({ ...p, html: p.html.replace('pa-sheet', 'pa-in') }));

// Exam Prep: the questions an exercise covers, as on an exam paper (“Questions 1–6”).
function examRange(t: WsTask): string {
  const ns = [...new Set(t.answers.flatMap((a) => [a.n, Number(/–(\d+)$/.exec(a.label ?? '')?.[1] ?? 0)]).filter((n) => n > 0))].sort((a, b) => a - b);
  if (!ns.length) return '';
  return `<span class="ex-qs">${ns.length === 1 ? `Question ${ns[0]}` : `Questions ${ns[0]}–${ns[ns.length - 1]}`}</span>`;
}

// Pictures for this print, set at the start of worksheetHtml.
let MEDIA: NonNullable<Options['media']> = {};
let SOUNDS: NonNullable<Options['sounds']> = {};
let QR_ON = true;
// The lesson style of this print (Exam Prep adds “Questions 1–6” to each exercise).
let STYLE: Options['lessonStyle'] = 'adult';
// Exam Prep: two or three options stand in one row when they fit on one line (examWorksheet.ts); longer ones are a list.
let ROW_LETTERS = 60;
// Exam Prep’s option letters are capitals on the page, so they are in the answer key too.
const keyText = (a: WsTask['answers'][number]) => (a.letters && STYLE === 'exam' ? a.text.toUpperCase() : a.text);
let SHEET_COLS = 1;
/** How wide a column's text is, in mm. */
let SHEET_WIDE = 168;
// Printing in black and white: pictures with a black-and-white version use it.
let MONO = false;
let SMALL = false; // A5
// Printing one activity on its own, from its own menu.
let ALONE = false;
// The number of each recording and video (mediaNumbers in worksheet.ts).
let MEDIA_NO: Record<string, MediaNumber> = {};
// A sound is a loudspeaker in a disc, a video a play sign on a screen: told apart by shape, so also in black and white.
const SOUND = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor"/><path d="M3.6 6.4v3.2h1.9l2.7 2.2V4.2L5.5 6.4z" fill="#fff"/><path d="M9.9 6.1a2.7 2.7 0 0 1 0 3.8M11.5 4.6a4.8 4.8 0 0 1 0 6.8" fill="none" stroke="#fff" stroke-width="1.15" stroke-linecap="round"/></svg>';
const FILM = '<svg viewBox="0 0 20 16" class="film" aria-hidden="true"><rect y="1" width="20" height="14" rx="3.4" fill="currentColor"/><path d="M7.8 4.8v6.4L13.2 8z" fill="#fff"/></svg>';
const GAME = '<svg viewBox="0 0 20 16" class="film" aria-hidden="true"><rect y="1.5" width="20" height="13" rx="6.5" fill="currentColor"/><path d="M6 5.4v5.2M3.4 8h5.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><circle cx="13" cy="9.6" r="1.25" fill="#fff"/><circle cx="15.8" cy="6.4" r="1.25" fill="#fff"/></svg>';
const CARDS = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2.2" y="3.4" width="5.4" height="7" rx=".8" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M4.6 3.2V2.4a.8.8 0 0 1 .8-.8h3.8a.8.8 0 0 1 .8.8v5.4a.8.8 0 0 1-.8.8h-1.4" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
// The recordings and videos of a task are named on the line of its instruction: “1 Listening 1 Listen to two
// friends.” A sub-task names its own. With more than three, the line says from which to which, and each keeps its
// name where it stands. Inside a panel or a box they stay where they are.
let LIFTED = new Set<Block>();
function mediaChips(blocks: Block[]) {
  type M = Extract<Block, { kind: 'media' }>;
  const all = blocks.filter((b): b is M => b.kind === 'media' && !b.game && !((QR_ON || b.mini) && !!SOUNDS[b.id]?.svg));
  const ids = [...new Set(all.map((b) => b.id))], named = ids.map((id) => MEDIA_NO[id]?.label ?? (all.find((b) => b.id === id)!.mini ? 'Game' : all.find((b) => b.id === id)!.video ? 'Video' : 'Listening'));
  if (!ids.length) return '';
  const chip = (label: string) => `<span class="qr-plain qr-chip"><span class="qr-kind">${label.startsWith('Game') ? GAME : label.startsWith('Video') ? FILM : SOUND}${esc(label)}</span></span>`;
  if (ids.length <= 3) {
    all.forEach((b) => LIFTED.add(b));
    return named.map(chip).join('');
  }
  return ['Listening', 'Video', 'Game'].map((kind) => {
    const nos = named.filter((l) => l.startsWith(kind)).map((l) => Number(l.replace(/\D/g, ''))).filter(Boolean);
    return !nos.length ? '' : chip(nos.length === 1 ? `${kind} ${nos[0]}` : nos.at(-1)! - nos[0] === nos.length - 1 ? `${kind} ${nos[0]}–${nos.at(-1)}` : `${kind} ${nos.join(', ')}`);
  }).join('');
}

// Small square icons at the start of an exercise: its Young learner icon, or cards for an exercise with cards
// to cut out.
function exIcons(t: WsTask) {
  const taskIcon = (t.icons ?? (t.icon ? [t.icon] : [])).map((a) => `<span class="ex-task-icon" title="${esc(youngIconLabel(a))}">${renderToStaticMarkup(createElement(YoungArt, { action: a, size: 28 }))}</span>`).join('');
  const cards = t.cutouts?.some((c) => c.cards.length) ? `<span class="ex-ic" title="Cards to cut out"><i>${CARDS}</i></span>` : '';
  return taskIcon + cards;
}

// The worksheet's styles: the house style (see "How printed worksheets look" in CLAUDE.md).
export function sheetCss(opts: Options) {
  const accent = opts.accent || '#d98f63';
  const [pw, ph] = SIZES[opts.paper ?? 'A4'] ?? SIZES.A4;
  const small = opts.paper === 'A5';
  const L = sheetLayout(opts);
  const cols = L.cols;
  // The room for an activity on a page, in mm (larger print is a zoom, so it leaves less).
  const room = (mm: number) => (mm / (opts.size === 'xl' ? 1.4 : opts.size === 'large' ? 1.2 : 1)).toFixed(1);
  return `${BOX_CSS}
${readingCss.replaceAll("url('/fonts/", `url('${opts.origin ?? ''}/fonts/`)}
${extrasCss}
${identityCss}
.dcut { break-inside: avoid; } .dcut-wrap { break-inside: avoid; }
${small ? `/* A5: the phonemic chart keeps its rows as they are across the page, a little smaller, so it stays whole and every word fits its tile. */
.ph-chart.ph-chart { padding-inline: 10px; } .ph-chart.part-all .ph-top > .ph-sec { flex-basis: 150px; }
.ph-chart.ph-chart .ph-tile .ph-ex { font-size: 9.5px; letter-spacing: 0; } .ph-chart .g-cons .ph-tile { min-height: 56px !important; }
@container (min-width: 370px) { .ph-chart.ph-chart .g-cons { --ph-cols: 8; } .ph-chart.ph-chart .g-mono .ph-ex, .ph-chart.ph-chart .g-diph .ph-ex { font-size: 11px; } }
` : ''}${opts.size && opts.size !== 'standard' ? `.cols .unit { zoom: ${opts.size === 'xl' ? 1.4 : 1.2}; } .cols .unit .unit { zoom: 1; } .cols { --cut-z: ${opts.size === 'xl' ? 1.4 : 1.2}; } .cut-grid > .cut-card > * { zoom: var(--cut-z); } .tcalls { zoom: ${(1 / (opts.size === 'xl' ? 1.4 : 1.2)).toFixed(3)}; }` : ''}
${opts.clear ? `.cols, .cols :not(svg, svg *) { font-family: 'Atkinson Hyperlegible', Verdana, sans-serif !important; } .cols { --serif: 'Atkinson Hyperlegible', Verdana, sans-serif; --sans: 'Atkinson Hyperlegible', Verdana, sans-serif; letter-spacing: .02em; } .cols p { line-height: 1.65; }` : ''}
.sbw-p { margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); } .sbw-s { position: relative; } .sbw-n { position: absolute; left: 1.6mm; top: 1.6mm; min-width: 4.6mm; height: 4.6mm; padding: 0 1.2mm; border-radius: 2.3mm; background: var(--accent); color: #fff; font: 800 6.8pt/4.6mm Karla, sans-serif; text-align: center; box-sizing: border-box; } .sbw-c { margin: 1.4mm 0 0; font-size: 9pt; line-height: 1.35; } .sbw-t { font: 800 7.5pt Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); margin-bottom: 2mm; } .dgw { margin: calc(3mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); break-inside: avoid; color: #2b2a28; } .dgw-t { font-weight: 600; font-size: 10pt; margin-bottom: calc(2mm * var(--dn-space, 1)); text-align: center; } .dgw-s { position: relative; } .dgw-l { display: block; font: 700 7.5pt/1.2 Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); margin-bottom: 1mm; } .dgw-c p { margin: 0; } .dgw-svg { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--accent); stroke: var(--accent); stroke-width: 1.4; fill: none; z-index: 0; } .dgw-grid { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, minmax(16mm, auto)); align-items: center; justify-items: center; } .k-mind .dgw-c, .k-cycle .dgw-c, .k-flow .dgw-c, .k-tree .dgw-c { background: #fff; border: 1.2pt solid var(--accent); border-radius: 3mm; padding: calc(2mm * var(--dn-space, 1)) 3.5mm; text-align: center; max-width: 48mm; } .dgw-c.main { background: color-mix(in srgb, var(--accent) 14%, #fff); font-weight: 600; } .dgw-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: calc(2mm * var(--dn-space, 1)) 3mm; } .dgw-ar { color: var(--accent); font-size: 14pt; } .dgw-root { display: flex; justify-content: center; padding-bottom: calc(4mm * var(--dn-space, 1)); } .dgw-tree, .dgw-tree ul { display: flex; justify-content: center; margin: 0; padding: calc(4mm * var(--dn-space, 1)) 0 0; list-style: none; position: relative; } .dgw-tree { padding-top: 0; } .dgw-tree li { position: relative; padding: calc(4mm * var(--dn-space, 1)) 1mm 0; display: flex; flex-direction: column; align-items: center; } .dgw-tree > li { padding-top: 0; } .dgw-tree li::before, .dgw-tree li::after { content: ''; position: absolute; top: 0; right: 50%; width: 50%; height: 4mm; border-top: 1.2pt solid var(--accent); } .dgw-tree li::after { right: auto; left: 50%; border-left: 1.2pt solid var(--accent); } .dgw-tree > li::before, .dgw-tree > li::after, .dgw-tree li:only-child::before { display: none; } .dgw-tree li:only-child::after { border-top: 0; } .dgw-tree li:first-child::before, .dgw-tree li:last-child::after { border-top: 0; } .dgw-tree li:last-child::before { border-right: 1.2pt solid var(--accent); } .dgw-tree li:last-child:not(:only-child)::after { border: 0; } .dgw-tree ul::before { content: ''; position: absolute; top: 0; left: 50%; height: 4mm; border-left: 1.2pt solid var(--accent); } .dgw-tree .dgw-c { max-width: 40mm; } .dgw-kids { display: grid; gap: calc(3mm * var(--dn-space, 1)) 3mm; justify-items: center; border-top: 1.2pt solid var(--accent); padding-top: calc(4mm * var(--dn-space, 1)); } .dgw-cols { display: grid; gap: calc(3mm * var(--dn-space, 1)) 3mm; } .k-venn .dgw-s { padding: calc(6mm * var(--dn-space, 1)) 7%; } .k-venn .dgw-s::before, .k-venn .dgw-s::after { content: ''; position: absolute; top: 0; bottom: 0; width: 64%; border: 1.2pt solid var(--accent); border-radius: 50%; background: color-mix(in srgb, var(--accent) 7%, transparent); } .k-venn .dgw-s::before { left: 2%; } .k-venn .dgw-s::after { right: 2%; } .k-venn .dgw-cols { position: relative; z-index: 1; align-items: center; min-height: 34mm; text-align: center; } .k-compare .dgw-c { border-left: 1.2pt solid var(--accent); padding: 0 3mm; } .k-compare .dgw-c.c0 { border-left: 0; } .k-compare .dgw-l { font: 600 10pt Fraunces, serif; letter-spacing: 0; text-transform: none; color: #2b2a28; border-bottom: 1.2pt solid var(--accent); padding-bottom: 1mm; margin-bottom: calc(2mm * var(--dn-space, 1)); } .dgw-scale { display: flex; align-items: center; gap: calc(2mm * var(--dn-space, 1)) 2mm; font: 600 8pt Karla, sans-serif; color: #6f6a64; margin-bottom: calc(2mm * var(--dn-space, 1)); } .dgw-scale i { flex: 1; height: 0; border-top: 1.2pt solid var(--accent); position: relative; } .dgw-scale i::before, .dgw-scale i::after { position: absolute; top: -6pt; color: var(--accent); font-style: normal; font-size: 9pt; } .dgw-scale i::before { content: '◀'; left: -3pt; } .dgw-scale i::after { content: '▶'; right: -3pt; } .k-cline .dgw-c { text-align: center; background: color-mix(in srgb, var(--accent) 8%, #fff); border-radius: 2mm; padding: calc(1.5mm * var(--dn-space, 1)) 1.5mm; } .k-quad .dgw-s { display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: '. t .' 'l q r' '. b .'; gap: calc(1.5mm * var(--dn-space, 1)) 2mm; align-items: center; } .dgw-ax { font: 600 8pt Karla, sans-serif; color: #6f6a64; text-align: center; } .dgw-ax.x0 { grid-area: t; } .dgw-ax.x1 { grid-area: b; } .dgw-ax.x2 { grid-area: l; } .dgw-ax.x3 { grid-area: r; } .dgw-q { grid-area: q; display: grid; grid-template-columns: 1fr 1fr; } .dgw-q .dgw-c { padding: calc(3mm * var(--dn-space, 1)) 3mm; min-height: 14mm; text-align: center; } .dgw-q .c0, .dgw-q .c1 { border-bottom: 1.2pt solid var(--accent); } .dgw-q .c0, .dgw-q .c2 { border-right: 1.2pt solid var(--accent); } ${CUE_PAPER_CSS}
${PANELS_PAPER_CSS}
${CLOCK_PAPER_CSS}
${SCORE_PAPER_CSS}
.ws-snk { margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); break-inside: avoid; } .ws-snk svg { display: block; width: 100%; height: auto; overflow: visible; } .ws-snk text { font-family: var(--serif, Fraunces), serif; font-weight: 600; fill: #262420; } .ws-snk .snk-ring { fill: none; stroke: var(--accent); stroke-opacity: .25; stroke-linecap: round; stroke-linejoin: round; } .dgw-steps { display: flex; flex-direction: column; align-items: center; } .k-steps .dgw-c { max-width: 100%; box-sizing: border-box; padding: calc(2mm * var(--dn-space, 1)) 4mm; border: .9pt solid #a9a49d; text-align: center; background: #fff; } .dgw-down { display: block; width: 4.4mm; height: 3.2mm; margin: calc(1.2mm * var(--dn-space, 1)) 0; fill: var(--accent); } .dgw-fall { font: 600 8pt Karla, sans-serif; color: #6f6a64; } .dgw-fall > div { position: relative; margin: 1.4mm 0; padding: 2.4mm 0 2.4mm 9mm; font: 10pt/1.4 var(--serif, Fraunces), serif; color: #2b2a28; } .dgw-fall > div::before { content: ''; position: absolute; left: 3mm; top: 1.6mm; bottom: 1.6mm; border-left: 1.2pt solid var(--accent); } .dgw-fall .dgw-c { position: relative; text-align: left; padding-inline: 2.5mm; } .dgw-fall .dgw-c + .dgw-c { margin-top: calc(1.2mm * var(--dn-space, 1)); } .dgw-fall .dgw-c::before { content: ''; position: absolute; left: -7.5mm; top: 50%; width: 5mm; border-top: 1.2pt solid var(--accent); }
.dgw-fall i { position: absolute; left: calc(3mm + .6pt - 1.2mm); border: 1.2mm solid transparent; } .dgw-fall i.up { top: 0; border-top-width: 0; border-bottom: 2mm solid var(--accent); } .dgw-fall i.dn { bottom: 0; border-bottom-width: 0; border-top: 2mm solid var(--accent); }
.k-cline .dgw-cols { gap: 1.4mm; } .k-cline .dgw-c { padding-inline: .6mm; overflow-wrap: anywhere; } .k-cline .dgw-c .blank { max-width: 100%; box-sizing: border-box; }
.dgw-mid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr); align-items: center; } .dgw-mid .dgw-c { padding-inline: 2mm; overflow-wrap: anywhere; } .dgw-side.l { grid-area: 1 / 1; } .dgw-side.r { grid-area: 1 / 3; } .dgw-mid > .dgw-c.main { grid-area: 1 / 2 !important; position: relative; margin: 0 4mm; max-width: 34mm; overflow-wrap: normal; } .dgw-mid > .main::before, .dgw-mid > .main::after { content: ''; position: absolute; top: 50%; width: 4mm; border-top: 1.2pt solid var(--accent); } .dgw-mid > .main::before { right: 100%; } .dgw-mid > .main::after { left: 100%; }
.dgw-side { list-style: none; margin: 0; padding: 0; } .dgw-side li { position: relative; display: flex; padding: calc(.9mm * var(--dn-space, 1)) 0 calc(.9mm * var(--dn-space, 1)) 4mm; } .dgw-side.l li { justify-content: flex-end; padding: calc(.9mm * var(--dn-space, 1)) 4mm calc(.9mm * var(--dn-space, 1)) 0; } .dgw-side li::before, .dgw-side li::after { content: ''; position: absolute; left: 0; } .dgw-side li::before { top: 50%; width: 4mm; border-top: 1.2pt solid var(--accent); } .dgw-side li::after { top: 0; bottom: 0; border-left: 1.2pt solid var(--accent); } .dgw-side.l li::before, .dgw-side.l li::after { left: auto; right: 0; } .dgw-side li:first-child::after { top: 50%; } .dgw-side li:last-child::after { bottom: 50%; }
.dgw-out, .dgw-out ul { list-style: none; margin: 0; padding: 0; } .dgw-out ul { padding-left: 8mm; } .dgw-out ul li { position: relative; padding-top: calc(1.6mm * var(--dn-space, 1)); } .dgw-out .dgw-c { width: fit-content; max-width: 100%; box-sizing: border-box; } .dgw-out ul li::before { content: ''; position: absolute; left: -4mm; top: 0; width: 4mm; height: calc(1.6mm * var(--dn-space, 1) + 3.4mm); box-sizing: border-box; border: solid var(--accent); border-width: 0 0 1.2pt 1.2pt; } .dgw-out ul li:not(:last-child)::after { content: ''; position: absolute; left: -4mm; top: 0; bottom: 0; border-left: 1.2pt solid var(--accent); } .dgw-pyr { display: flex; flex-direction: column; align-items: center; gap: 1mm; } .dgw-pyr .dgw-c { background: color-mix(in srgb, var(--accent) 16%, #fff); padding: calc(2.5mm * var(--dn-space, 1)) 6mm; text-align: center; box-sizing: border-box; }
.cal-p { margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); break-inside: avoid; } .cal-p-title { margin: 0 0 calc(1.5mm * var(--dn-space, 1)); font: 800 8pt/1.2 Karla, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: var(--accent, #a6463a); } .cal-p table { width: 100%; border-collapse: collapse; table-layout: fixed; } .cal-p th { padding: calc(1.2mm * var(--dn-space, 1)) 1.5mm; font: 700 7.6pt/1.2 Karla, sans-serif; color: #66615b; text-align: left; border-bottom: .3mm solid #a9a49d; } .cal-p-week tbody th { width: 15mm; font-weight: 600; border-bottom: .2mm solid #d6d3cd; vertical-align: top; } .cal-p td { overflow-wrap: anywhere; padding: calc(1.2mm * var(--dn-space, 1)) 1.5mm; height: 9mm; border-bottom: .2mm solid #d6d3cd; border-left: .2mm solid #ecebe7; vertical-align: top; font: 400 9pt/1.3 Fraunces, serif; } .cal-p-month td { height: 15mm; } .cal-p-month td b { display: block; font: 700 7pt Karla, sans-serif; color: #66615b; } .cal-p-month td.out { color: #a9a49d; background: #f6f5f2; } .cal-p-ev { display: block; } .cal-p-ev.ex { font-style: italic; } .cal-p-blank { display: block; height: 5mm; border-bottom: .3mm solid #262420; } .cal-p-blank small { display: block; font: 400 6.8pt Karla, sans-serif; color: #66615b; } .cal-p-how { margin: calc(1.5mm * var(--dn-space, 1)) 0 0; font: 400 8pt Karla, sans-serif; color: #66615b; } .cal-pp-card { padding: calc(4mm * var(--dn-space, 1)) 5mm; border: .9pt dashed #6f6a64; break-inside: avoid; } .cal-pp-head { margin: 0 0 calc(2mm * var(--dn-space, 1)); font: 400 9.6pt/1.45 Fraunces, serif; color: #262420; } .cal-pp-role { display: inline-block; margin-right: 2mm; padding: .6mm 2.2mm; border-radius: 1.6mm; background: var(--accent, #a6463a); color: #fff; font: 800 7.6pt/1.3 Karla, sans-serif; letter-spacing: .04em; text-transform: uppercase; vertical-align: .3mm; } .cal-p td.cal-pp-free { font: 600 8pt Karla, sans-serif; color: #262420; } .cal-p td.cal-pp-busy { background: #ecebe7; font: 400 8pt Karla, sans-serif; color: #66615b; } .cal-pp-write { display: flex; align-items: flex-end; gap: calc(2mm * var(--dn-space, 1)) 2mm; margin: calc(3mm * var(--dn-space, 1)) 0 0; font: 700 8pt Karla, sans-serif; color: #66615b; } .cal-pp-write span { flex: 1; height: 5mm; border-bottom: .3mm solid #262420; } .cal-pp-cut { display: flex; align-items: center; height: 8mm; } .cal-pp-cut .scissors { display: block; line-height: 0; font-size: 12pt; color: var(--accent-ink, var(--accent, #a6463a)); } .ws-fig { margin: calc(3mm * var(--dn-space, 1)) auto calc(4mm * var(--dn-space, 1)); max-width: 150mm; break-inside: avoid; } .ws-fig img { display: block; width: 100%; height: auto; border: .25mm solid #d6d3cd; border-radius: 2mm; } .ws-fig-map img { max-height: 115mm; object-fit: contain; } .ws-fig figcaption { margin-top: calc(1.5mm * var(--dn-space, 1)); color: #66615b; font: italic 400 9pt/1.4 Fraunces, serif; text-align: center; } .tl { margin: calc(3mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); break-inside: avoid; } .tl-svg { width: 100%; height: auto; display: block; color: #2b2a28; } .tl-title { font-weight: 600; font-size: 10pt; margin-bottom: 1mm; } .tl-sentence { font-style: italic; margin: 1mm 0 0; text-align: center; }
${TIMELINE_CSS}
@font-face { font-family: Fraunces; src: url('${opts.origin ?? ''}/fonts/Fraunces.ttf') format('truetype'); font-weight: 100 900; font-display: block; }
@font-face { font-family: Karla; src: url('${opts.origin ?? ''}/fonts/Karla.ttf') format('truetype'); font-weight: 200 800; font-display: block; }
:root { --pa-w: ${room(pw - 2 * L.side)}mm; --pa-h: ${room(ph - L.band - L.foot - L.pad)}mm; --pa-bh: ${room(pw - L.band - L.foot - L.pad - 1)}mm; --accent: ${accent}; --accent-strong: ${strongAccent(accent)}; --tbl-strong: ${strongAccent(accent)}; --accent-ink: color-mix(in srgb, var(--accent) 72%, black); --accent-text: var(--accent-ink); --tint: color-mix(in srgb, var(--accent) 10%, white); --ink: #262420; --muted: #66615b; --band: #ecebe7; --tint-line: color-mix(in srgb, var(--accent) 35%, white); --pw: ${pw}mm; --ph: ${ph}mm; --side: ${L.side}mm; }
@page { size: ${opts.paper === 'Letter' ? 'letter' : opts.paper ?? 'A4'}; margin: 0; }
@page land { size: ${opts.paper === 'Letter' ? 'letter' : opts.paper ?? 'A4'} landscape; margin: 0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: var(--ink); font: ${small ? '9pt' : '10.2pt'}/1.5 Fraunces, Georgia, serif; }
.page { width: var(--pw); height: var(--ph); overflow: hidden; display: flex; flex-direction: column; background: #fff; position: relative; break-after: page; }
.page.land { width: var(--ph); height: var(--pw); page: land; --pa-w: ${room(ph - 2 * L.side)}mm; }
.page:last-child { break-after: auto; }
/* All versions in one file: each version is a group of pages; every page but the very last breaks. */
.ws-part { display: contents; } .ws-part:not(:last-child) > .page:last-child { break-after: page; }
@media screen { body { background: #e6e4e0; padding: 20px 0 40px; } .page { margin: 0 auto 18px; box-shadow: 0 8px 26px rgba(0,0,0,.14); } .toolbar { width: var(--pw); margin: 0 auto 14px; display: flex; justify-content: flex-end; align-items: center; gap: 10px; font: 13px Karla, sans-serif; color: #66615b; } .toolbar button { font: 700 13px Karla, sans-serif; padding: 9px 16px; border-radius: 10px; border: 0; background: var(--accent); color: #fff; cursor: pointer; } }
@media print { .toolbar { display: none; } body { background: #fff; } }
/* Safari and every iPhone or iPad browser keep their own page margins and print the address and date in
   them, so a full-size page spills onto a second sheet. There the pages print a little smaller. */
@media print { html.wk body { zoom: .85; } .page { break-inside: avoid; } }
/* A browser that can't mix page directions in one print gets its landscape pages turned on portrait paper. */
@media print { html.noland .page.land { width: var(--ph); height: var(--pw); margin: 0 calc(var(--pw) - var(--ph)) calc(var(--ph) - var(--pw)) 0; transform-origin: 0 0; transform: translateX(var(--pw)) rotate(90deg); } }

/* Header band */
.band { flex: none; display: grid; grid-template-columns: 1fr 34%; height: 30mm; margin-top: 0; background: var(--band); }
.band-left { padding: 0 0 0 var(--side); display: flex; flex-direction: column; justify-content: space-between; }
.namebox { display: block; width: 78%; height: ${small ? 8 : 10}mm; background: #fff; padding: 1.2mm 3mm 0; font: 600 7pt Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #3d3a36; }
.namebox.empty { background: transparent; }
h1 { margin: 0 0 ${small ? 2.5 : 3.2}mm; font: 800 ${small ? 12.5 : 15.5}pt/1.12 Karla, sans-serif; color: #4b4843; letter-spacing: -.005em; }
.band-title { margin-bottom: 3.2mm; } .band-title h1 { margin-bottom: 0; }
.collection-name { display: flex; align-items: center; gap: 2mm; margin-bottom: 1.2mm; font: 800 6.5pt Karla, sans-serif; letter-spacing: .2em; text-transform: uppercase; color: color-mix(in srgb, var(--level) 78%, #262420); }
.collection-name::before { content: ""; width: 5mm; height: .7mm; background: var(--level); flex: none; }
.collection-level { position: absolute; right: 100%; top: 0; bottom: 0; min-width: 8.6mm; padding: 0 1.2mm; display: grid; place-items: center; border-radius: 1.6mm 0 0 1.6mm; background: var(--level); color: #262420; font: 800 11pt Karla, sans-serif; }
.band-right { position: relative; overflow: hidden; }
.band-cover { position: absolute; inset: 0; } .band-cover svg, .band-cover img { width: 100%; height: 100%; display: block; }
.band-cover::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, var(--band) 0%, rgba(236,235,231,0) 28%); }
.brand { background: rgba(255,255,255,.88); padding: 1.6mm 2.6mm 1.4mm; border-radius: 1.6mm; }
.pchip { position: absolute; right: var(--side); bottom: ${small ? 2.5 : 3.2}mm; display: flex; align-items: stretch; background: rgba(255,255,255,.94); border-radius: 1.6mm; overflow: hidden; }
.pchip .lvl { display: grid; place-items: center; min-width: 10mm; padding: 0 2mm; background: var(--pc); font: 800 10.5pt Karla, sans-serif; color: #fff; }
.pchip .nm { display: flex; flex-direction: column; justify-content: center; gap: .9mm; padding: 1.6mm 3mm 1.5mm 2.6mm; }
.pchip .pk { font: 800 9.6pt/1 Karla, sans-serif; color: #262420; white-space: nowrap; }
.pchip .by { display: flex; align-items: center; gap: 1.1mm; font: 500 6.8pt/1 Karla, sans-serif; color: #66615b; white-space: nowrap; }
.pchip .by svg { width: 2.9mm; height: 2.9mm; }
.pchip .by b { font: 800 7pt/1 Karla, sans-serif; color: #3d3a36; }
.brand { position: absolute; right: var(--side); bottom: ${small ? 2.5 : 3.2}mm; display: flex; flex-direction: column; align-items: flex-end; gap: .6mm; }
.org-logo { display: block; max-height: ${small ? 26 : 36}pt; max-width: ${small ? 90 : 130}pt; object-fit: contain; margin-left: auto; } .logo-mark svg { width: 1em; height: 1em; vertical-align: -0.12em; margin-right: .3em; } .logo b { font-weight: 800; } .logo { font: 800 ${small ? 13 : 16}pt/1 Karla, sans-serif; letter-spacing: .005em; color: var(--ink); white-space: nowrap; }
.li-i { position: relative; display: inline-block; } .li-i svg { position: absolute; left: 50%; top: .08em; transform: translateX(-50%); width: .32em; height: auto; }
.kicker { font: 700 7.5pt Karla, sans-serif; letter-spacing: .04em; color: #3d3a36; }

/* Body: one or two columns of fixed height, filled by the layout script */
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(${cols}, 1fr); column-gap: ${L.gap}mm; padding: ${L.pad}mm var(--side) 0; }
.later > .cols { padding-top: var(--side); }
.col { height: 100%; overflow: hidden; }
.ws-credit.ws-credit { padding: 2.5mm 0 .6mm; border-top: .5pt solid #d6d3cd; display: flex; flex-direction: column; gap: .6mm; font: 7.5pt/1.4 Karla, sans-serif; color: #6f6a64; break-inside: avoid; } .ws-credit b { font-weight: 700; color: #4b4843; } .ws-credit.ws-credit.more { padding-top: 0; border-top: 0; } .ws-credit span { overflow-wrap: anywhere; } .ws-credit a { color: inherit; text-decoration: none; }
.foot { flex: none; display: flex; justify-content: space-between; align-items: center; height: ${small ? 11 : 14}mm; padding-left: var(--side); font: 500 6.8pt Karla, sans-serif; color: #4b4843; }
.foot-l { display: flex; flex-direction: column; gap: .5mm; min-width: 0; padding-right: 4mm; }
.foot-note { font: 400 5.6pt/1.3 Karla, sans-serif; color: #8a847d; }
.pn { align-self: center; min-width: 17mm; height: 5mm; padding: 0 2.6mm; white-space: nowrap; display: grid; place-items: center; background: #8d8983; color: #fff; font: 700 8pt Karla, sans-serif; }

/* Sections and exercises */
.unit { padding-bottom: ${small ? 3.5 : 5}mm; }
.section h2 { margin: 0; padding-top: 1mm; font: 800 ${small ? 9.5 : 10.5}pt Karla, sans-serif; letter-spacing: .04em; text-transform: uppercase; color: var(--ink); display: flex; align-items: center; gap: 2.5mm; }
.section h2::after { content: ''; flex: 1; height: .9pt; background: linear-gradient(90deg, var(--accent), rgba(0,0,0,0)); opacity: .55; }
.section { padding-bottom: ${small ? 2 : 3}mm; }
.ex-head { display: flex; gap: 2.4mm; margin-bottom: 1.6mm; font-size: 1.08em; line-height: 1.35; }
.ex-n { flex: none; min-width: 3.4mm; font: 700 1em Fraunces, serif; color: var(--ink); }
.ex-body { padding-left: 5.8mm; }
table.grid .li .mk, table.grid .li.li .mk::before { color: inherit; }
.ws-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4mm; } .ws-two.wide { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); } .ws-two > div { min-width: 0; } .ws-two > div + div { padding-left: 4mm; border-left: .5pt solid #d6d3cd; }
p { margin: 0 0 1.4mm; }
.sub { font-weight: 600; margin-top: calc(2mm * var(--dn-space, 1)); }
.qn { display: inline-block; min-width: 3.2mm; margin-right: 1.2mm; font: 600 .96em Fraunces, serif; }
.blank { display: inline-block; height: 1em; border-bottom: .7pt solid var(--ink); margin: 0 .8mm; vertical-align: -.18em; }
.opts { font-style: italic; }
.stack { display: block; margin: .6mm 0 0 4.4mm; } .stack span { display: block; }
.li { display: flex; gap: 2mm; } .li .mk { flex: none; width: 3mm; } .li.bullet .mk::before { content: '•'; color: var(--accent); }
.ex-body { counter-reset: li; } .li.number { counter-increment: li; } .li.number .mk::before { content: counter(li); font-weight: 600; }
.note { font: italic .88em Karla, sans-serif; color: var(--muted); }
.wordbox { display: flex; flex-wrap: wrap; gap: calc(.5mm * var(--dn-space, 1)) 5mm; margin: calc(1mm * var(--dn-space, 1)) 0 calc(3mm * var(--dn-space, 1)); padding: calc(1.4mm * var(--dn-space, 1)) 2.6mm; border-radius: 1mm; background: color-mix(in srgb, var(--accent) 14%, white); font-family: Karla, sans-serif; font-size: .96em; }
.wordbox .w-used { text-decoration: line-through; color: #66615b; }
.kw { display: inline-block; padding: .5mm 2.6mm; border: .8pt solid var(--ink); border-radius: 1.2mm; font: 700 .82em Karla, sans-serif; letter-spacing: .1em; }
.kw.stem { padding: .2mm 1.6mm; border: 0; background: #eeece8; color: var(--muted); font-size: .66em; vertical-align: .15em; }
.sortcols { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: calc(3mm * var(--dn-space, 1)) 3mm; margin: .5mm 0 calc(2.8mm * var(--dn-space, 1)); }
.sortcol { background: #f6f5f3; border: .6pt solid #e4e1dc; border-radius: 2mm; padding: calc(2mm * var(--dn-space, 1)) 3mm calc(1.5mm * var(--dn-space, 1)); }
.sortcol-h { display: block; font: 700 6.8pt Karla, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.sortcol .line { height: 6.6mm; border-bottom-color: #cfcac3; }
.pic-pt { position: absolute; transform: translate(-50%, -50%); width: 5mm; height: 5mm; display: grid; place-items: center; border-radius: 999px; background: var(--accent); color: #fff; font: 700 7.5pt/1 Karla, sans-serif; box-shadow: 0 0 0 .5mm #fff; }
.lines { margin: .5mm 0 calc(2mm * var(--dn-space, 1)); } .line { display: block; height: 7.4mm; border-bottom: .55pt solid #a9a49d; }
.lines-hint { font: 600 7pt Karla, sans-serif; color: var(--muted); }
.match { display: grid; grid-template-columns: 1fr 1fr; gap: calc(1.2mm * var(--dn-space, 1)) 5mm; margin: .5mm 0 calc(2mm * var(--dn-space, 1)); }
.m-l, .m-r { display: flex; align-items: baseline; gap: 1mm; } .m-ans { flex: 1; max-width: 9mm; margin-left: auto; border-bottom: .7pt solid var(--ink); }
.ml { min-width: 3.2mm; margin-right: 1.2mm; font-weight: 600; }
.callout { margin: 1mm 0 calc(2.6mm * var(--dn-space, 1)); padding: calc(2.4mm * var(--dn-space, 1)) 3.2mm 1mm; background: #efeeeb; border-left: 1.6pt solid var(--accent); }
.callout.realia { background: #fff; border: .7pt solid #3d3a36; font: ${small ? '8.2pt' : '9.2pt'}/1.5 Karla, sans-serif; padding: 2.6mm 3.4mm 1.4mm; }
/* The people or things a question's letters stand for. */
.callout.names { width: fit-content; max-width: 100%; box-sizing: border-box; font: inherit; }
.callout.names p { margin: 0 0 .8mm; }
.c-label { font: 800 7pt Karla, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #4b4843; margin-bottom: 1mm; }
table.grid { border-collapse: collapse; width: auto; max-width: 100%; margin: 1mm 0 calc(2.6mm * var(--dn-space, 1)); font-size: .95em; }
table.grid th { text-align: left; font: 700 7.5pt Karla, sans-serif; letter-spacing: .04em; padding: calc(1.4mm * var(--dn-space, 1)) 2mm; border-bottom: .9pt solid var(--ink); }
table.grid td { padding: calc(1.4mm * var(--dn-space, 1)) 2mm; border-bottom: .5pt solid #bdb8b1; height: 7mm; }
${tableBaseCss('table.grid')}
table.grid.striped tr:nth-child(even) > td { background-color: #f1f1ef; }
table.grid.board { width: 126mm; max-width: 100%; table-layout: fixed; margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); }
table.grid.board td { height: 34mm; padding: calc(2mm * var(--dn-space, 1)) 2mm; border: .9pt solid var(--ink); vertical-align: top; }
table.grid.board-4 td { height: 28mm; font-size: .92em; }
table.grid.lines-none :is(td, th) { border-bottom-color: transparent; }
table.grid :is(td, th) { white-space: pre-line; }
table.grid:is(.tbl-set, .tbl-sized, .tbl-content) :is(td, th) { vertical-align: top; }
table.grid.tbl-set th { font: 700 .95em Karla, sans-serif; letter-spacing: 0; }
table.puzzle { border-collapse: collapse; margin: 1mm 0 calc(2.6mm * var(--dn-space, 1)); }
table.puzzle td { width: 6mm; height: 6mm; border: .7pt solid #57534d; text-align: center; font: 600 8.5pt Karla, sans-serif; position: relative; padding: 0; }
table.puzzle td.blk { background: #dad8d4; border-color: #dad8d4; }
table.puzzle td i { position: absolute; top: .2mm; left: .5mm; font: 700 5pt Karla, sans-serif; font-style: normal; }

/* Marks (exams) */
.markbox { display: inline-flex; border: .7pt solid #57534d; height: 5.2mm; }
.mb-blank { width: 7mm; background: #fff; }
.mb-max { min-width: 6mm; display: grid; place-items: center; background: #8d8983; color: #fff; font: 700 7.5pt Karla, sans-serif; }
.ex-mark { display: flex; justify-content: flex-end; margin-top: 1mm; }
.total { display: flex; justify-content: flex-end; align-items: center; gap: 0; }
.total > span:first-child { height: 5.2mm; display: grid; place-items: center; padding: 0 2.4mm; border: .7pt solid #57534d; border-right: 0; font: 700 7pt Karla, sans-serif; }
.total .mb-max { background: #262420; }
.total.grand > span:first-child { font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; }

/* Which worksheet to take, under a task's instruction. */
.ws-ref { display: flex; flex-wrap: wrap; align-items: baseline; gap: .4mm 3mm; width: fit-content; min-width: min(100%, 78mm); margin: 0 0 ${small ? 2 : 2.6}mm; padding: 1.5mm 3.4mm 1.6mm 3mm; border: .8pt solid var(--accent-ink); border-radius: 2mm; font: 400 1em/1.4 Fraunces, serif; break-inside: avoid; }
.ab-ref { gap: .4mm 8mm; }
.ws-ref + .ws-ref { margin-top: -1mm; }
.ws-ref b { font: 800 .95em/1.4 Karla, sans-serif; color: var(--accent-ink); }
.ws-ref .ws-ref-what { font: 600 .9em/1.4 Karla, sans-serif; }
/* An activity in its task (a survey, a maze, a grid): as wide as the page, not indented under the instruction. */
.ex-body > .pa-piece { margin: 1mm 0 0; --pa-w: ${room(pw - 2 * L.side - 6)}mm;${opts.lessonStyle === 'young' ? ' margin-left: -5mm;' : opts.lessonStyle === 'exam' ? ' margin-left: 5.8mm;' : ''} }
.ex-body > .pa-piece:has(.pa-timer-line) { margin-left: 0; }
.ex-body > .pa-piece:not(:first-child) { margin-top: 3mm; } .ex-body > .pa-piece + .pa-piece { margin-top: 5mm; }
/* What comes after it, and one in a part of the task, a box or a column: as wide as what it is in. */
.ex-body .pa-piece:not(:last-child) { margin-bottom: 3mm; }
.ex-body :is(.subex-b, .callout, .ws-box) .pa-piece { --pa-w: ${room(pw - 2 * L.side - 20)}mm; margin-top: 2mm; } .ex-body .ws-two .pa-piece { --pa-w: ${room((pw - 2 * L.side) / 2 - 8)}mm; }

/* A worksheet of its own: the lesson's header band on its first page, with its number, its task and how many to
   print above the title. */
.ws-sheet .cols { grid-template-columns: 1fr; }
.ws-sheet .unit { padding-bottom: 0; }
.ws-sheet .foot .pn:empty { display: none; }
.wsh { display: flex; align-items: center; gap: 2.4mm; margin: 0 0 ${L.dense ? 0.8 : 1.4}mm; font: 500 ${small || L.dense ? 7 : 7.8}pt/1.2 Karla, sans-serif; color: var(--muted); white-space: nowrap; }
.wsh-no { flex: none; padding: ${L.dense ? '.7mm 2.2mm .8mm' : '1mm 2.6mm 1.1mm'}; border-radius: 1.2mm; background: var(--accent-strong); color: #fff; font: 800 ${small || L.dense ? 7 : 7.8}pt/1.1 Karla, sans-serif; }
.wsh-no i { font-style: normal; font-weight: 600; }
.wsh-time { color: #262420; font-weight: 700; font-size: ${small || L.dense ? 7.6 : 8.6}pt; }
.ws-band .band-left { min-width: 0; }
.ws-band .band-title { min-width: 0; padding-right: 4mm;${L.dense ? ' margin-bottom: 1.5mm;' : ''} }
.ws-band h1 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${L.dense || small ? 1 : 2}; overflow: hidden; }
.ws-band h1.long { font-size: ${L.dense || small ? 9.6 : 11.5}pt; }
/* On half a page: whose half it is, and where to write a name. */
.ws-who { display: flex; align-items: flex-end; gap: 2.4mm; margin: 0 0 3mm; font: 600 7pt/1.2 Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #3d3a36; }
.ws-who b { margin-right: auto; font: 800 11pt/1.1 Karla, sans-serif; letter-spacing: 0; text-transform: none; color: var(--accent-ink); }
.ws-who i { width: 58mm; height: 5mm; border-bottom: .55pt solid #a9a49d; }
/* The same small set of cards again, for another group. */
.ws-set { margin: 0 0 1.6mm; font: 700 7.4pt/1.2 Karla, sans-serif; color: var(--muted); } .ws-set:not(:first-child) { margin-top: 5mm; }
.ws-body { margin: 0; }
/* The band and the half already say whose sheet it is and have the name. */
/* Two halves of one page, cut exactly in the middle. The page's header band is in the top one, the footer in the other. */
.ws-half { position: absolute; left: 0; right: 0; top: 0; height: 50%; display: flex; flex-direction: column; padding-bottom: 3mm; --pa-pic: ${(ph / 2 - L.band - L.pad - 22).toFixed(1)}mm; }
.ws-half + .ws-half { top: 50%; padding-bottom: ${L.foot}mm; }
.ws-half + .ws-half .cols { padding-top: 8mm; }
.ws-sheet.halves > .foot { position: absolute; left: 0; right: 0; bottom: 0; }
.ws-cut { position: absolute; left: 0; right: 0; top: 50%; height: 0; border-top: .9pt dashed #6f6a64; margin-top: -.45pt; }
.ws-cut span { position: absolute; right: var(--side); top: 0; transform: translateY(-50%); display: flex; align-items: center; gap: 1.2mm; padding: 0 2mm; background: #fff; font: 600 7.4pt/1.3 Karla, sans-serif; color: var(--muted); }
.ws-cut svg { font-size: 9.5pt; color: var(--accent-ink); }
/* A paired crossword in half a page: the grid on the left, the clues beside it. */
/* What only the teacher sees: the words to call or explain. */
.tcalls { margin: 1mm 0 3mm; }

/* Cards to cut out: one size on every sheet, dashed lines to cut along, scissors in the class colour. */
.scissors { display: inline-flex; font-size: 12pt; color: var(--accent-ink); line-height: 1; } .scissors svg { display: block; }
/* One line between two cards: each card draws its right and bottom, the sheet its top and left. */
.cut-grid { display: grid; grid-template-columns: 1fr 1fr; align-content: start; border: dashed #6f6a64; border-width: .9pt 0 0 .9pt; }
.cut-card { position: relative; overflow: hidden; margin: 0; border: dashed #6f6a64; border-width: 0 .9pt .9pt 0; padding: 3.6mm 4.4mm 3mm; display: flex; flex-direction: column; gap: 1.4mm; font: ${small ? '8.6pt' : '9.6pt'}/1.4 Karla, sans-serif; }
.cut-title { font: 700 ${small ? '10.5pt' : '12pt'}/1.25 Karla, sans-serif; color: var(--ink); padding-left: 2.4mm; border-left: 1.6pt solid var(--accent); }
.cut-body p { margin: 0 0 .8mm; }
.cut-body .li { gap: 1.4mm; }
.cut-sym { position: absolute; right: 3mm; bottom: 2.2mm; font-size: 10pt; color: var(--tint-line); }

.ex-ic { display: inline-flex; align-items: center; gap: .9mm; margin-right: 1.6mm; vertical-align: -.2em; }
.ex-ic i { display: grid; place-items: center; width: 1.15em; height: 1.15em; border-radius: .2em; background: var(--accent); color: #fff; }
.ex-ic i svg { width: .8em; height: .8em; }
.ex-ic b { font: 700 .86em Karla, sans-serif; color: var(--accent-ink); }
.subex { margin: calc(1.6mm * var(--dn-space, 1)) 0 calc(2.4mm * var(--dn-space, 1)); break-inside: avoid; }
.subex-h { display: flex; align-items: baseline; gap: calc(1.4mm * var(--dn-space, 1)) 1.4mm; margin-bottom: calc(1.2mm * var(--dn-space, 1)); }
.subex-l { flex: none; min-width: 2.4mm; font: 700 .98em Karla, sans-serif; color: var(--accent-ink); }
.ex-head .subex-l { line-height: inherit; align-self: baseline; margin-right: -1mm; }
.subex-b { padding-left: 3.8mm; }
/* Inline language tools on paper */
.ipa { font-family: 'Noto Sans', 'Charis SIL', 'Doulos SIL', 'Gentium Plus', 'Lucida Sans Unicode', 'Segoe UI', 'Arial Unicode MS', sans-serif; color: #6f6a64; font-size: .9em; white-space: nowrap; }
.ipa-acc { font: 700 .62em Karla, sans-serif; letter-spacing: .06em; color: var(--accent-ink); margin-right: .25em; vertical-align: .15em; }
.stw { white-space: nowrap; }
.stw.st-bold .on { font-weight: 700; }
.stw.st-big .on { font-size: 1.18em; font-weight: 600; }
.stw.st-box .on { position: relative; display: inline-block; }
.stw.st-box .on::before { content: ''; position: absolute; left: 50%; top: -.1em; width: .36em; height: .36em; margin-left: -.18em; border: 1pt solid var(--accent-ink); border-radius: .06em; }
${opts.mono ? '.e-pic { filter: grayscale(1); }' : ''}
.sym { display: inline-flex; align-items: center; justify-content: center; vertical-align: .08em; font: 700 .68em/1 Karla, sans-serif; min-width: 1.6em; height: 1.6em; padding: 0 .3em; box-sizing: border-box; margin: 0 .08em; }
.sym-box { border: 1pt solid currentColor; border-radius: .22em; } .sym-circle { border: 1pt solid currentColor; border-radius: 999px; } .sym-circle:not(.wide) { width: 1.6em; padding: 0; }
.sym-pill { border-radius: 999px; background: var(--tint); } .sym.tone-accent { color: var(--accent-ink); } .sym.tone-soft { color: #8f8f8c; }
svg.sym-mont { width: 1.05em; height: 1.05em; vertical-align: -.15em; }
.defw { border-bottom: .8pt dotted var(--accent-ink); }
.gloss { margin-top: 2.2mm; padding: 1.6mm 2.4mm; border-top: .6pt solid var(--tint-line); font-size: .92em; }
.gloss-h { display: block; font: 700 6.6pt Karla, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--accent-ink); margin-bottom: .6mm; }
.gloss p { margin: .4mm 0; } .gloss-tr { color: #6f6a64; font-style: italic; }

.tnotes-h { display: block; font: 700 6.4pt Karla, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--accent-ink); margin-bottom: .6mm; }
.tscript { margin-top: 1.6mm; padding: 1.6mm 2.4mm; border-left: 1.6pt solid var(--hair, #d8d4cd); font: 9pt/1.5 Fraunces, Georgia, serif; color: #2b2a28; }
.tscript .tnotes-h i { font-style: normal; font-weight: 600; letter-spacing: 0; text-transform: none; color: #8a847d; margin-left: 1mm; }
.tscript p { margin: .3mm 0; }
.qr-block { display: flex; align-items: center; gap: 3.2mm; margin: 1.6mm 0 2.4mm; break-inside: avoid; }
.qr-code { flex: 0 0 auto; width: 20mm; height: 20mm; padding: 1.2mm; border-radius: 1.6mm; box-shadow: 0 0 0 .3mm #d8d4cd; background: #fff; }
.qr-code svg { display: block; width: 100%; height: 100%; }
.qr-text { display: flex; flex-direction: column; gap: .5mm; }
.qr-kind { font: 700 6.4pt Karla, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--accent-ink); }
.qr-text strong { font: 600 10.5pt/1.25 Fraunces, Georgia, serif; color: #2b2a28; }
.qr-url { font: 7pt Karla, sans-serif; color: #8a847d; }
.qr-plain { display: flex; align-items: center; gap: 2mm; margin: 1mm 0 2mm; break-inside: avoid; } .qr-plain strong { font: 600 1em/1.35 Fraunces, Georgia, serif; }
.qr-plain .qr-kind, .ce-t li b { flex: none; display: inline; font: 800 .86em/1 Karla, sans-serif; letter-spacing: 0; text-transform: none; white-space: nowrap; color: var(--accent-ink); } .qr-kind svg, .ce-t li svg { display: inline-block; overflow: visible; height: 1.25em; width: 1.25em; margin-right: 1.1mm; vertical-align: -.27em; } .qr-kind svg.film, .ce-t li svg.film { width: 1.56em; }
.qr-chip { display: inline; margin: 0 1.8mm 0 0; }
.band.has-qr { grid-template-columns: 1fr ${small ? '43mm 28%' : '53mm 29%'}; }
.band-qr { align-self: center; justify-self: end; display: flex; align-items: center; gap: ${small ? 1.6 : 2.2}mm; width: ${small ? 42 : 51}mm; padding: ${small ? '1.4mm 1.6mm' : '1.5mm 2mm 1.5mm 1.5mm'}; border-radius: 2.4mm; background: #fff; text-align: left; }
.band-qr .qr-code { width: ${small ? 18 : 20}mm; height: ${small ? 18 : 20}mm; padding: .4mm; border-radius: 0; box-shadow: none; }
.band h1 .vsign { margin-left: 1mm; line-height: 1.54em; vertical-align: .1em; } .band .wsh .vsign { font-size: 8.4pt; }
.code-end { display: flex; align-items: center; gap: ${small ? 4 : 5}mm; padding-top: ${small ? 3 : 4}mm; border-top: .5pt solid #d6d3cd; break-inside: avoid; }
.code-end .qr-code { width: 20mm; height: 20mm; padding: 0; border-radius: 0; box-shadow: none; }
.ce-t { flex: 1; min-width: 0; } .ce-t > b { display: block; margin-bottom: .8mm; font: 800 ${small ? 9 : 10}pt/1.2 Karla, sans-serif; color: #262420; }
.ce-t ul { margin: 0; padding: 0; list-style: none; font: ${small ? 8.2 : 9}pt/1.4 Fraunces, Georgia, serif; } .ce-t ul.two { columns: 2 48mm; column-gap: 6mm; } .ce-t li { margin: 0; break-inside: avoid; } .ce-t li b { margin-right: 1mm; }
.ce-u { display: block; margin-top: .8mm; font: 6.6pt Karla, sans-serif; color: #66615b; overflow-wrap: anywhere; }
.bq-t { display: flex; flex-direction: column; min-width: 0; color: #3d3a36; }
.bq-t b { font: 800 ${small ? 7.4 : 8.8}pt/1.12 Karla, sans-serif; color: #262420; }
.bq-n { margin-top: .7mm; font: 700 ${small ? 5.4 : 6}pt/1.2 Karla, sans-serif; color: var(--accent-ink); }
.bq-u { margin-top: .7mm; font: 500 ${small ? 5 : 5.6}pt/1.2 Karla, sans-serif; color: #57534d; }

/* Self-reflection, peer feedback and surveys on paper */
.form { margin: 1mm 0 calc(2mm * var(--dn-space, 1)); }
.form-t { font-weight: 600; margin-bottom: calc(1.2mm * var(--dn-space, 1)); }
.form-name { display: flex; align-items: flex-end; gap: calc(2mm * var(--dn-space, 1)) 2mm; font: 600 8pt Karla, sans-serif; color: #4b4843; } .form-name .line { flex: 1; margin: 0; }
.fi-q { margin: calc(1.8mm * var(--dn-space, 1)) 0 .8mm; }
.fi-scale { display: flex; align-items: center; gap: calc(2.4mm * var(--dn-space, 1)) 2.4mm; padding-left: 5mm; flex-wrap: wrap; }
.fi-end { font: 500 7.4pt Karla, sans-serif; color: #66615b; }
.fi-stars { display: inline-flex; gap: 1mm; color: var(--accent-ink); }
.fi-faces { display: flex; gap: calc(4mm * var(--dn-space, 1)) 4mm; padding-left: 5mm; color: #4b4843; }
.fi-boxes { display: inline-flex; gap: calc(1.4mm * var(--dn-space, 1)) 1.4mm; } .fi-boxes span { width: 6.4mm; height: 6.4mm; display: grid; place-items: center; border: .8pt solid #8a847d; border-radius: 1mm; font: 600 7.6pt Karla, sans-serif; color: #66615b; }
.fi-opts { display: flex; flex-direction: column; gap: .9mm; padding-left: 5mm; }
.fi-opts span { display: flex; align-items: center; gap: calc(2mm * var(--dn-space, 1)) 2mm; }
.fi-opts i { flex: none; display: inline-block; width: 3.4mm; height: 3.4mm; border: .8pt solid #6f6a64; }
.fi-opts i.fi-choice { border-radius: 50%; } .fi-opts i.fi-checklist { border-radius: .6mm; } .fi-opts i.fi-rank { width: 6mm; border-width: 0 0 .8pt; border-radius: 0; }
.draw-box { height: 46mm; border: .8pt dashed #b8b2aa; border-radius: 2mm; margin: 1.4mm 0 2mm; }

.ws-picture { display:inline-flex; flex-direction:column; vertical-align:top; margin:.6mm 2.4mm 1.6mm 0; }
.ws-picture > .pic { width:100%; margin:0; }
.ws-picture-caption { display:block; margin-top:auto; padding:1.2mm 1mm 0; text-align:center; font:12pt/1.35 Karla,sans-serif; color:#39352f; overflow-wrap:anywhere; }
/* Pictures side by side: each at its own width, less only when the line has no room for them all. */
p.pics { display:grid; grid-template-rows:auto auto; column-gap:2.4mm; align-items:start; }
p.pics > .ws-picture { display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:subgrid; grid-row:span 2; min-width:0; width:100% !important; max-width:none !important; margin:.6mm 0 1.6mm; }
p.pics > .ws-picture > .pic { align-self:start; }
p.pics .ws-picture-caption { margin-top:0; }
p:not(.pics):has(> .ws-picture ~ .ws-picture) { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,max-content); grid-template-rows:auto auto; align-items:stretch; }
p:not(.pics):has(> .ws-picture ~ .ws-picture) > .ws-picture { display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:subgrid; grid-row:span 2; min-width:0; }
p:not(.pics):has(> .ws-picture ~ .ws-picture) .ws-picture-caption { margin-top:0; }
/* Pictures, with their label in the top-right corner */
.pic { position: relative; display: inline-block; vertical-align: top; margin: .6mm 2.4mm 1.6mm 0; border-radius: 1.6mm; overflow: hidden; line-height: 0; }
.pic img { display: block; width: 100%; height: auto; max-height: calc(var(--ph, 297mm) - 80mm); object-fit: contain; }
.pic.has-tags { overflow: visible; } .pic.has-tags img { border-radius: 1.6mm; }
.pic-tag { position: absolute; transform: translate(-50%, -50%); padding: .5mm 2mm; border-radius: 1.2mm; background: #fff; box-shadow: 0 0 0 .5pt rgba(51,48,44,.35); font: 600 8pt/1.3 Karla, sans-serif; color: #262420; white-space: nowrap; }
.pic-s { width: 28mm; } .pic-m { width: 46mm; } .pic-l { width: 70mm; max-width: 100%; } .pic-full { width: 100%; margin-right: 0; }
p:has(> .pic ~ .pic) > .pic:not(.pic-full), div:has(> .pic ~ .pic) > .pic:not(.pic-full) { max-width: calc(50% - 2.4mm); }
p:has(> .pic ~ .pic ~ .pic) > .pic:not(.pic-full), div:has(> .pic ~ .pic ~ .pic) > .pic:not(.pic-full) { max-width: calc(33.3% - 2.4mm); }
.pic-wait { display: block; aspect-ratio: 4 / 3; }
.pic-label { position: absolute; top: 1.2mm; left: 1.2mm; min-width: 3.8mm; height: 3.8mm; padding: 0 1mm; display: grid; place-items: center; border-radius: 999px; background: var(--accent); color: #fff; font: 700 6.4pt/1 Karla, sans-serif; box-shadow: 0 0 0 .35mm #fff; }

.ex-ans { display: inline-block; min-width: 10mm; padding: 0 1mm; border-bottom: .6pt solid #2f2c29; font-style: italic; color: #2f5fa8; }
/* A learner's own copy: their answers in the same written-in look as an example's answer. */
.pick, .stack .pick { display: inline; padding: 0 1mm; border: .6pt solid #2f5fa8; border-radius: 99px; color: #2f5fa8; font-style: italic; }
.m-mine { display: block; text-align: center; font-style: italic; color: #2f5fa8; }
.lines-mine { position: relative; }
.mine-text { position: absolute; left: 1mm; right: 0; top: 1.5mm; line-height: 7.4mm; font-style: italic; color: #2f5fa8; }

.lgp { display: inline; } .lgp-w { display: inline-flex; align-items: flex-end; gap: .9mm; margin-right: 2.6mm; white-space: nowrap; vertical-align: -.1em; }
.lgp-w i { display: inline-block; width: 2.6mm; height: 1em; border-bottom: .7pt solid #2f2c29; }
.lgp-w b { font-weight: 400; line-height: 1; }

/* Class colour, more prominent */
h1 { color: var(--ink); }
.section h2 { color: var(--accent-ink); }
.section h2::after { height: 1.4pt; opacity: 1; background: var(--accent); }
.ex-n { color: var(--accent-ink); }
.qn, .ml { color: var(--accent-ink); }

.callout { background: var(--tint); border-left-width: 2.4pt; }
.c-label { color: var(--accent-ink); }
.pn { background: var(--accent); }
.mb-max { background: var(--accent); }
.total .mb-max { background: var(--accent-ink); }
.markbox, .total > span:first-child { border-color: var(--accent-ink); }
.cut-title { border-left: 0; padding: 0; background: none; color: var(--accent-ink); border-radius: 0; align-self: flex-start; }
.scissors { color: var(--accent-ink); }
.li.bullet .mk::before { color: var(--accent); }
.li.label .mk { width: auto; min-width: 4mm; font-weight: 600; color: var(--accent-ink); font-family: Karla, sans-serif; }

/* Answer key */
.key .ex-body p { margin-bottom: .6mm; }
${teacherPages(opts) ? teacherCss(opts, L, small) : ''}
${opts.lessonStyle === 'young' ? youngSheetCss(opts.origin) : ''}
${opts.lessonStyle === 'exam' ? examSheetCss(opts.origin, cols) : ''}
${themeWorksheetCss(opts.lessonStyle)}
${numberingCss(opts.lessonStyle)}
${boardShapesCss}
${printCss}
${opts.mono ? MONO_CSS : ''}
${opts.mono && opts.lessonStyle === 'young' ? YOUNG_MONO_CSS : opts.mono ? BUBBLE_MONO_CSS : ''}
${opts.mono && opts.lessonStyle === 'exam' ? EXAM_MONO_CSS : ''}
${L.dense ? denseCss(opts) : ''}
`;
}

// The teacher's pages, after the page's own look so they are the same for every lesson style.
function teacherCss(opts: Options, L: SheetLayout, small: boolean) {
  const cols = teacherCols(opts);
  return `
/* Teacher's notes */
.key-page .cols { grid-template-columns: repeat(${cols}, minmax(0, 1fr)); column-gap: ${cols === 2 ? 8 : 0}mm; padding-top: ${L.dense || small ? 4.5 : 6}mm; }
.key-page.later .cols { padding-top: var(--side); }
.key-page .col { font: ${small ? '8.4pt' : '9pt'}/1.45 Fraunces, Georgia, serif; color: var(--ink); }
.key-page .band { margin-bottom: 0; }
.key-page .unit.key { padding: 0 0 1mm; border: 0; background: none; box-shadow: none; }
.key-page .unit.key:not(.tn-more):not(:first-child) { padding-top: 4.5mm; }
.key-page .ex-body.tn-body { padding: 0; font-size: 1em; }
.key-page .tn-body p { margin: 0 0 .9mm; line-height: 1.45; font-size: 1em; }
.key-page .tn-head { display: flex; align-items: baseline; gap: 2mm; margin: 0 0 1.6mm; padding: 0 0 1.1mm; border-bottom: .5pt solid #a9a49d; font: 800 1.16em/1.25 Karla, sans-serif; background: none; }
.key-page .tn-head .ex-n { all: unset; flex: none; min-width: 3.4mm; font: 800 1em/1.25 Karla, sans-serif; color: var(--accent-ink); }
.key-page .tn-head .ex-text { flex: 1; padding: 0; background: none; font: 800 1em/1.25 Karla, sans-serif !important; font-style: normal !important; color: var(--ink); }
${opts.clear ? '' : '.key-page .tn-body :is(p, i, li) { font-family: Fraunces, Georgia, serif !important; } .key-page .tn-body :is(.tn-run, .qn) { font-family: Karla, sans-serif !important; } .key-page .tn-label { font: 700 6.6pt/1.3 Karla, sans-serif !important; } .key-page .tn-h { font-family: Karla, sans-serif !important; }'}
.tn-h { margin: 1.4mm 0 .7mm; font: 700 1em/1.3 Karla, sans-serif; color: var(--ink); }
.tn-body > .tn-h:first-child { margin-top: .8mm; } .tn-head + .tn-body > .tn-h:first-child { margin-top: 0; }
.tn-run { font: 700 .97em Karla, sans-serif; }
.tn-li { display: grid; grid-template-columns: 4.6mm minmax(0, 1fr); } .tn-li.deep { margin-left: 4.6mm; }
.tn-li > b { font: 700 .97em/1.5 Karla, sans-serif; color: var(--accent-ink); } .tn-li.dot > b::before { content: ''; display: block; width: 1.1mm; height: 1.1mm; margin-top: 1.7mm; border-radius: 50%; background: var(--accent-ink); }
.tn-label { display: block; margin: 0 0 .7mm; font: 700 6.6pt/1.3 Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--accent-ink); }
.tn-answers { margin: .8mm 0 1mm; padding: 1.6mm 0 1.1mm; border-top: .5pt solid #d6d3cd; border-bottom: .5pt solid #d6d3cd; }
.unit.key:has(.tn-answers):has(+ .unit.key.tn-more .tn-answers) .tn-answers { margin-bottom: 0; border-bottom: 0; padding-bottom: 0; }
.tn-ans.run { display: flex; flex-wrap: wrap; column-gap: 4mm; } .tn-ans .qn { min-width: 0; margin-right: 1.4mm; font: 700 .95em Karla, sans-serif; color: var(--ink); }
.tn-aside { margin: 1mm 0 1.2mm; padding: .3mm 0 .1mm 3mm; border-left: 1.4pt solid var(--accent); }
.key-page .tscript { margin: 0; font: inherit; } .key-page .unit.key:has(> .ex-body > .tscript) { padding-bottom: 0; } .key-page .tscript:not(.cont) { margin-top: 1mm; }
.key-page .tcalls { margin: 1mm 0; } .key-page .tcalls .pa-how ol { margin: 0; padding-left: 4.6mm; } .key-page .tcalls .pa-how li { padding: 0; } .key-page .tcalls .pa-how li::marker { font: 700 1em Karla, sans-serif; color: var(--accent-ink); }
.tn-glance { flex: none; padding: ${L.dense || small ? 4.5 : 6}mm var(--side) 0; font: ${small ? '8.4pt' : '9pt'}/1.42 Fraunces, Georgia, serif; }
.tn-about { margin: 0 0 3.4mm; max-width: 165mm; font-size: 1.14em; line-height: 1.45; }
.tn-facts { display: flex; flex-wrap: wrap; gap: 0; margin: 0; padding: 1.8mm 0; border-top: .5pt solid #a9a49d; border-bottom: .5pt solid #d6d3cd; }
.tn-facts > div { display: flex; align-items: baseline; gap: 1.8mm; margin-right: 7mm; } .tn-facts dt { font: 700 6.6pt/1.4 Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--accent-ink); } .tn-facts dd { margin: 0; font: 600 8.6pt/1.4 Karla, sans-serif; color: var(--ink); }
.tn-top { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); column-gap: 7mm; padding: 2.6mm 0 1.6mm; border-bottom: .5pt solid #a9a49d; }
.tn-top p { margin: 0 0 .8mm; }
/* On a narrow screen the same pages run on as one column, at a size you can read. */
html.reader body { padding: 0; background: #fff; }
html.reader .page { width: auto; height: auto; margin: 0; box-shadow: none; overflow: visible; display: block; }
html.reader .cols { display: block; padding: 5mm 5mm 0; } html.reader .page.later .cols { padding-top: 0; } html.reader .col { height: auto; overflow: visible; font-size: 12pt; line-height: 1.5; }
html.reader .page:not(:last-child) .foot { display: none; } html.reader .foot { margin-top: 6mm; padding-left: 5mm; height: auto; min-height: 14mm; } html.reader .pn { display: none; }
html.reader .band { grid-template-columns: 1fr; height: auto; } html.reader .band-right, html.reader .namebox { display: none; } html.reader .band-left { padding: 5mm 5mm 4mm; } html.reader .band-title { margin: 0; } html.reader .wsh { white-space: normal; } html.reader .band h1 { font-size: 17pt; }
html.reader .tn-glance { padding: 5mm 5mm 0; font-size: 12pt; line-height: 1.5; } html.reader .tn-top { display: block; } html.reader .tn-top > div + div { margin-top: 3mm; }
html.reader .tn-facts { row-gap: 1.5mm; } html.reader .tn-facts dd { font-size: 11pt; } html.reader :is(.tn-label, .tn-facts dt, .tnotes-h) { font-size: 8.6pt; } html.reader .tn-li, html.reader .tn-li.deep { grid-template-columns: 6.5mm minmax(0, 1fr); } html.reader .tn-li.dot > b::before { margin-top: 2.4mm; }
html.reader .ws-two { display: block; } html.reader .ws-two > div + div { padding: 0; border: 0; } html.reader .unit { zoom: 1 !important; margin-top: 0 !important; } html.reader .tcalls { overflow-x: auto; }
`;
}

// Black and white printing (2026-11 feedback): not a grey copy of the colour page. Every fill becomes
// white, the accent becomes ink, and shapes are drawn with black contours so the page stays crisp
// on a photocopier.
const MONO_CSS = `
:root { --accent: #1d1b18 !important; --accent-ink: #1d1b18 !important; --accent-text: #1d1b18 !important; --tint: #fff !important; --tint-line: #1d1b18 !important; --band: #ecebe7 !important; --muted: #3b3833 !important; }
.band { background: #ecebe7 !important; filter: grayscale(1); }
.band-right, .band-cover { background: #ecebe7 !important; }
img { filter: grayscale(1) contrast(1.18); }
img.bw-version { filter: grayscale(1); }
.aref { color: #1d1b18 !important; }
.ex-aid { color: #1d1b18 !important; background: #fff !important; border-color: #1d1b18 !important; }
.band img, .band-cover img { filter: grayscale(1); }
.cut-card, .cut-grid, .pa-cut-grid { border-color: #1d1b18 !important; }
.wsh-no { background: #1d1b18 !important; }
.ws-ref { background: #fff !important; border: .8pt solid #1d1b18 !important; border-left-width: 2.4pt !important; }
:is(.pill, .wb-pill, .chip, .kw) { background: #fff !important; border: .8pt solid #1d1b18 !important; color: #1d1b18 !important; }
/* Newer elements in black and white: fills white, shapes outlined, the accent as ink. */
.ws-snk path:not(.snk-ring) { stroke: #fff !important; }
.ws-snk .snk-ring { stroke: #1d1b18 !important; stroke-opacity: 1 !important; fill: none; stroke-width: 1.4px !important; }
.ppw-badge { background: #fff !important; color: #1d1b18 !important; border: .9pt solid #1d1b18; }
.cuew-card ul li::marker { color: #1d1b18; }
.dgw-down { fill: #1d1b18 !important; }
.section h2:has(+ *), .section h2 { color: #1d1b18 !important; }
.section h2::before { background: #fff !important; border: 1.2pt solid #1d1b18; }
.ex-n { box-shadow: none !important; }
.callout .c-label { background: #fff !important; color: #1d1b18 !important; border: .9pt solid #1d1b18; }
.tbox.s-speech .speaker, .tbox.s-info:not(.lk-label, .lk-ribbon) .tbox-title { color: #1d1b18 !important; }
/* Text boxes in a colour (Remember, Watch out, reading texts): white, their lines and words in ink. */
.tbox { --pop: #1d1b18 !important; --pop-line: #1d1b18 !important; --pop-soft: #fff !important; --tone: #fff !important; --tone-line: #1d1b18 !important; --tone-ink: #1d1b18 !important; --bx-page: #fff !important; --bx-deep: #1d1b18 !important; }
.tbox.s-sticky { border: 1pt solid #1d1b18; box-shadow: none !important; }
.unit table:not(.tbl-set) th, .unit table:not(.tbl-set) tr:first-child > td { background: #fff !important; }
/* A styled table keeps its light and dark: greys in place of colours. */
.unit table.tbl-set { filter: grayscale(1); }
`;

// Speech bubbles in black and white are outlined, without the point a fill would draw. (Young learner draws its own.)
const BUBBLE_MONO_CSS = `
.wordbox { background: #fff !important; border: .7pt solid #1d1b18; }
.tbox.s-speech .bubble { background: #fff !important; border: 1pt solid #1d1b18; }
.tbox.s-speech .bubble::after { top: -1pt; background: #1d1b18; }
`;

// Exam Prep in black and white: its labels, numbers and titles are ink too.
const EXAM_MONO_CSS = `
:root { --accent-strong: #1d1b18 !important; }
`;

// Young learner pages in black and white: the solid number circles and badges become outlined.
const YOUNG_MONO_CSS = `
.ex-ans { color: #262420; }
.ex-n { background: #fff !important; color: #1d1b18 !important; border: 1.2pt solid #1d1b18; box-sizing: border-box; }
.callout { border: 1pt solid #1d1b18 !important; }
.band:not(.ws-band) .band-title h1, .section h2 { background: #fff !important; color: #1d1b18 !important; border: 1.2pt solid #1d1b18; border-left: 0; }
.callout > .c-label { background: #fff !important; color: #1d1b18 !important; border: .9pt solid #1d1b18; }
.tbox.s-info .tbox-title { border: 0; }
.tbox.s-info .tbox-symbol { background: #1d1b18 !important; color: #fff !important; }
.unit table:not(.tbl-set) { border-color: #1d1b18; }
.unit table:not(.tbl-set) tr:first-child > :is(td, th) { color: #1d1b18 !important; border-bottom: 1.2pt solid #1d1b18; }
.ppw-you { background: #fff !important; color: #1d1b18 !important; border-color: #1d1b18; }
`;

/** A page that isn't a worksheet but is printed in the same house style (the lesson plan): the same header band, with
 *  a line above the title in place of the Name box, and the same footer. Its styles are `sheetCss`. */
export function houseBand(title: string, over: string, opts: Pick<Options, 'accent' | 'cover' | 'mono' | 'className' | 'level'>) {
  const org = currentOrg(), mark = org?.brand?.wide || org?.brand?.logo || '', accent = opts.accent || '#d98f63';
  const kicker = [opts.className, opts.level].filter(Boolean).join(' · ');
  return `<header class="band"><div class="band-left"><div class="namebox empty"></div><div class="band-title"><p class="band-over">${esc(over)}</p><h1>${esc(title)}</h1></div></div>
    <div class="band-right"><div class="band-cover">${plainCoverColours(opts.cover ?? '', accent)}</div><div class="brand">${mark ? `<img class="org-logo" src="${mark}" alt="${esc(org?.name ?? '')}">` : logo(opts.mono ? '#1d1b18' : accent)}${kicker ? `<span class="kicker">${esc(kicker)}</span>` : ''}</div></div></header>`;
}
export const houseFoot = (words: string) => `<footer class="foot"><div class="foot-l"><span>${esc(words)}</span></div><span class="pn"></span></footer>`;

// The pieces of a worksheet for the worksheet view in the lesson editor: its styles, the header band,
// the footer, and each item (a section or a task) printed on its own, in order.
export function inlineWorksheetHtml(task: WsTask, pictures: Options['media'] = {}, sounds: Options['sounds'] = {}) {
  MEDIA = pictures; SOUNDS = sounds; QR_ON = true; MONO = false; MEDIA_NO = {};
  LINES = false;
  try { return inlineHtml(task); } finally { LINES = true; }
}
function inlineHtml(task: WsTask) {
  const cards = (task.cutouts ?? []).flatMap(set => set.cards.map(card =>
    `<section class="paper-card"><strong>${card.titleRuns ? runs(card.titleRuns) : esc(card.title)}</strong>${card.blocks.map(block).join('')}</section>`
  ));
  HERE = new Map((task.activities ?? []).map((c, at) => [at, printed(c, { mono: MONO, media: MEDIA, renderItem: item => (task.activityBlocks?.[item.id] ?? []).map(block).join(''), words: cardWords(task) }).filter(p => !p.teacher).map(p => p.html).join('')]));
  return `<div class="doc-worksheet">${task.blocks.map(block).join('')}${cards.join('')}</div>`;
}
// A flashcard's words with their language marks (sentence stress, weak forms, linking, word stress,
// IPA, grammar labels, symbols…), drawn the way a worksheet draws them, and only the styles those marks
// need, for printed flashcards (src/flash/ImportPrint.tsx) in the same house style.
export function marksHtml(task: WsTask): string {
  MEDIA = {}; SOUNDS = {}; QR_ON = false; MONO = false; MEDIA_NO = {};
  return task.blocks.map((b) => (b.kind === 'p' ? runs(b.runs) : '')).filter(Boolean).join('<br>');
}
export function marksCss(accent: string) {
  const css = sheetCss({ header: false, key: false, columns: 1, accent });
  const root = css.match(/:root\s*\{[^}]*\}/g)?.find((r) => r.includes('--pw')) ?? '';
  return `${root}\n${rulesFor(css, (sel) => /(^|[\s,>+~(])\.(pr-|ph-|subs|sym|ipa|stw)/.test(sel))}`;
}
/** Who made the pictures, in small print after the last task: before the worksheets and the answer key. A long list goes on in
 *  the next column or page, a few lines at a time. */
function creditUnits(tasks: WsTask[], opts: Options): string[] {
  const lines = creditLines(tasks.flatMap((t) => [...(t.credits ?? []), ...(opts.notes && !opts.learner ? t.noteCredits ?? [] : [])]));
  const said = lines.map((l) => `<span>${l.map((p) => (p.url ? `<a href="${esc(p.url)}">${esc(p.t)}</a>` : esc(p.t))).join('')}</span>`), out: string[] = [];
  for (let i = 0; i < said.length; i += CREDITS_TOGETHER) out.push(`<div class="unit ws-credit${i ? ' more' : ''}">${i ? '' : `<b>${CREDITS_TITLE}</b>`}${said.slice(i, i + CREDITS_TOGETHER).join('')}</div>`);
  return out;
}
const CREDITS_TOGETHER = 8;
export function sheetParts(title: string, items: WsItem[], opts: Options) {
  MEDIA = opts.media ?? {};
  MONO = !!opts.mono;
  SMALL = opts.paper === 'A5';
  SOUNDS = opts.sounds ?? {};
  QR_ON = opts.qr !== false;
  LIFTED = new Set();
  STYLE = opts.lessonStyle ?? 'adult';
  ROW_LETTERS = opts.paper === 'A5' ? 42 : 60;
  SHEET_COLS = sheetLayout(opts).cols; SHEET_WIDE = textWide(opts);
  const marks = !!opts.marks;
  MEDIA_NO = mediaNumbers(items);
  const numbers = taskNumbers(items), sheets = worksheetsOf(items);
  const families = versionFamilies(items.flatMap((i) => (i.kind === 'task' ? [i.task] : [])));
  HEADED = headingFor(title, items, opts.letter).headed;
  const pieces = items.map((it) => emojiHtml(pieceOf(it), opts.origin));
  function pieceOf(it: WsItem): string {
    if (it.kind === 'section') return `<div class="unit section"><h2>${esc(it.title)}</h2></div>`;
    const t = it.task, num = numbers.get(t)!, family = t.family ? families.get(t.family) : undefined;
    return !family ? wholeTask(t, num, marks, sheets) : family[0] === t ? familyTask(t, num, sheets) : '';
  }
  const html = worksheetHtml(title, items, opts);
  const pick = (id: string) => html.match(new RegExp(`<template id="${id}">([\\s\\S]*?)</template>`))?.[1] ?? '';
  return { css: sheetCss(opts), band: pick('band-main'), foot: pick('foot'), pieces, credits: opts.lesson === false ? [] : creditUnits(items.flatMap((i) => (i.kind === 'task' ? [i.task] : [])), opts), layout: sheetLayout(opts), worksheets: pick('worksheets'), code: pick('u-main').match(/<div class="unit code-end">[\s\S]*?(?=<div class="unit ws-credit|$)/)?.[0] ?? '' };
}

export function worksheetHtml(title: string, items: WsItem[], opts: Options) {
  return sheetDocument(opts.letter ? `${title} · ${opts.letter}` : title, [{ title, items, sfx: '', letter: opts.letter }], opts);
}

// Every learner version in one file: Worksheet A, then Worksheet B, and so on. Each version is a
// whole worksheet of its own (its pages, its answer key, its cards to cut out), starts on a new page
// with its letter in the header band and the footer, and has its own page numbers.
export function allVersionsHtml(title: string, versions: { letter: string; items: WsItem[] }[], opts: Options) {
  if (versions.length === 1) return worksheetHtml(title, versions[0].items, { ...opts, letter: versionLetter(versions[0].letter) });
  // A task that is the same in every version has its cards to cut out once, after the first: one pack is enough for the class.
  const printed = new Set<string>(), own = (items: WsItem[]): Options | undefined => {
    const same = new Set(items.flatMap((i) => (i.kind === 'task' && i.task.id && !i.task.family ? [i.task.id] : []))), all = worksheetsOf(items);
    const left = all.filter((w) => !(w.form === 'cards' && same.has(w.taskId) && printed.has(w.key)));
    all.forEach((w) => w.form === 'cards' && same.has(w.taskId) && printed.add(w.key));
    return left.length < all.length ? { ...opts, sheets: left.map((w) => w.key).filter((k) => !opts.sheets || opts.sheets.includes(k)) } : undefined;
  };
  return sheetDocument(`${title} · ${versions.map((v) => v.letter).join(', ').replace(/, ([^,]*)$/, ' and $1')}`, versions.map((v) => ({ title, letter: versionLetter(v.letter), items: v.items, sfx: '-' + v.letter.replace(/[^A-Za-z0-9]/g, ''), own: own(v.items) })), opts);
}

// The learners' sheets, one for each letter, and after them the teacher's pages once for them all.
export function allVersionsAndNotesHtml(title: string, versions: { letter: string; items: WsItem[] }[], items: WsItem[], opts: Options) {
  const learners: Options = { ...opts, key: false, notes: false, guide: undefined };
  return sheetDocument(title, [
    ...versions.map((v) => ({ title, letter: versionLetter(v.letter), items: v.items, sfx: '-' + v.letter.replace(/[^A-Za-z0-9]/g, ''), own: learners })),
    { title, items, sfx: '-notes', own: { ...opts, lesson: false, sheets: [] } },
  ], opts);
}

// ---------------------------------------------------------------- Teacher's notes
// The teacher's pages: what the activity is at the top, then each task with its steps, its answers right
// under it, and small boxes for extra ideas, in two columns. The same pages on screen (Resource Hub) and on
// paper. A plain answer key keeps the lesson's own layout.
const teacherPages = (opts: Options) => !opts.learner && !!(opts.notes || opts.guide);
const teacherCols = (opts: Options) => (opts.paper === 'A5' || opts.size === 'xl' ? 1 : 2);
const drawn = (node: JSONContent) => flattenTask({ title: '', content: { type: 'doc', content: [node] } }).blocks.map(block).join('');
const partsOf = (n: { text?: string; doc?: JSONContent | null }) => noteParts(n, drawn);

/** The notes of a lesson when all of them are in one place: only then does its preparation go to the top. */
function oneNote(items: WsItem[], opts: Options): NotePart[] | null {
  if (!opts.guide || !opts.notes) return null;
  const all = [...(opts.guide.intro ?? []), ...items.flatMap((i) => (i.kind === 'task' && i.task.notes ? [{ text: i.task.notes, doc: i.task.notesDoc }] : []))];
  return all.length === 1 ? partsOf(all[0]) : null;
}
const alike = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const same = (a: string, b: string) => !!alike(b) && alike(a).endsWith(alike(b));
// The first words of the notes, when they only say the summary again: they go to the top as the aim.
const opening = (parts: NotePart[] | null, aim: string) => { const p = parts?.[0]; return p && !p.label && p.lines.length && p.lines[0].kind === 'p' && same(p.lines[0].text, aim) ? p.lines[0] : null; };

function glance(items: WsItem[], opts: Options): string {
  const g = opts.guide;
  if (!g || !opts.notes) return '';
  const parts = oneNote(items, opts), top = parts ? liftParts(parts) : null, first = opening(parts, g.aim ?? '');
  const cells = ([
    ['Aim', first ? `<p>${first.html}</p>` : g.aim ? `<p>${esc(g.aim)}</p>` : ''],
    ['Language', `${g.language && !alike(top?.language[0]?.text ?? '').startsWith(alike(g.language)) ? `<p>${esc(g.language)}</p>` : ''}${linesHtml(top?.language ?? [])}`],
    ['To prepare', top?.prepare.length ? linesHtml(top.prepare) : g.prepare ? `<p>${esc(g.prepare)}</p>` : ''],
  ] as const).filter(([, html]) => html);
  return `<section class="tn-glance" aria-label="At a glance">${g.about ? `<p class="tn-about">${esc(g.about)}</p>` : ''}${g.facts.length ? `<dl class="tn-facts">${g.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${cells.length ? `<div class="tn-top">${cells.map(([k, html]) => `<div><span class="tn-label">${k}</span>${html}</div>`).join('')}</div>` : ''}</section>`;
}

function teacherUnits(items: WsItem[], numOf: Map<WsTask, number>, opts: Options): string[] {
  const tasks = items.flatMap((i) => (i.kind === 'task' ? [i.task] : [])), g = opts.guide;
  const out: string[] = [];
  // One numbered place on the page, in small blocks: the first keeps its heading, the next follow it closely.
  const place = (head: string, blocks: string[]) => blocks.filter(Boolean).forEach((b, i) => out.push(`<div class="unit key${i ? ' tn-more' : ''}">${i ? '' : head}<div class="ex-body tn-body">${b}</div></div>`));
  const heading = (title: string, n?: number) => `<div class="ex-head tn-head">${n ? `<b class="ex-n">${n}</b>` : ''}<span class="ex-text">${esc(title)}</span></div>`;
  const only = (parts: NotePart[]) => (opts.notes ? parts : parts.filter((p) => p.role === 'answers'));
  const single = oneNote(items, opts);
  const tidy = (parts: NotePart[]) => {
    if (!single) return parts;
    const rest = liftParts(parts).rest, first = opening(rest, g?.aim ?? '');
    return first ? [{ ...rest[0], lines: rest[0].lines.slice(1) }, ...rest.slice(1)].filter((p) => p.lines.length || p.label) : rest;
  };
  if (opts.notes && g?.leadIn) place(heading('Lead in'), [`<p>${esc(g.leadIn)}</p>`]);
  const known = new Set(numOf.values()), told = new Map<number, NotePart['lines']>();
  for (const intro of g?.intro ?? []) {
    const { rest, tasks: lines } = byTask(only(tidy(partsOf(intro))), known);
    lines.forEach((l, n) => told.set(n, [...(told.get(n) ?? []), ...l]));
    place(intro.title ? heading(intro.title) : '', rest.flatMap(partBlocks));
  }
  const done = new Set<number>(), anyAnswers = hasRealAnswers(tasks);
  for (const t of tasks) {
    const n = numOf.get(t)!;
    if (done.has(n)) continue;
    done.add(n);
    const set = tasks.filter((x) => numOf.get(x) === n);
    const parts: NotePart[] = [
      ...(told.has(n) ? [{ role: 'plain' as const, label: '', lines: told.get(n)! }] : []),
      ...only(set.flatMap((x) => (x.notes ? tidy(partsOf({ text: x.notes, doc: x.notesDoc })) : []))),
    ];
    // Notes that give the answers themselves need no line to say there are none.
    const said = parts.some((p) => p.role === 'answers'), linesOf = (x: WsTask) => keyLines(x.answers, anyAnswers && !said);
    const keyOf = (x: WsTask) => linesOf(x).map((a) => `${a.label ?? a.n} ${a.text}`).join('|');
    let answered = opts.key ? set.filter((x) => linesOf(x).length) : [];
    const oneKey = answered.length === set.length && new Set(answered.map(keyOf)).size === 1; // every version has the same answers
    if (oneKey) answered = answered.slice(0, 1);
    const answers = answered.map((x) => {
      const short = Math.max(...linesOf(x).map((a) => a.text.length)) <= 44;
      const which = set.length > 1 && !oneKey && x.variant ? (versionLetter(x.variant) ? `Learner ${versionLetter(x.variant)}` : x.variant) : '';
      return `<div class="tn-answers"><span class="tn-label">Answers${which ? ` · ${esc(which)}` : ''}</span><div class="tn-ans${short ? ' run' : ''}">${linesOf(x).map((a) => `<p>${a.label === '' ? '' : `<b class="qn">${esc(String(a.label ?? a.n))}</b>`}${esc(keyText(a))}</p>`).join('')}</div></div>`;
    });
    const scripts = opts.key ? set.flatMap((x) => x.media ?? []).filter((id) => SOUNDS[id]?.script.length).flatMap((id) => {
      const m = SOUNDS[id], label = MEDIA_NO[id]?.label ?? '';
      return m.script.map((l, i) => `<div class="tscript${i ? ' cont' : ''}">${i ? '' : `<span class="tnotes-h">${label ? `${label} · ` : ''}${m.video ? 'Video script' : 'Audioscript'} <i>${esc(m.title)}</i></span>`}<p>${esc(l)}</p></div>`);
    }) : [];
    const calls = opts.notes ? set.flatMap(teacherPieces).map((p) => `<div class="tcalls">${p.html}</div>`) : [];
    // The answers go right under the steps, before the boxes for extra ideas at the end.
    let at = parts.length;
    while (at && parts[at - 1].role === 'aside') at--;
    const title = t.title.trim() && !/^(untitled )?task\s*\d*$/i.test(t.title.trim()) ? t.title.trim() : t.instructions?.trim() || t.activities?.map((c) => ACTIVITY_LABELS[c.kind]).join(', ') || t.title;
    place(heading(title, n), [...parts.slice(0, at).flatMap(partBlocks), ...answers, ...calls, ...scripts, ...parts.slice(at).flatMap(partBlocks)]);
  }
  // Answers written apart from the tasks, unless they only say the tasks' own answers again.
  const ours = new Set(tasks.map((t) => alike(t.answers.map((a) => `${a.label ?? a.n} ${a.text}`).join(' '))));
  if (opts.key) for (const a of g?.answers ?? []) if (!ours.has(alike(a.text ?? ''))) place(heading(a.title || 'Answers'), partsOf(a).flatMap(partBlocks));
  return out;
}

function sheetDocument(docTitle: string, parts: { title: string; items: WsItem[]; sfx: string; letter?: string; /** What this part prints, when it isn't the same as the others. */ own?: Options }[], opts: Options) {
  MEDIA = opts.media ?? {};
  MONO = !!opts.mono;
  SMALL = opts.paper === 'A5';
  SOUNDS = opts.sounds ?? {};
  QR_ON = opts.qr !== false;
  LIFTED = new Set();
  MEDIA_NO = mediaNumbers(parts.flatMap((x) => x.items));
  STYLE = opts.lessonStyle ?? 'adult';
  ROW_LETTERS = opts.paper === 'A5' ? 42 : 60;
  SHEET_COLS = sheetLayout(opts).cols; SHEET_WIDE = textWide(opts);
  // An organisation's teachers print with its logo and colour.
  const org = opts.ownBrand === false ? undefined : currentOrg();
  const brandLogo = org?.brand?.wide || org?.brand?.logo || '';
  const accent = opts.accent || '#d98f63';
  const brandName = org?.name ?? '';
  const cols = sheetLayout(opts).cols;
  const marks = !!opts.marks;
  const teacher = teacherPages(opts);
  const collectionName = opts.collectionName || '';
  const level = collectionLevel(opts.level);
  const pack = packArtOf(collectionName);
  const collectionArt = pack ? packSvg(pack, opts.level, !!opts.mono) : usesOpenFloor(collectionName) ? openFloorSvg(opts.level) : '';
  const kicker = [opts.className, opts.level].filter(Boolean).join(' · ');
  // A published pack: no class name; the pack, “by ELT Suite” and the level on the chip.
  const packChip = pack ? `<div class="pchip" style="--pc:${packColour(opts.level, !!opts.mono)}">${level ? `<span class="lvl">${esc(level)}</span>` : ''}<span class="nm"><span class="pk">${esc(collectionName)}</span><span class="by">by ${MARK(opts.mono ? '#3b3833' : '#d98f63')}<b>ELT Suite</b></span></span></div>` : '';
  // The lesson's one QR code: every recording, video and minigame opens from it. It closes the lesson, after the last task,
  // with what there is to play. When only worksheets are printed, it is in the header of those with something to play.
  const play = Object.values(MEDIA_NO), films = play.filter((m) => m.video).length, games = play.filter((m) => m.mini).length, sounds = play.length - films - games;
  const heading = codeHeading(play);
  const address = opts.code?.url ? esc(opts.code.url.replace(/^https?:\/\//, '')) : '';
  const many = (n: number, one: string) => (n ? `${n} ${one}${n > 1 ? 's' : ''}` : '');
  const codeTile = opts.code && opts.qr !== false && play.length
    ? `<div class="band-qr"><span class="qr-code">${opts.code.svg}</span><span class="bq-t"><b>${heading}</b><span class="bq-n">${[many(sounds, 'recording'), many(films, 'video'), many(games, 'game')].filter(Boolean).join(' · ')}</span><span class="bq-u">${address.replace('/p/', '<wbr>/p/') || 'Your code is made when you print'}</span></span></div>` : '';
  const codeEnd = (items: WsItem[]) => {
    const mine = Object.keys(mediaNumbers(items)).map((id) => MEDIA_NO[id]).filter(Boolean);
    return !codeTile || !mine.length ? '' : `<div class="unit code-end"><span class="qr-code">${opts.code!.svg}</span><div class="ce-t"><b>${heading}</b><ul${mine.length > 4 ? ' class="two"' : ''}>${mine.map((m) => `<li><b>${m.mini ? GAME : m.video ? FILM : SOUND}${esc(m.label)}</b>${m.title ? ` ${esc(m.title)}` : ''}</li>`).join('')}</ul><span class="ce-u">${address || 'Your code is made when you print'}</span></div></div>`;
  };
  // head: a worksheet's number, its task and how many to print. The same band, with those above its title.
  // letter: whose version it is, as its circle after the title. On an activity's worksheet, the circle is by its number.
  // name: whether it has the Name box. The teacher's pages have none.
  const band = (heading: string, QR = '', head?: BandHead, letter = '', name = opts.header) => `
    <header class="band${QR ? ' has-qr' : ''}${head ? ' ws-band' : ''}" style="--level:${collectionLevelColour(opts.level)}">
      <div class="band-left">
        ${(head ? head.name : name) ? `<div class="namebox"><span>Name</span></div>` : '<div class="namebox empty"></div>'}
        <div class="band-title">${collectionName && !pack ? `<span class="collection-name">${esc(collectionName)}</span>` : ''}${head ? `<p class="wsh"><span class="wsh-no">${esc(head.chip)}<i></i></span>${head.letter ? versionSignHtml(head.letter) : ''}<span>${esc(head.line)}</span></p>` : name && opts.minutes ? `<p class="wsh wsh-time">${timeLimit(opts.minutes)}</p>` : ''}<h1${head && heading.length > 40 ? ' class="long"' : ''}>${esc(heading)}${letter ? ` ${versionSignHtml(letter)}` : ''}</h1></div>
      </div>${QR}
      <div class="band-right">
        <div class="band-cover">${collectionArt || plainCoverColours(opts.cover ?? '', accent)}</div>
        ${packChip || `<div class="brand">${collectionName && level ? `<span class="collection-level">${esc(level)}</span>` : ''}${brandLogo ? `<img class="org-logo" src="${brandLogo}" alt="${esc(brandName)}">` : logo(opts.mono ? '#1d1b18' : accent)}<span class="kicker">${esc(kicker || 'Worksheet')}</span></div>`}
      </div>
    </header>`;
  // One worksheet's templates. A single worksheet keeps the plain ids; each version in a file of
  // all versions has its own (u-main-B, band-main-B…), which the layout script reads in turn.
  const all = opts;
  const part = (name: string, items: WsItem[], sfx: string, forLetter = '', opts: Options = all) => {
  const { title, letter, headed } = headingFor(name, items, forLetter);
  HEADED = headed;
  const teacher = teacherPages(opts);
  const bandOf = (heading: string, QR = '', head?: BandHead) => band(heading, QR, head, letter);
  const tasks = items.filter((i): i is { kind: 'task'; task: WsTask } => i.kind === 'task').map((i) => i.task);

  const paired = new Set([...versionFamilies(tasks).values()].flat());

  // Units in reading order. Section totals (exams) follow the last task of each section.
  const units: string[] = [];
  const numOf = taskNumbers(items);
  // An activity on its own (the paper preview in its editor) is only itself: its worksheet, or its part of a lesson's page.
  const alone = !opts.header && tasks.length === 1 && !tasks[0].title.trim() && !tasks[0].instructions?.trim() && !tasks[0].blocks.some((b) => b.kind !== 'activity');
  const allSheets = worksheetsOf(items, alone);
  const sheets = opts.sheets ? allSheets.filter((w) => opts.sheets!.includes(w.key)) : allSheets;
  // Nothing but cards to cut out, and no instruction: the cards are the whole worksheet, so no page only names them.
  const cardsOnly = !alone && !marks && sheets.length > 0 && sheets.length === allSheets.length && items.every((i) => i.kind === 'task' && !paired.has(i.task) && onlyCards(i.task));
  const first = new Set<string>();
  let secTitle = '';
  let secMarks = 0;
  const closeSection = () => {
    if (marks && secTitle && secMarks) units.push(`<div class="unit total"><span>${esc(secTitle)} total</span>${markBox(secMarks)}</div>`);
    secMarks = 0;
  };
  for (const it of items) {
    if (it.kind === 'section') {
      closeSection();
      secTitle = it.title;
      units.push(`<div class="unit section" data-keep="1"><h2>${esc(it.title)}</h2></div>`);
    } else {
      const family = paired.has(it.task) ? it.task.family! : '';
      const again = first.has(family);
      if (family) first.add(family);
      const num = numOf.get(it.task)!;
      secMarks += it.task.marks;
      if (alone && !inLesson(it.task).length) continue;
      if (alone) { units.push(`<div class="unit task" data-wide="1" data-flow="1"><div class="ex-body">${inLesson(it.task).map((html) => `<div class="pa-piece" style="margin-left:0">${html}</div>`).join('')}</div></div>`); continue; }
      if (!again) {
        let unit = family ? familyTask(it.task, num, allSheets) : wholeTask(it.task, num, marks, allSheets);
        // A paper break: this task starts in the next column or on a new page. Its section heading
        // goes with it.
        const br = it.task.breakBefore;
        const prev = units.length - 1;
        if (br && prev >= 0 && units[prev].startsWith('<div class="unit section"')) units[prev] = units[prev].replace('<div class="unit section"', `<div class="unit section" data-break="${br}"`);
        else if (br) unit = unit.replace('<div class="unit task"', `<div class="unit task" data-break="${br}"`);
        units.push(unit);
      }
    }
  }
  closeSection();
  if (cardsOnly) units.length = 0;
  for (let i = units.length - 1; i >= 0; i--) if (units[i].includes('unit section') && (i === units.length - 1 || units[i + 1].includes('unit section'))) units.splice(i,1);
  const grand = tasks.reduce((s, t) => s + t.marks, 0);
  if (marks && grand) units.push(`<div class="unit total grand"><span>Total</span>${markBox(grand)}</div>`);

  const closing = units.length && opts.lesson !== false ? codeEnd(items) : '';
  if (closing) units.push(closing);
  if (!alone && opts.lesson !== false) units.push(...creditUnits(tasks, opts));

  // For the teacher: each exercise's answers and, when chosen, its teacher's notes.
  const anyAnswers = hasRealAnswers(tasks);
  const keyUnits =
    teacher ? teacherUnits(items, numOf, opts)
    : opts.key || opts.notes || alone
      ? tasks
          .map((t, i) => {
            const answers = opts.key ? keyLines(t.answers, anyAnswers) : [];
            const scripts = opts.key ? (t.media ?? []).filter((id) => SOUNDS[id]?.script.length).map((id) => ({ ...SOUNDS[id], label: MEDIA_NO[id]?.label ?? '' })) : [];
            // The words to call or explain are only ever here, with the teacher's notes.
            const callWords = (opts.notes && !opts.learner) || alone ? teacherPieces(t).map((p) => `<div class="tcalls">${p.html}</div>`).join('') : '';
            if (!answers.length && !scripts.length && !callWords) return '';
            const sc = scripts.map((m) => `<div class="tscript"><span class="tnotes-h">${m.label ? `${m.label} · ` : ''}${m.video ? 'Video script' : 'Audioscript'} <i>${esc(m.title)}</i></span>${m.script.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`).join('');
            return `<div class="unit key"><div class="ex-head"><b class="ex-n">${numOf.get(t) ?? i + 1}</b><span class="ex-text">${esc(t.instructions?.trim() || t.title || t.activities?.map((c) => ACTIVITY_LABELS[c.kind]).join(', ') || '')}</span></div><div class="ex-body">${answers.map((a) => `<p>${a.label === '' ? '' : `<b class="qn">${esc(String(a.label ?? a.n))}</b>`}${esc(keyText(a))}</p>`).join('')}${sc}${callWords}</div></div>`;
          })
          .filter(Boolean)
      : [];

  // Every page: the class and lesson, who made it, and the note that the content is theirs and ELT Suite
  // is only the tool, small, as a footnote.
  // A Resource Hub activity is ours, not the work of the teacher who prints it, and its picture is the same for everyone.
  const made = opts.fromHub ? { by: 'Made with ELT Suite', note: '' } : credit(hubShare(tasks));
  const foot = `<footer class="foot"><span class="foot-l"><span>${esc([opts.className, title].filter(Boolean).join(' · '))}${letter ? ` ${versionSignHtml(letter)}` : ''} · ${esc(made.by)}</span>${made.note ? `<span class="foot-note">${esc(made.note)}</span>` : ''}</span><span class="pn"></span></footer>`;
  return `<template id="u-main${sfx}">${opts.lesson === false ? '' : units.join('')}</template>
<template id="worksheets${sfx}">${sheets.map((w) => worksheetSource(w, bandOf, { alone, only: cardsOnly && sheets.length === 1, name: !!opts.header, tile: closing ? '' : codeTile })).join('')}${alone || opts.lesson === false ? '' : halvesSource(tasks, numOf, band(title, '', undefined, 'B'))}</template>
<template id="u-key${sfx}">${keyUnits.join('')}</template>
<template id="band-main${sfx}">${bandOf(title)}</template>
<template id="band-key${sfx}">${teacher ? band(title, '', { chip: opts.notes ? 'Teacher’s notes' : 'Answers', line: opts.notes && keyUnits.some((u) => u.includes('tn-answers')) ? 'With the answers' : '', name: false }, letter) + glance(items, opts) : band(title + ' · Answer key', '', undefined, letter, false)}</template>
<template id="foot${sfx}">${foot}</template>`;
  };
  const templates = emojiHtml(parts.map((p) => part(p.title, p.items, p.sfx, p.letter, p.own)).join('\n'), opts.origin);

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(inWords(docTitle))}</title>${opts.clear ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=block">' : ''}
<style>
${sheetCss(opts)}
</style></head><body>
<div class="toolbar"><span id="status">Laying out the pages…</span><button onclick="window.print()">Print or save as PDF</button></div>
<div id="pages"></div>
${templates}
<script>
(function () {
  var ua = navigator.userAgent;
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var safari = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/.test(ua);
  if (ios || safari) document.documentElement.className += ' wk';
  if (!window.CSS || !CSS.supports('page', 'land')) document.documentElement.className += ' noland';
})();
(function () {
  var COLS = ${cols}, KEY_COLS = ${teacher ? teacherCols(opts) : cols};
  // One worksheet, or every version of it: each version's templates end in its own suffix.
  var PARTS = ${JSON.stringify(parts.map((p) => p.sfx))}, SFX = PARTS[0];
  function byId(id) { return document.getElementById(id + SFX); }
  var rootEl = document.getElementById('pages'), pagesEl = rootEl;
  // Dense: how each page's two columns share its width, and how close the lines are, worked out first.
  var DENSE = ${isDense(opts)}, TWO = ${isDense(opts) && cols === 2}, SHARES = ${JSON.stringify(SHARES)}, TIGHT = ${JSON.stringify(TIGHT)};
  var planPages = ${planPages.toString()};
  var planDense = ${planDense.toString()};
  var splits = [], pageNo = 0;
  function shareWidth(wrap) {
    var s = splits[pageNo - 1];
    if (TWO && s && COLS === 2) wrap.style.gridTemplateColumns = s === 1 ? '${WIDE_SHARE}fr ${(1 - WIDE_SHARE).toFixed(2)}fr' : '${(1 - WIDE_SHARE).toFixed(2)}fr ${WIDE_SHARE}fr';
  }
  function newPage(bandId) {
    var page = document.createElement('div');
    page.className = bandId === 'band-key' ? 'page key-page' : 'page';
    // The header band is on the first page of each part; the next ones start under a plain margin.
    var first = !pagesEl.querySelector(bandId === 'band-key' ? '.key-page' : '.page:not(.key-page)');
    if (!first) page.className += ' later';
    page.innerHTML = (first ? byId(bandId).innerHTML : '') + '<div class="cols"></div>' + byId('foot').innerHTML;
    var wrap = page.querySelector('.cols');
    pageNo++; shareWidth(wrap);
    var cols = [];
    for (var i = 0; i < COLS; i++) { var c = document.createElement('div'); c.className = 'col'; wrap.appendChild(c); cols.push(c); }
    pagesEl.appendChild(page);
    return cols;
  }
  var fitActivity = ${fitActivity.toString()};
  var foldColumns = ${foldColumns.toString()};
  var layoutWorksheets = ${layoutWorksheets.toString()};
  var numberLines = ${numberLines.toString()};
  // Every reading text with line numbers has a number of its own, so its parts on two pages count as one text.
  [].forEach.call(document.querySelectorAll('template'), function (t, i) { [].forEach.call(t.content.querySelectorAll('.ln-wrap'), function (w, k) { w.setAttribute('data-ln', i + '-' + k); }); });
  function numberTexts() {
    var texts = {};
    [].forEach.call(rootEl.querySelectorAll('.ln-wrap'), function (w) { var k = w.getAttribute('data-ln'); (texts[k] = texts[k] || []).push(w); });
    Object.keys(texts).forEach(function (k) { numberLines(texts[k]); });
  }
  var over = function (col) { return col.scrollHeight > col.clientHeight + 1; };
  // Move the last parts of el into restEl (an empty copy of it) until the column is no longer too
  // full, going inside the last part when it is too tall on its own. Pictures, tables and drawings
  // are never cut.
  var SOLID = 'svg, img, table, figure, .ws-snk, .cuew-card, .qr-block, .tl, .dgw, .dcut-wrap, .wordbox, .sbw-p, .ws-lines, .pa-piece, p, li${opts.lessonStyle === 'young' ? ', .ws-box, .ws-side' : ''}';
  // A phonemic chart in a line that is taller than a whole column: what stands after the chart goes on first, then the
  // chart itself if there is something before it. Only a chart taller than the column on its own is cut, between two of its rows.
  function cutChart(col, line, restEl) {
    var rest = line.cloneNode(false);
    while (over(col) && line.childNodes.length > 1) rest.insertBefore(line.lastChild, rest.firstChild);
    if (rest.childNodes.length) restEl.insertBefore(rest, restEl.firstChild);
    if (!over(col)) return true;
    var chart = line.querySelector('.ph-chart');
    if (!chart) return false;
    var more = line.cloneNode(true), left = chart.querySelectorAll('.ph-row').length, n = left;
    var tidy = function (c) { [].forEach.call(c.querySelectorAll('.ph-sec, .ph-top'), function (s) { if (!s.querySelector('.ph-row')) s.remove(); }); };
    while (over(col) && left > 1) { chart.querySelectorAll('.ph-row')[--left].remove(); tidy(chart); }
    if (left === n) return true;
    [].slice.call(more.querySelectorAll('.ph-row'), 0, left).forEach(function (r) { r.remove(); });
    tidy(more);
    restEl.insertBefore(more, restEl.firstChild);
    return true;
  }
  function cut(col, el, restEl) {
    ${opts.lessonStyle === 'young' ? `// Keep normal-sized blocks whole. Recurse only when a single block exceeds a page.
    while (over(col) && el.children.length > 1) {
      restEl.insertBefore(el.lastElementChild, restEl.firstChild);
    }
    if (!over(col)) return;` : ''}
    while (over(col) && el.children.length) {
      var last = el.lastElementChild;
      var solid = !last.children.length || last.matches(SOLID);
      ${opts.lessonStyle === 'young' ? `// A box that fits a page stays whole; taller boxes may split between paragraphs.
      if (last.matches('.ws-box') && last.getBoundingClientRect().height > col.clientHeight - 70) solid = false;` : ''}
      // Without it, would the column fit? If not, it goes on whole.
      el.removeChild(last);
      var fits = !over(col);
      el.appendChild(last);
      if (!fits && el.children.length > 1) { restEl.insertBefore(last, restEl.firstChild); continue; }
      if (el.children.length === 1 && last.matches('table') && last.rows.length > 1) {
        var tail = last.cloneNode(false), rows = tail.createTBody();
        while (over(col) && last.rows.length > 1) rows.insertBefore(last.rows[last.rows.length - 1], rows.firstChild);
        if (rows.children.length) restEl.insertBefore(tail, restEl.firstChild);
        return;
      }
      if (el.children.length === 1 && last.matches('p, li') && last.querySelector('.ph-chart') && cutChart(col, last, restEl)) return;
      if (el.children.length === 1 && last.matches('p, li') && !last.querySelector('.ph-chart') && last.textContent.length > 1) {
        // Keep the inline formatting on both sides of the printed page break.
        var walker = document.createTreeWalker(last, NodeFilter.SHOW_TEXT);
        var nodes = [], length = 0, node;
        while ((node = walker.nextNode())) { nodes.push(node); length += node.length; }
        function suffix(at) {
          var range = document.createRange(), offset = at;
          for (var j = 0; j < nodes.length; j++) {
            if (offset <= nodes[j].length) { range.setStart(nodes[j], offset); break; }
            offset -= nodes[j].length;
          }
          range.setEnd(last, last.childNodes.length);
          return range;
        }
        var lo = 1, hi = length - 1;
        while (lo < hi) {
          var mid = Math.ceil((lo + hi) / 2);
          var probe = last.cloneNode(true);
          var range = suffix(mid);
          range.deleteContents();
          var tooTall = over(col);
          el.replaceChild(probe, last); last = probe;
          walker = document.createTreeWalker(last, NodeFilter.SHOW_TEXT); nodes = [];
          while ((node = walker.nextNode())) nodes.push(node);
          if (tooTall) hi = mid - 1; else lo = mid;
        }
        var continuation = last.cloneNode(false);
        continuation.appendChild(suffix(lo).extractContents());
        restEl.insertBefore(continuation, restEl.firstChild);
        return;
      }
      if (solid) { if (el.children.length > 1) { restEl.insertBefore(last, restEl.firstChild); continue; } return; }
      // It fits partly: the rest of it goes on, in a copy of it.
      var part = last.cloneNode(false);
      restEl.insertBefore(part, restEl.firstChild);
      cut(col, last, part);
      // What is left of it is still too tall (a list of answers that can't be cut): it goes on whole.
      if (over(col) && el.children.length > 1) {
        while (part.firstChild) last.appendChild(part.firstChild);
        restEl.removeChild(part);
        restEl.insertBefore(last, restEl.firstChild);
        continue;
      }
      if (!part.children.length) restEl.removeChild(part);
      return;
    }
    // A question in a form goes with its place to answer, never alone at the foot of the page.
    var asked = el.lastElementChild;
    if (asked && asked.matches('.fi-q') && el.children.length > 1 && restEl.firstChild) restEl.insertBefore(asked, restEl.firstChild);
  }
  // A column that ends early (before a break, or because the next exercise didn't fit): up to
  // SHARE mm left at the bottom is shared out between the exercises and headings in it, each gap
  // growing by GROW mm at most, so the column ends level. More than that stays at the bottom.
  // Nothing inside an exercise moves. The Paper view in the lesson editor does the same (SheetView.tsx).
  var MM = 96 / 25.4, SHARE = ${SHARE_OUT_MM} * MM, GROW = ${SHARE_GAP_MM} * MM, PART = ${PART_PAGE_MM} * MM;
  function shareOut(col) {
    var kids = Array.prototype.slice.call(col.children).filter(function (k) { return k.classList.contains('unit'); });
    if (kids.length < 2) return;
    var blank = col.getBoundingClientRect().bottom - kids[kids.length - 1].getBoundingClientRect().bottom;
    if (blank <= 0.5 || blank > SHARE) return;
    var gaps = [];
    for (var k = 1; k < kids.length; k++) if (!kids[k - 1].classList.contains('section') && !kids[k].classList.contains('tn-more')) gaps.push(kids[k]);
    if (!gaps.length) return;
    var each = Math.min(GROW, blank / gaps.length);
    gaps.forEach(function (g) { g.style.marginTop = each + 'px'; });
  }
  // What closes the lesson, after its last task.
  var CLOSING = '.code-end, .ws-credit';
  // The tasks at every width they may have, on a page that is taken away again (densePlan.ts).
  function planFor(units, bandId) {
    var firstCols = newPage(bandId), first = firstCols[0].clientHeight, full = firstCols[0].parentElement.clientWidth;
    var look = getComputedStyle(firstCols[0].parentElement), gap = parseFloat(look.columnGap) || 0;
    full -= parseFloat(look.paddingLeft) + parseFloat(look.paddingRight);
    var later = newPage(bandId)[0].clientHeight, page = pagesEl.lastElementChild, wrap = page.querySelector('.cols'), two = full - gap;
    page.style.height = 'auto'; page.style.overflow = 'visible'; wrap.style.display = 'block'; wrap.style.height = 'auto';
    function measure(tight) {
      var out = [];
      wrap.innerHTML = '';
      var widths = TWO ? SHARES.map(function (s) { return two * s; }).concat(full) : [full, full, full, full];
      var all = widths.map(function (w, n) {
        if (!TWO && n) return null;
        var col = document.createElement('div'); col.className = 'col'; col.style.width = w + 'px'; col.style.height = 'auto'; wrap.appendChild(col);
        return units.map(function (u) { var c = u.cloneNode(true); if (tight) c.classList.add('t' + tight); col.appendChild(c); return c; });
      });
      units.forEach(function (u, i) {
        var solid = !!u.querySelector('.pa-piece') && !u.hasAttribute('data-flow'), force = u.classList.contains('ws-force');
        var pad = 0, cut = 0;
        var h = widths.map(function (w, n) {
          var c = (all[n] || all[0])[i];
          if (n && !TWO) return 0;
          fitActivity(c, null);
          var r = c.getBoundingClientRect(), p = parseFloat(getComputedStyle(c).paddingBottom) || 0;
          if (!n) { pad = p; var pb = c.querySelector('.ex-body > .ws-pb'); if (pb) cut = (pb.getBoundingClientRect().top - r.top) / Math.max(1, r.height); }
          if ((n === 1 || n === 2) && c.scrollWidth > c.clientWidth + 1 && all[0][i].scrollWidth <= all[0][i].clientWidth + 1) return Infinity;
          return solid ? Math.min(r.height - p, later) : r.height - p;
        });
        if (!TWO) h = [h[0], h[0], h[0], h[0]];
        // The last one on the measuring page has no space after it.
        if (i === units.length - 1 && i) pad = out.length ? out[out.length - 1].gap : 0;
        var head = u.classList.contains('section'), brk = u.getAttribute('data-break') || (force ? 'page' : null);
        var one = { h: h, gap: pad, head: head, wide: u.matches(CLOSING) && out.length ? out[out.length - 1].wide : TWO && u.getAttribute('data-wide') === '1', solid: solid, brk: brk };
        if (!cut) { out.push(one); return; }
        out.push({ h: h.map(function (x) { return x * cut; }), gap: pad, head: false, wide: one.wide, solid: solid, brk: brk }, { h: h.map(function (x) { return x * (1 - cut); }), gap: pad, head: false, wide: one.wide, solid: solid, brk: 'page' });
      });
      return out;
    }
    var plan = planDense(measure, { cols: TWO ? 2 : 1, first: first, later: later, part: PART }, planPages);
    firstCols[0].closest('.page').remove(); page.remove();
    return plan;
  }
  function flow(templateId, bandId) {
    var units = Array.prototype.slice.call(byId(templateId).content.children).map(function (n) { return n.cloneNode(true); });
    if (!units.length) return;
    splits = []; pageNo = 0;
    if (units.some(function (u) { return u.querySelector('.ws-two'); })) {
      // Two columns side by side need a page they fit on: measured on one that is taken away again.
      var c0 = newPage(bandId)[0], wrap0 = c0.parentElement, look0 = getComputedStyle(wrap0), room0 = c0.clientHeight;
      var full0 = wrap0.clientWidth - parseFloat(look0.paddingLeft) - parseFloat(look0.paddingRight);
      c0.style.width = full0 + 'px';
      units.forEach(function (u) { if (!u.querySelector('.ws-two')) return; c0.appendChild(u); foldColumns(u, room0); c0.removeChild(u); });
      c0.closest('.page').remove(); pageNo = 0;
    }
    if (DENSE && templateId === 'u-main') {
      var plan = planFor(units, bandId);
      splits = plan.splits; pageNo = 0;
      if (plan.tight) units.forEach(function (u) { u.classList.add('t' + plan.tight); });
    }
    var cols = newPage(bandId), ci = 0, wideNow = false, part = false, wasWide = false;
    // A wide task (a grid, a table, a maze) goes across the page, whatever the lesson's columns: under what
    // is on the page already if there is room for it there, else on a page of its own. What follows goes on in
    // columns under it. "part" says this is only a part of a page: a task that doesn't fit moves to the next page
    // and is never split or made smaller for it. The Paper view does the same (SheetView.tsx).
    function setWide(on) {
      if (on === wideNow) return;
      var wrap = cols[0].parentElement;
      if (cols.some(function (c) { return c.children.length; })) {
        // The page goes on under them, so the last task of each column keeps its space.
        var ends = cols.map(function (c) { return c.lastElementChild; }).filter(Boolean);
        ends.forEach(function (e) { e.classList.add('goes-on'); });
        var top = cols[0].getBoundingClientRect().top;
        var tall = Math.max.apply(null, cols.map(function (c) { return c.lastElementChild ? c.lastElementChild.getBoundingClientRect().bottom - top : 0; }));
        if (cols[0].clientHeight - tall < PART) { ends.forEach(function (e) { e.classList.remove('goes-on'); }); nextPage(); }
        else {
          wrap.style.flex = '0 0 auto';
          wrap.style.height = tall + (top - wrap.getBoundingClientRect().top) + 'px';
          var under = wrap.cloneNode(false);
          under.removeAttribute('style');
          under.style.paddingTop = '0';
          shareWidth(under);
          wrap.after(under);
          cols = [];
          for (var n = 0; n < COLS; n++) { var c = document.createElement('div'); c.className = 'col'; under.appendChild(c); cols.push(c); }
          ci = 0; part = true;
        }
      }
      wideNow = on;
      if (!on) return;
      cols[0].parentElement.style.gridTemplateColumns = '1fr';
      while (cols.length > 1) cols.pop().remove();
    }
    function isWide(u) { return COLS > 1 && !!u && u.getAttribute('data-wide') === '1'; }
    function nextCol() { shareOut(cols[ci]); ci++; if (ci >= cols.length) { cols = newPage(bandId); ci = 0; wideNow = part = false; } }
    function nextPage() { shareOut(cols[ci]); cols = newPage(bandId); ci = 0; wideNow = part = false; }
    // An activity in one part is made to fit its page. One in several parts goes on to the next, between them.
    function fitUnit(u, fits) { fitActivity(u, u.hasAttribute('data-flow') ? null : fits); }
    function hasOther(col, u) { for (var k = 0; k < col.children.length; k++) { var c = col.children[k]; if (c !== u && !c.classList.contains('section')) return true; } return false; }
    for (var i = 0; i < units.length; i++) {
      var u = units[i], col = cols[ci];
      // A paper break (set in the Paper view): this exercise, or the heading before it, starts in the
      // next column or on a new page. With one column, a column break starts a new page.
      var br = u.getAttribute('data-break');
      if (br) {
        u.removeAttribute('data-break');
        if (br === 'page' || cols.length === 1) { if (cols.some(function (c) { return c.children.length; })) nextPage(); }
        else if (col.children.length) nextCol();
        col = cols[ci];
      }
      if (!u.classList.contains('ws-force')) {
        // The QR code and the picture credits are as wide as the task above them: they never need new columns, or a page, of their own.
        if (!u.matches(CLOSING)) wasWide = isWide(u) || (u.classList.contains('section') && isWide(units[i + 1]));
        setWide(wasWide);
        col = cols[ci];
      }
      // A page break in a task: what comes before it ends the page; the rest starts a new one.
      if (u.classList.contains('ws-force')) { nextPage(); continue; }
      var pbBody = u.querySelector('.ex-body'), pb = pbBody && pbBody.querySelector(':scope > .ws-pb');
      if (pb) {
        var kids = Array.prototype.slice.call(pbBody.children), at = kids.indexOf(pb);
        var after = u.cloneNode(true), afterBody = after.querySelector('.ex-body');
        Array.prototype.slice.call(afterBody.children).slice(0, at + 1).forEach(function (k) { afterBody.removeChild(k); });
        var head2 = after.querySelector('.ex-head');
        if (head2) head2.style.visibility = 'hidden';
        kids.slice(at).forEach(function (k) { pbBody.removeChild(k); });
        var force = document.createElement('div'); force.className = 'ws-force';
        units.splice(i + 1, 0, force, after);
      }
      if (u.classList.contains('section') && units[i + 1]) {
        // a section heading always stays with the exercise after it
        col.appendChild(u); col.appendChild(units[i + 1]);
        fitUnit(units[i + 1], part || hasOther(col, units[i + 1]) ? null : function () { return !over(col); });
        if (!over(col)) { i++; continue; }
        col.removeChild(units[i + 1]);
        if (part && !hasOther(col, u)) { col.removeChild(u); nextPage(); i--; continue; }
        if (hasOther(col, u)) { col.removeChild(u); nextCol(); i--; continue; }
        continue; // empty column: the next exercise is split under the heading
      }
      col.appendChild(u);
      fitUnit(u, part || hasOther(col, u) ? null : function () { return !over(col); });
      if (!over(col)) continue;
      if (part && !hasOther(col, u)) { col.removeChild(u); nextPage(); i--; continue; }
      if (hasOther(col, u)) { col.removeChild(u); nextCol(); i--; continue; }
      // taller than a whole column: split it between its blocks, and inside a block (a text box,
      // a list, a dialogue) that is itself taller than the column
      var body = u.querySelector('.ex-body');
      if (!body || !body.children.length) { nextCol(); continue; }
      var rest = u.cloneNode(true), restBody = rest.querySelector('.ex-body');
      restBody.innerHTML = '';
      var mark = u.querySelector('.ex-mark');
      if (mark) u.removeChild(mark);
      cut(col, body, restBody);
      if (!restBody.children.length) { nextCol(); continue; }
      var n = rest.querySelector('.ex-n'); if (n) {
        ${opts.lessonStyle === 'young' ? `var label = rest.querySelector('.ex-text');
        if (label && !label.querySelector('.ex-cont')) { var continued = document.createElement('small'); continued.className = 'ex-cont'; continued.textContent = ' (continued)'; label.appendChild(continued); }` : `n.textContent = n.textContent.replace(/ ?\\(cont\\.\\)$/, '') + ' (cont.)';`}
      }
      units.splice(i + 1, 0, rest);
      nextCol();
    }
  }
  // The last of the teacher's pages: what is left goes evenly into its columns, not all in the first.
  function evenOut(page) {
    var cols = page ? page.querySelectorAll('.col') : [];
    if (cols.length !== 2) return;
    var a = cols[0], b = cols[1], tall = function (c) { var last = c.lastElementChild; return last ? last.getBoundingClientRect().bottom - c.getBoundingClientRect().top : 0; };
    [a, b].forEach(function (c) { Array.prototype.forEach.call(c.children, function (k) { k.style.marginTop = ''; }); });
    while (a.children.length > 1) {
      var before = Math.max(tall(a), tall(b)), last = a.lastElementChild;
      b.insertBefore(last, b.firstChild);
      if (Math.max(tall(a), tall(b)) >= before || over(b)) { a.appendChild(last); break; }
    }
  }
  function layout(preparing) {
    rootEl.innerHTML = '';
    var total = { pages: 0, key: 0, sheets: 0 };
    for (var part = 0; part < PARTS.length; part++) {
    SFX = PARTS[part];
    // Each version has its own pages, so it starts on a new page and is numbered on its own.
    if (PARTS.length > 1) { pagesEl = document.createElement('div'); pagesEl.className = 'ws-part'; pagesEl.setAttribute('data-version', SFX.slice(1)); rootEl.appendChild(pagesEl); }
    // The lesson, then the worksheets it uses, in order, then the teacher's pages.
    flow('u-main', 'band-main');
    layoutWorksheets(Array.prototype.slice.call(byId('worksheets').content.children), pagesEl, byId('foot').innerHTML, fitActivity, [pagesEl], pagesEl.querySelectorAll('.page').length);
    var lessonCols = COLS; COLS = KEY_COLS;
    flow('u-key', 'band-key');
    COLS = lessonCols;
    ${teacher ? 'evenOut(Array.prototype.slice.call(pagesEl.querySelectorAll(\'.key-page\')).pop());' : ''}
    // A final split may advance to an unused column. Do not print an empty trailing sheet.
    Array.prototype.slice.call(pagesEl.querySelectorAll('.page:not(.ws-sheet)')).forEach(function (page) {
      if (!page.querySelector('.unit')) page.remove();
    });
    if (!preparing) { ${worksheetMeasurementScript(opts.fitReportId)} }
    // The lesson and the teacher's pages are numbered separately; each worksheet says its own number.
    var numbered = pagesEl.querySelectorAll('.page:not(.ws-sheet):not(.key-page)');
    for (var p = 0; p < numbered.length; p++) numbered[p].querySelector('.pn').textContent = (p + 1) + ' / ' + numbered.length;
    var keyPages = pagesEl.querySelectorAll('.key-page');
    for (var kp = 0; kp < keyPages.length; kp++) keyPages[kp].querySelector('.pn').textContent = ${JSON.stringify(opts.learner ? 'Key ' : 'Teacher ')} + (kp + 1) + ' / ' + keyPages.length;
    total.pages += numbered.length; total.key += keyPages.length; total.sheets += pagesEl.querySelectorAll('.ws-sheet').length;
    }
    pagesEl = rootEl;
    document.getElementById('status').textContent = (PARTS.length > 1 ? PARTS.length + ' versions · ' : '') + [
      total.pages ? total.pages + (total.pages === 1 ? ' page' : ' pages') : '',
      total.sheets ? total.sheets + (total.sheets === 1 ? ' worksheet page' : ' worksheet pages') : '',
      total.key ? total.key + ${JSON.stringify(opts.learner ? ' for the answer key' : ' for the teacher')} : ''].filter(Boolean).join(' + ');
    // The first pass starts image loading. Its pages are replaced once images and fonts are ready,
    // so PDF capture must wait for the final pass for every lesson style.
    if (preparing) return;
    numberTexts();
    // One page of them (onlyPage): laid out with the rest, so it is the page the preview showed.
    if (window.__onlyPage) Array.prototype.slice.call(rootEl.querySelectorAll('.page')).forEach(function (page, i) { if (i + 1 !== window.__onlyPage) page.remove(); });
    window.__laidOut = true;
    if (window.__autoPrint) setTimeout(function () { window.print(); }, 120);
  }
  // Lay out only once our fonts have loaded, so the measurements match what is printed.
  var done = false;
  var go = function () { if (!done) { done = true;
    // Templates are inert: images start loading only once the first layout puts them on pages.
    // Wait for their intrinsic sizes and any newly used fonts, then measure the final pages.
    layout(true);
    Promise.all(Array.prototype.slice.call(pagesEl.querySelectorAll('img')).map(function (img) {
      if (img.decode) return img.decode().catch(function () {});
      if (img.complete) return Promise.resolve();
      return new Promise(function (resolve) { img.onload = resolve; img.onerror = resolve; });
    })).then(function () { return document.fonts ? document.fonts.ready : null; }).then(function () { layout(); }, function () { layout(); });
  } };
  // The headline letters a reading look uses (src/editor/reading-styles.css), and only those.
  function readingFonts() {
    var out = {};
    [].forEach.call(document.querySelectorAll('.tbox.bx, .tbox.bx *'), function (el) { var s = getComputedStyle(el); out[s.fontStyle + ' ' + s.fontWeight + ' 10pt ' + s.fontFamily] = 1; });
    return Object.keys(out);
  }
  if (document.fonts && document.fonts.load) {
    Promise.all(['400 10pt Fraunces', '600 10pt Fraunces', 'italic 400 10pt Fraunces', '400 10pt Karla', '700 10pt Karla', '800 10pt Karla'${opts.lessonStyle === 'exam' ? ", '400 10pt Exam Sans', '700 10pt Exam Sans', 'italic 400 10pt Exam Sans', 'italic 700 10pt Exam Sans'" : ''}${opts.lessonStyle === 'young' ? ", '400 10pt Playpen Sans', '700 10pt Playpen Sans', '400 10pt Kalam', '400 10pt Lesson IPA'" : ''}].concat(readingFonts()).map(function (f) { return document.fonts.load(f); }))
      .then(function () { return document.fonts.ready; })
      .then(go, go);
    setTimeout(go, 4000); // never wait for ever
  } else setTimeout(go, 400);
  window.__relayout = layout;
})();
</script>
</body></html>`;
}

// The screen's text box styles, taken from the app's own style sheet (top-level rules only).
function rulesFor(css: string, keep: (sel: string) => boolean) {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  let sel = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      if (depth === 0) sel = css.slice(start, i).trim();
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        if (!sel.startsWith('@') && !sel.includes('data-theme') && !sel.includes('-node') && keep(sel)) out.push(css.slice(start, i + 1).trim());
        start = i + 1;
      }
    } else if (depth === 0 && ch === ';') start = i + 1;
  }
  return out.join('\n');
}
const BOX_CSS = `:root { --ink: #262420; --muted: #66615b; --soft: #868686; --faint: #9c9c9c; --hair: rgba(38,36,32,.12); --hair-strong: rgba(51,48,44,.2); --surface: #f4f4f3; --paper: #fff; --paper-soft: #fafaf8; --serif: Fraunces, Georgia, serif; --sans: Karla, Arial, sans-serif; }
.ws-box { break-inside: avoid; margin: calc(1.5mm * var(--dn-space, 1)) 0 calc(3mm * var(--dn-space, 1)); font-size: 10pt; } .ws-box .tbox { margin: 0; font-size: 10.5pt; line-height: 1.5; } .ws-box .tbox-body p { margin: 0 0 .8mm; } .ws-box .tbox { padding-top: calc(2.6mm * var(--dn-space, 1)); padding-bottom: calc(2.8mm * var(--dn-space, 1)); } .ws-box .tbox-body > :last-child { margin-bottom: 0; }
.ws-box .tbox { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${rulesFor(appCss, (s) => /\.tbox|paper-wrap|\.ln-/.test(s))}
.ws-box .ln-wrap { padding-left: 8mm; } .ws-box .ln-gutter { width: 5mm; } .ws-box .ln-gutter span { font-size: 8pt; }
.ph-card .ph-card-play { display: none; } /* nothing to press on paper */
.ws-box .tbox.s-info .tbox-body { font-size: 10.5pt; line-height: 1.5; }
.ws-box .tbox.s-exam, .ws-box .tbox.s-exam .tbox-body { font-family: var(--sans); font-size: 10.2pt; line-height: 1.4; } .ws-box .tbox.s-exam .tbox-title { font-size: 10.2pt; }
.ws-box .tbox.s-speech { --step: 20mm; padding: 0; font-size: 10pt; } .ws-box .tbox.s-speech .bubble { padding: calc(1.4mm * var(--dn-space, 1)) 3.4mm calc(1.6mm * var(--dn-space, 1)); font-size: 10pt; line-height: 1.4; } .ws-box .tbox.s-speech.side-right { padding-left: var(--step); } .ws-box .tbox.s-speech .speaker { font-size: 8pt; } .ws-box:has(> .tbox.s-speech) { margin: 0 3mm calc(1.2mm * var(--dn-space, 1)) 0; }
.ws-box .tbox.s-message .bubble { font-family: var(--sans); font-size: 10pt; }
.ws-box .tbox.s-notebook { line-height: 1.65; } .ws-box .tbox.s-notebook .tbox-title { font-size: 1em; line-height: 1.65; }
.ws-box .paper-wrap { filter: drop-shadow(0 0 .6px rgba(51,48,44,.45)); } .ws-box .paper-wrap .tbox.s-paper { transform: none; }`;
// A photo in a reading look, read with the sheet's other pictures; one that couldn't be read leaves no gap.
const printedPhoto = (src: string) => MEDIA[src]?.data ?? (/^(media:|private-activity:|activity-picture:|comparison-picture:)/.test(src) ? '' : src);
function pieceHtml(p: BoxPiece, inner: string) {
  if (p.kind === 'quote') return `<div class="bx-quote">${inner}</div>`;
  const html = renderToStaticMarkup(createElement(BoxMedia.Provider, { value: { resolve: printedPhoto } }, createElement(ReadingPiece, { kind: p.kind, src: p.src, alt: p.alt, n: p.n, style: p.style, noTitle: p.noTitle, contact: p.contact, children: createElement('span', { 'data-ws-slot': '' }) })));
  return html.replace('<span data-ws-slot=""></span>', () => inner);
}
// Line numbers are put in by the sheet's script once it is laid out (lineNumbers.ts). Where the text stands on its
// own, with no script (Word, slides, a Collab document), a text has its paragraph letters instead.
let LINES = true;
function boxHtml(a: Record<string, unknown>, inner: string) {
  const attrs = { style: 'box', tone: 'grey', label: '', meta: '', side: 'left', symbol: '', numbering: 'none', ...a } as BoxAttrs;
  const reading = isReading(attrs.style);
  const html = renderToStaticMarkup(createElement(BoxMedia.Provider, { value: { resolve: printedPhoto } }, createElement(BoxFrame, { attrs: { ...attrs, numbering: attrs.numbering === 'lines' && !LINES ? 'paras' : attrs.numbering }, paper: true, counts: reading ? { items: (inner.match(/class="bx-part bx-item/g) ?? []).length, results: (inner.match(/class="bx-part bx-result/g) ?? []).length } : undefined, children: createElement('span', { 'data-ws-slot': '' }) })));
  return `<div class="ws-box${attrs.label.trim() === WORD_BOX ? ' is-words' : ''}">${html.replace('<span data-ws-slot=""></span>', () => inner)}</div>`;
}

/** The same pages, with only the one the preview showed left when they print. */
export const onlyPage = (html: string, page: number) => html.replace(/<head[^>]*>/i, (h) => `${h}<script>window.__onlyPage = ${Math.max(1, Math.floor(page))};</script>`);
