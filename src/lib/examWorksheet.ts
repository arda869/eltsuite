import { EXAM_FACE, lessonFonts } from './lessonStyle';

// Exam Prep on paper, shared by the paged editor, print window and PDF capture. Like an exam paper:
// one column, a plain sans face (Exam Sans), black text, bold numbers, dotted answer lines, boxed notes
// with a centred title, and the class colour kept for the exercise number, its rule and the page chip.
// Each exercise heading says which questions it covers (“Questions 1–6”) and the instruction is in italics.
export function examSheetCss(origin = '') {
  return `${lessonFonts(origin)}
:root { --ink: #111; --muted: #4a4a4a; }
.unit, .unit * { font-family: ${EXAM_FACE} !important; }
.page { color: var(--ink); }
.section h2 { color: var(--accent-ink); letter-spacing: .14em; }
.section h2::after { background: var(--accent); opacity: .5; }
.ex-head { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 3.2mm; row-gap: 1mm; margin-bottom: 2.6mm; padding-bottom: 1.4mm; border-bottom: .7pt solid var(--accent); }
.ex-n { min-width: 0; color: var(--accent-ink); font-weight: 800 !important; font-size: 1.2em !important; letter-spacing: .02em; }
.ex-qs { font-weight: 700; font-style: italic; font-size: 1.02em; }
.ex-text { flex-basis: 100%; font-style: italic; font-weight: 400 !important; line-height: 1.5; }
.ex-text b, .ex-text strong { font-style: normal; font-weight: 700; }
.ex-body { padding-left: 0; }
.ex-body :is(p, .li, .subex-b) { line-height: 1.6; }
.qn { min-width: 4.2mm; color: var(--ink); font-weight: 700 !important; }
.ml { color: var(--ink) !important; font-weight: 700 !important; }
.ex-head .subex-l { margin-right: -1.8mm; }
.subex-l, .subex-n, .sortcol-h { color: var(--accent-ink); font-weight: 800; }
.blank { border-bottom: .8pt dotted #111 !important; }
.opts { font-style: normal; }
.callout, .sortcol, .dgw-c, .k-cline .dgw-c, .unit .ws-box .tbox:is(.s-info, .s-box, .s-email, .s-browser, .s-paper, .s-sticky) { background: #fff !important; border: .8pt solid #111 !important; border-radius: 0 !important; box-shadow: none !important; clip-path: none !important; transform: none !important; color: var(--ink); }
.unit .ws-box .paper-wrap { filter: none; }
.callout .c-label, .tbox-title { display: block; text-align: center; color: var(--ink) !important; font-weight: 700 !important; font-size: 1.12em; text-transform: none; letter-spacing: 0; }
.dgw-t, .dgw-l { color: var(--ink); }
.wordbox span, .kw { border-color: #111; border-radius: 0; }
.markbox, .total > span:first-child { border-color: var(--accent-ink); }
.mb-max, .total .mb-max { background: var(--accent-ink); }
.pn { background: var(--accent-ink); border-radius: 0; }
/* The approved Exam Prep look, the same as on screen. The class colour, sparingly: the part label,
   section headings, question numbers, box titles and the page chip, in its strong shade so white
   on it reads at 4.5:1. Text and lines stay ink. */
.section { padding: 1.4mm 0 4.6mm; }
.section h2 { color: var(--accent-strong); }
.ex-n { font-size: 1em !important; letter-spacing: .06em; text-transform: uppercase; color: var(--accent-strong); }
.ex-qs { font-weight: 400; font-style: italic; }
/* A part without questions keeps its instruction on the same line, so the label never stands alone. */
.ex-head:not(:has(.ex-qs)) .ex-text { flex: 1 1 0; flex-basis: 0; min-width: 40%; }
.qn, .li.number .mk, .li.label .mk { color: var(--accent-strong) !important; }
.callout .c-label, .tbox-title { color: var(--accent-strong) !important; }
.callout:has(> .c-label), .unit .ws-box .tbox.s-info { border-left: 2.4pt solid var(--accent) !important; }
.callout .c-label, .unit .ws-box .tbox.s-info .tbox-title { text-align: left; text-transform: uppercase; letter-spacing: .1em; font-size: .8em; }
.unit .ws-box .tbox.s-info .tbox-rule { display: none; }
/* Reading texts are set in the house serif, like a newspaper; everything else stays in the exam sans. */
.unit .ws-box .tbox.s-paper .tbox-body, .unit .ws-box .tbox.s-paper .tbox-body * { font-family: Fraunces, Georgia, serif !important; }
.unit .ws-box .tbox.s-paper .tbox-title { font-family: Fraunces, Georgia, serif !important; font-weight: 600 !important; font-size: 1.2em; }
.unit .ws-box .tbox.bx.bx.bx { --bx-head: Fraunces, Georgia, serif; --bx-hw: 600; --bx-tt: none; }
.unit .ws-box .tbox.bx :is(.tbox-body, .tbox-body *, .bx-head, .bx-head *, .bx-head2, .bx-head2 *, .bx-intro, .bx-stand, .bx-paper, .bx-hand, .bx-meet-a, .bx-verdict-t, .bx-lines, textarea.box-input):not(.bx-note, .bx-note *, .bx-price, .bx-price *, .bx-strips, .bx-strips *, input, select, .q-num, .bank-word, .drop-slot, .letter) { font-family: Fraunces, Georgia, serif !important; }
.qr-kind { color: var(--accent-strong); }
.mb-max, .total .mb-max, .pn { background: var(--accent-strong) !important; }
.markbox, .total > span:first-child { border-color: var(--accent-strong); }
`;
}
