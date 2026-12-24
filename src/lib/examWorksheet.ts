import { EXAM_FACE, lessonFonts } from './lessonStyle';

// Exam Prep on paper, shared by the paged editor, print window and PDF capture, and the same as on screen
// (the end of src/lessons/themeLayers.css). Like a paper test: one column, a plain sans face (Exam Sans),
// ink text and ink lines, bold numbers, dotted answer lines.
// – A part opens with its label (“Part 2”, white on the class colour), the questions it covers in bold
//   (“Questions 1–6”), the instruction in italics with its limits in bold, and one ink line.
// – A reading text is open, between two ink lines, in the house serif; a long one runs in two columns.
// – What learners fill in or choose from is in a square ink box: a form, a list of headings, a cue card.
// The class colour, in its strong shade so white on it reads at 4.5:1, is only on labels, numbers, box
// titles and the page chip.
export function examSheetCss(origin = '') {
  const boxes = ':is(.s-info, .s-box, .s-email, .s-browser, .s-paper, .s-sticky)';
  const line = '.8pt solid #111';
  return `${lessonFonts(origin)}
:root { --ink: #111; --muted: #4a4a4a; }
.unit, .unit * { font-family: ${EXAM_FACE} !important; }
.page { color: var(--ink); }
/* The part line */
.section { padding: 1.4mm 0 4.6mm; }
.section h2 { color: var(--accent-strong); letter-spacing: .14em; }
.section h2::after { background: #111; height: .6pt; opacity: 1; }
.unit .ex-head { display: flex; flex-wrap: wrap; align-items: center; column-gap: 3mm; row-gap: 1.4mm; margin-bottom: 2.8mm; padding-bottom: 1.8mm; border-bottom: .6pt solid #111; }
.ex-n { min-width: 0; padding: .9mm 2.4mm .7mm; background: var(--accent-strong); color: #fff; font-weight: 800 !important; font-size: .92em !important; line-height: 1.2; letter-spacing: .1em; text-transform: uppercase; }
.ex-qs { font-weight: 700; font-style: normal; font-size: 1em; }
.ex-text { flex-basis: 100%; font-style: italic; font-weight: 400 !important; line-height: 1.5; }
.ex-text b, .ex-text strong { font-style: normal; font-weight: 700; }
/* A part without questions keeps its instruction on the same line, so the label never stands alone. */
.ex-head:not(:has(.ex-qs)) { align-items: baseline; }
.ex-head:not(:has(.ex-qs)) .ex-text { flex: 1 1 0; flex-basis: 0; min-width: 40%; }
.ex-head .subex-l { margin-right: -1.8mm; }
.subex-l, .subex-n, .sortcol-h { color: var(--accent-strong); font-weight: 800; }
/* Questions */
.ex-body { padding-left: 0; }
.ex-body :is(p, .li, .subex-b) { line-height: 1.6; }
.unit .sub { margin-top: 3.4mm; color: var(--ink); font-weight: 700; font-size: 1.06em; }
.unit .ex-body > .sub:first-child { margin-top: 0; }
.qn { min-width: 4.2mm; font-weight: 700 !important; }
.qn, .li.number .mk, .li.label .mk { color: var(--accent-strong) !important; }
.li.bullet .mk::before { color: var(--ink); }
/* Option letters are capitals, as on screen. */
.ml { color: var(--ink) !important; font-weight: 700 !important; text-transform: uppercase; }
.m-mine { text-transform: uppercase; }
/* Two or three options (True, False, Not given) stand in one row under the statement, in columns that
   line up from question to question; four or more, or ones too long for a row, stay in a list. */
.stack.in-row { display: grid; grid-template-columns: repeat(3, minmax(min(26mm, calc((100% - 12mm) / 3)), auto)); justify-content: start; column-gap: 6mm; }
.blank { border-bottom: .8pt dotted #111 !important; }
.opts { font-style: normal; }
/* Matching: what to choose from is a boxed list beside the questions. */
.unit .match { grid-template-columns: fit-content(56%) fit-content(56%); column-gap: 12mm; row-gap: 0; justify-content: start; }
.unit .match .m-l { padding: .7mm 0; }
.unit .match .m-r { box-sizing: border-box; min-height: 8mm; margin: 0; padding: 1.4mm 5mm 1mm 3.4mm; border: solid #111; border-width: 0 .8pt; }
.unit .match .m-r:nth-child(2) { border-top-width: .8pt; }
.unit .match .m-r:last-child { border-bottom-width: .8pt; }
/* Boxes */
.callout, .sortcol, .dgw-c, .k-cline .dgw-c, .unit .ws-box .tbox${boxes} { background: #fff !important; border: ${line} !important; border-radius: 0 !important; box-shadow: none !important; clip-path: none !important; transform: none !important; color: var(--ink); }
.unit .ws-box .paper-wrap { filter: none; }
.callout .c-label, .tbox-title { display: block; text-align: center; color: var(--accent-strong) !important; font-weight: 700 !important; font-size: 1.12em; text-transform: none; letter-spacing: 0; }
.callout .c-label, .unit .ws-box .tbox.s-info .tbox-title { text-align: left; text-transform: uppercase; letter-spacing: .1em; font-size: .8em; }
.unit .ws-box .tbox.s-info .tbox-rule { display: none; }
.dgw-t, .dgw-l { color: var(--ink); }
.wordbox span, .kw { border-color: #111; border-radius: 0; }
/* A form or a table: an ink box outside, thin grey lines inside. */
.unit table.grid:not(.tbl-set, .lines-none) { border: ${line}; }
.unit table.grid:not(.tbl-set) :is(td, th) { padding: 1.5mm 3mm; vertical-align: middle; }
.unit table.grid:not(.tbl-set) th { font-size: 1em; letter-spacing: 0; text-transform: none; color: var(--ink); border-bottom: ${line}; }
.unit table.grid:not(.tbl-set) td { border-bottom-color: #a9a49d; }
.unit table.grid:not(.tbl-set, .lines-none) tr:last-child > td { border-bottom: 0; }
.cuew-card { padding: 5mm 6mm; border: ${line}; border-radius: 0; }
.cuew:not(.two) .cuew-card { max-width: 128mm; }
.cuew-top { border-bottom-color: #a9a49d; }
.cuew-k { color: var(--accent-strong); }
.cuew-lead { font-weight: 700; }
.cuew-card li::marker { color: var(--ink); }
.cuew-card ul { margin-left: 5mm; }
.cuew-note { font-size: .88em; font-style: italic; }
/* A chart or map stands on the page without a frame. */
.unit .ws-fig, .unit .ws-fig img { border: 0; border-radius: 0; }
/* Reading texts: open, between two ink lines, in the house serif, like a newspaper. A long one has two
   columns, so its lines are short enough to read. */
.unit .ws-box .tbox.s-paper { padding: 3.4mm 0 2.4mm; border-width: .8pt 0 !important; }
.ex-body > .ws-box:first-child .tbox.s-paper { padding-top: 0; border-top-width: 0 !important; } /* the part line is over it already */
.unit .ws-box .tbox.s-paper .tbox-body, .unit .ws-box .tbox.s-paper .tbox-body * { font-family: Fraunces, Georgia, serif !important; }
.unit .ws-box .tbox.s-paper .tbox-body:has(> p:nth-of-type(4)) { columns: 2; column-gap: 8mm; }
.unit .ws-box .tbox.s-paper .tbox-body p { margin-bottom: 1.6mm; line-height: 1.5; orphans: 2; widows: 2; }
.unit .ws-box .tbox.s-paper .tbox-title { margin-bottom: 1.6mm; text-align: left; font-family: Fraunces, Georgia, serif !important; font-weight: 700 !important; font-size: 1.45em; color: var(--ink) !important; }
.unit .ws-box .tbox.bx.bx.bx { --bx-head: Fraunces, Georgia, serif; --bx-hw: 600; --bx-tt: none; }
.unit .ws-box .tbox.bx :is(.tbox-body, .tbox-body *, .bx-head, .bx-head *, .bx-head2, .bx-head2 *, .bx-intro, .bx-stand, .bx-paper, .bx-hand, .bx-meet-a, .bx-verdict-t, .bx-lines, textarea.box-input):not(.bx-note, .bx-note *, .bx-price, .bx-price *, .bx-strips, .bx-strips *, input, select, .q-num, .bank-word, .drop-slot, .letter) { font-family: Fraunces, Georgia, serif !important; }
.qr-kind { color: var(--accent-strong); }
.mb-max, .total .mb-max, .pn { background: var(--accent-strong) !important; }
.markbox, .total > span:first-child { border-color: var(--accent-strong); }
.pn { border-radius: 0; }
`;
}
