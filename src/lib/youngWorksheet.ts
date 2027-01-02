import { lessonFonts } from './lessonStyle';
import type { Block } from './worksheet';

// “Draw and write”: the writing goes beside the drawing, not under it. Only when everything after the drawing is
// sentences and lines, and only with one column on the page. Half the width needs more lines for the same words.
export function drawBeside(blocks: Block[], html: (b: Block, i: number) => string, cols: number): string {
  const at = blocks.findIndex((b) => b.kind === 'draw'), after = blocks.slice(at + 1);
  // Only a few short lines: a question with its options listed, or a long text, needs the whole page and can go on to the next.
  const short = (b: Block) => b.kind === 'lines' || (b.kind === 'p' && !b.runs.some((r) => 'stack' in r));
  const words = after.reduce((n, b) => n + (b.kind === 'p' ? b.runs.reduce((m, r) => m + ('t' in r && typeof r.t === 'string' ? r.t.length : 0), 0) : 0), 0);
  if (cols > 1 || at < 0 || !after.length || after.length > 8 || words > 500 || !after.every(short)) return blocks.map(html).join('');
  const write = after.map((b, k) => html(b.kind === 'lines' && !b.text ? { ...b, count: Math.min(8, Math.ceil(b.count * 1.6)) } : b, at + 1 + k)).join('');
  return `${blocks.slice(0, at).map(html).join('')}<div class="ws-side"><div class="ws-side-draw">${html(blocks[at], at)}</div><div class="ws-side-write">${write}</div></div>`;
}

/** A question's number stays on the same line as its gap. */
export const keepWithGap = (line: string) => line.replace(/(<b class="qn">[^<]*<\/b>)\s*(<span class="blank"[^>]*><\/span>)/g, '<span class="q-gap">$1$2</span>');

// Added after the Adult stylesheet only for Young learner exports and worksheet preview.
// Diagram, picture, pronunciation and authored run styles retain their existing rules.
export function youngSheetCss(origin = '') {
  return `${lessonFonts(origin)}
.ipa, .cols .ipa { font-family: 'Lesson IPA', 'Noto Sans', sans-serif !important; }
.unit { --serif: 'Playpen Sans', 'Atkinson Hyperlegible', Verdana, sans-serif; font-family: var(--serif); }
.page { --serif: 'Playpen Sans', 'Atkinson Hyperlegible', Verdana, sans-serif; --sans: Karla, sans-serif; font-family: var(--serif); }
.band { background: color-mix(in srgb, var(--accent) 12%, #fff); --band: color-mix(in srgb, var(--accent) 12%, #fff); }
.ex-text { min-width: 0; }
.ex-cont { font: 600 8pt/1.3 Karla, sans-serif; color: #6f6a64; white-space: nowrap; }
.ex-head .subex-l { margin-right: -1.6mm; }
.col { display: flow-root; }
.callout { background: var(--tint); border-color: var(--accent); }
.unit .ws-box .tbox.bx.bx.bx { --bx-head: var(--serif); --bx-hw: 700; --bx-tt: none; }
.unit .ws-box .tbox.bx.bx.bx.ty-hand { --bx-head: Kalam, var(--serif); }
.unit .ws-box .tbox.bx .bx-cut { font-family: var(--serif); }
.unit .ws-box .tbox.bx :is(.bx-head, .bx-head2, .bx-paper, .bx-meet-a) { font-family: var(--serif); font-weight: 700; text-transform: none; }
.unit .ws-box .tbox.bx .bx-meet-a { font-style: normal; } .unit .ws-box .tbox.bx .bx-hand { font-family: Kalam, var(--serif); }
.unit .ws-box .tbox.bx.s-ads .bx-title { font-family: var(--serif); font-weight: 700; font-style: normal; text-transform: none; }
.pn { border-radius: 2mm 0 0 0; }
.kicker { border-bottom: 1pt solid var(--accent); padding-bottom: 1mm; }
/* The page, laid out as on screen (the end of src/lessons/youngLesson.css). The lesson opens with its title
   on a plate that comes in from the page's edge. A task is a number disc, a small picture of what to do and
   a few bold words: no box and no rule, white space keeps tasks apart. Frames belong to the content.
   A speaker's name, and what a box is for, is a label on the frame's own line. Outlines, so it prints lightly;
   only small things are solid (discs, labels, the title plate, a table's head row). */
.band:not(.ws-band) .band-title { min-width: 0; margin-left: calc(-1 * var(--side)); }
.band:not(.ws-band) .band-title h1 { width: fit-content; max-width: 100%; padding: 1.8mm 8mm 2mm var(--side); border-radius: 0 6mm 6mm 0; background: var(--accent-strong); color: #fff; overflow-wrap: anywhere; }
.band .collection-name, .band .wsh-time { margin-left: var(--side); }
.unit.task { padding-bottom: 8mm; }
.ex-head { align-items: center; gap: 3mm; margin-bottom: 3mm; font: 800 14pt/1.25 Karla, sans-serif; }
.ex-n { display: inline-grid; place-items: center; flex: none; width: 8mm; height: 8mm; min-width: 8mm; border-radius: 50%; background: var(--accent-strong); color: #fff; font: 800 12pt/1 Karla, sans-serif; }
.ex-task-icon { --yl-sky: #8ccbef; --yl-sky-ink: #2f7fb5; --yl-leaf: #9fd6ab; --yl-leaf-ink: #2f8a55; --yl-sun: #f6c34f; --yl-rose: #f4aab0; --yl-lilac: #c3b2ef; --yl-art-paper: #fff; display: inline-grid; place-items: center; width: 8mm; height: 8mm; margin: 0 2mm 0 0; vertical-align: middle; color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ex-task-icon + .ex-task-icon { margin-left: -1mm; }
.ex-task-icon svg { display: block; width: 8mm; height: 8mm; }
.ex-body { padding-left: 11mm; }
.unit .ex-body { font-size: 12pt; }
.line { height: 9mm; }
.blank { min-width: 22mm; }
/* A new part of the lesson: a smaller plate, with room above it, so it never sits under the task before. */
.section { padding: 4mm 0 4mm; }
.section h2 { display: inline-block; padding: 1.2mm 6mm 1.4mm 4mm; border-radius: 0 4mm 4mm 0; background: var(--accent-strong); color: #fff !important; letter-spacing: .04em; }
.section h2::after { display: none; }
/* Pictures: a frame round each one, its words and the answer under it. */
.ppw { gap: calc(5mm * var(--dn-space, 1)) min(6mm, 4%); margin: calc(1mm * var(--dn-space, 1)) 0 calc(2mm * var(--dn-space, 1)); }
.ppw-p, .ppw-body, .ppw-body > p { min-width: 0; }
.ppw-p:has(.ws-picture) { padding: 0; border: 0; border-radius: 0; }
.ppw-body { gap: calc(1.6mm * var(--dn-space, 1)); }
.ppw-body > p:has(> .ws-picture) { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-height: 24mm; padding: 2mm; border: 1.1pt solid var(--accent); border-radius: 4mm; }
.ppw-body .ws-picture:not([style]).pic-s { width: min(38mm, 100%); }
.ppw-body .ws-picture { max-width: 100%; margin: 0; }
.ppw-body > p:not(:has(> .ws-picture)) { padding: 0 1mm; line-height: 1.7; }
.ppw .blank { min-width: min(18mm, 40%); }
.ppw-badge, .ppw-you { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }
/* Short answers go across the page; a long one takes a line of its own. */
.stack { display: flex; flex-wrap: wrap; gap: calc(1mm * var(--dn-space, 1)) 6mm; margin-top: calc(1mm * var(--dn-space, 1)); margin-bottom: calc(2.4mm * var(--dn-space, 1)); }
.stack > span { flex: 0 1 auto; min-width: 29%; }
.unit .match { grid-template-columns: 1fr 1fr; column-gap: 14mm; row-gap: calc(2mm * var(--dn-space, 1)); }
/* Remember and Watch out: white, with the label on the frame's line. */
.callout:has(> .c-label) { position: relative; margin-top: 4.4mm; padding: 5mm 5mm 3mm; border: 1.2pt solid var(--accent) !important; border-radius: 4mm; background: #fff; }
.callout > .c-label { position: absolute; top: -3.2mm; left: 4mm; display: inline-flex; align-items: center; gap: 1.6mm; height: 6.2mm; margin: 0; padding: 0 3.4mm; border-radius: 99px; background: var(--accent-strong); color: #fff !important; font: 800 10pt/1 Karla, sans-serif; text-transform: none; letter-spacing: 0; box-shadow: 0 0 0 .7mm #fff; }
.callout.names { border: 1pt solid var(--accent); border-radius: 4mm; background: #fff; }
/* Tables: the whole width, a solid head row, rows high enough to write in. */
/* A crossword’s grid and a calendar keep their own lines. A first row with a drawing or a grid in it isn’t a heading. */
.unit table:not(.tbl-set, .puzzle, .cal-p *) { width: 100%; border-collapse: separate; border-spacing: 0; border: 1.2pt solid var(--accent-strong); border-radius: 3mm; overflow: hidden; }
.unit table:not(.tbl-set, .puzzle, .cal-p *) > * > tr > :is(td, th) { padding: calc(2mm * var(--dn-space, 1)) calc(3mm * var(--dn-side, 1)); border: 0; border-top: .7pt solid var(--tint-line); background: #fff; font: 400 12pt/1.4 var(--serif); }
.unit table:not(.tbl-set, .puzzle, .cal-p *) > * > tr > :is(td, th) + :is(td, th) { border-left: .7pt solid var(--tint-line); }
.unit table:not(.tbl-set, .puzzle, .cal-p *) > * > tr > th { font-weight: 700; }
.unit table:not(.tbl-set, .puzzle, .cal-p *) > * > tr:first-child:not(:has(table, svg)) > :is(td, th) { border-top: 0; border-bottom: 0; background: var(--accent-strong); color: #fff; font: 800 11pt/1.4 Karla, sans-serif; }
.col .unit table:not(.tbl-set, .puzzle, .cal-p *) > * > tr:first-child:not(:has(table, svg)) > :is(td, th) { font-size: 9.5pt; letter-spacing: 0; }
/* An answer that is only an emoji is a picture. */
.pic-w { font-size: 2.3em; line-height: 1.1; vertical-align: -.14em; }
.match .pic-w { line-height: 1; } .match :is(.m-l, .m-r):has(.pic-w), .match .m-l:has(.pic-w) + .m-r { align-items: center; }
/* A place to draw, with the writing beside it. */
.draw-box { height: 58mm; border: 1.2pt solid var(--accent); border-radius: 4mm; }
.q-gap { white-space: nowrap; }
.ws-side { display: grid; grid-template-columns: 1fr 1fr; column-gap: 8mm; align-items: stretch; }
.ws-side-draw { display: flex; flex-direction: column; } .ws-side-draw .draw-box { flex: 1; height: auto; min-height: 58mm; }
.ws-side-write > p { line-height: 2; }
/* Boxes and activities are the same in every lesson style (one-look, src/editor/TextBox.tsx). */
.unit .tbox.s-speech .bubble { padding: calc(2mm * var(--dn-space, 1)) calc(4.5mm * var(--dn-side, 1)); border-radius: 4.5mm; border-top-right-radius: 0; font-size: 12pt; }
.unit .tbox.s-speech.side-right .bubble { border-radius: 4.5mm; border-top-left-radius: 0; }
.unit :is(.one-look, .pa-piece) { --serif: Fraunces, Georgia, serif; font-family: var(--serif); }
.unit .pa-piece { font-size: 10.2pt; }
/* What a child reads or holds has the children's letters: the words of a word box, which worksheet to take, a song's name by its code, and the cards to cut out. */
.unit .ws-box.is-words .one-look, .unit :is(.cut-card, .cut-title, .cut-body, .pa-fish-main) { --serif: 'Playpen Sans', 'Atkinson Hyperlegible', Verdana, sans-serif; font-family: var(--serif); }
.unit .pa-fish-main { font-size: calc(12.6pt * var(--pa-fs, 1)); }
.unit :is(.ws-ref, .qr-text strong, .qr-plain strong, .ce-t ul) { font-family: var(--serif); }
/* Labels and marks with white words use the class colour's strong shade (4.5:1 or more). */
.mb-max, .total .mb-max, .pn { background: var(--accent-strong) !important; }
/* The example's answer, written in by hand in the class colour. */
.ex-ans { font: 400 1.12em/1.05 Kalam, cursive; vertical-align: baseline; font-style: normal; color: var(--accent-strong); border-bottom-color: var(--ink); padding: 0 2mm; }
/* A test: the score box on the right of each activity, “…… / 4”. */
.unit.task:has(> .ex-mark) { position: relative; }
.unit.task:has(> .ex-mark) > .ex-head { padding-right: 18mm; }
.ex-mark { position: absolute; top: 1.6mm; right: 0; margin-top: 0; }
.markbox { border: 0; height: auto; align-items: baseline; gap: 1mm; font: 700 11pt Karla, sans-serif; color: var(--muted); }
.markbox .mb-blank { width: auto; background: none; }
.markbox .mb-blank::before { content: '……'; }
.markbox .mb-max { min-width: 0; background: none !important; color: var(--muted); font: 700 11pt Karla, sans-serif; }
.markbox .mb-max::before { content: '/ '; }
`;
}
