import { lessonFonts } from './lessonStyle';

// Added after the Adult stylesheet only for Young learner exports and worksheet preview.
// Diagram, picture, pronunciation and authored run styles retain their existing rules.
export function youngSheetCss(origin = '') {
  return `${lessonFonts(origin)}
.ipa, .cols .ipa { font-family: 'Lesson IPA', 'Noto Sans', sans-serif !important; }
.unit { --serif: 'Atkinson Hyperlegible', Verdana, sans-serif; font-family: var(--serif); }
.page { --serif: 'Atkinson Hyperlegible', Verdana, sans-serif; --sans: Karla, sans-serif; font-family: var(--serif); }
.band { background: color-mix(in srgb, var(--accent) 12%, #fff); --band: color-mix(in srgb, var(--accent) 12%, #fff); }
.ex-head { font-family: Karla, sans-serif; font-weight: 800; gap: 3mm; margin-bottom: 2.6mm; align-items: center; }
.ex-n { display: inline-grid; place-items: center; flex: none; width: 8mm; height: 8mm; min-width: 8mm; border-radius: 50%; background: var(--accent-ink); color: #fff; font: 800 11pt/1 Karla, sans-serif; }
.ex-text { min-width: 0; }
.ex-task-icon { --yl-sky: #8ccbef; --yl-sky-ink: #2f7fb5; --yl-leaf: #9fd6ab; --yl-leaf-ink: #2f8a55; --yl-sun: #f6c34f; --yl-rose: #f4aab0; --yl-lilac: #c3b2ef; --yl-art-paper: #fff; display: inline-grid; place-items: center; width: 8mm; height: 8mm; margin: 0 2mm 0 0; vertical-align: middle; border: .6pt solid var(--accent); border-radius: 2.5mm; background: var(--tint); color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ex-task-icon svg { display: block; width: 7mm; height: 7mm; }
.ex-cont { font: 600 8pt/1.3 Karla, sans-serif; color: #6f6a64; white-space: nowrap; }
.ex-body { padding-left: 11mm; }
.ex-head .subex-l { margin-right: -1.6mm; }
.col { display: flow-root; }
.callout, .tbox.s-info, .tbox.s-box, .tbox.s-email, .tbox.s-browser { background: var(--tint); border-color: var(--accent); }
.tbox.s-email .tbox-body, .tbox.s-browser .tbox-body { background: #fff; }
.tbox.s-sticky { position: relative; transform: none; border: 1pt solid var(--accent); background: var(--tint); border-radius: 4mm; box-shadow: none; }
.unit .ws-box .tbox.bx.bx.bx { --bx-head: var(--serif); --bx-hw: 700; --bx-tt: none; }
.unit .ws-box .tbox.bx.bx.bx.ty-hand { --bx-head: Kalam, var(--serif); }
.unit .ws-box .tbox.bx .bx-cut { font-family: var(--serif); }
.unit .ws-box .tbox.bx :is(.bx-head, .bx-head2, .bx-paper, .bx-meet-a) { font-family: var(--serif); font-weight: 700; text-transform: none; }
.unit .ws-box .tbox.bx .bx-meet-a { font-style: normal; } .unit .ws-box .tbox.bx .bx-hand { font-family: Kalam, var(--serif); }
.unit .ws-box .tbox.bx.s-ads .bx-title { font-family: var(--serif); font-weight: 700; font-style: normal; text-transform: none; }
.tbox.s-sticky .tbox-body { font-family: Kalam, 'Atkinson Hyperlegible', sans-serif; }
.tbox.s-sticky .tbox-title { color: var(--accent-ink); }
.tbox.s-sticky::after { content: none; }
.tbox.s-speech { padding-bottom: 3mm; }
.tbox.s-speech .bubble { position: relative; background: var(--tint); border: .8pt solid var(--accent); border-radius: 4mm; overflow-wrap: anywhere; }
.tbox.s-speech .bubble::after { content: ''; position: absolute; left: 6mm; bottom: -1.6mm; width: 3mm; height: 3mm; border: 0; border-right: .8pt solid var(--accent); border-bottom: .8pt solid var(--accent); background: var(--tint); transform: rotate(45deg); }
.tbox.s-speech.side-right .bubble::after { left: auto; right: 6mm; }
.wordbox { gap: 1.2mm 1.8mm; padding: 1.4mm 3.4mm; border: .7pt solid var(--accent); border-radius: 2.4mm; background: var(--tint); }
.wordbox span { padding: .4mm 3mm .5mm; }
.wordbox span { border-radius: .5mm; }
.pn { border-radius: 2mm 0 0 0; }
.kicker { border-bottom: 1pt solid var(--accent); padding-bottom: 1mm; }
/* Coursebook layer (wish 22): a slanted banner for sections, a swash under each instruction,
   bold speech bubbles with a speaker badge, word tags with a coloured tab and tables with a tinted head. */
.section h2 { display: inline-block; position: relative; padding: 1.2mm 5mm 1.4mm 3mm; color: #fff !important; letter-spacing: .04em; isolation: isolate; }
.section h2::before { content: ''; position: absolute; inset: 0; z-index: -1; background: var(--accent-ink); transform: skewX(-9deg); border-radius: 1mm; }
.section h2::after { display: none; }
.ex-text { font-size: 1.08em; padding-bottom: 1.2mm; background: linear-gradient(var(--accent), var(--accent)) left bottom / 22mm 1.1pt no-repeat; }
.ex-n { box-shadow: 0 .6mm 0 color-mix(in srgb, var(--accent-ink) 60%, #000); }
.tbox.s-speech .bubble { background: #fff; border: 1.3pt solid var(--accent); border-radius: 4mm; font-weight: 700; }
.tbox.s-speech .bubble::after { background: #fff; }
.tbox.s-speech.side-right .bubble { border-color: var(--ink); }
.tbox.s-speech.side-right .bubble::after { border-color: var(--ink); }
.ws-box:has(> .tbox.s-speech) { margin: 0 0 1.6mm; }
.tbox.s-speech { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; column-gap: 2.6mm; padding-bottom: 0; }
.tbox.s-speech .speaker { display: inline-grid; place-items: center; min-width: 7mm; height: 6.4mm; margin-top: .8mm; padding: 0 1.4mm; border-radius: 50%; background: var(--accent); color: #fff; font: 800 9pt/1 Karla, sans-serif; }
.tbox.s-speech.side-right .speaker { background: var(--ink); }
.tbox.s-speech .bubble { margin: 0; padding: 1.4mm 3.4mm; }
.tbox.s-speech .bubble p { margin: 0; }
.tbox.s-speech .bubble::after, .tbox.s-speech.side-right .bubble::after { left: -1.7mm; right: auto; top: 2.2mm; bottom: auto; width: 2.6mm; height: 2.6mm; border: 0; border-left: 1.3pt solid var(--accent); border-bottom: 1.3pt solid var(--accent); transform: rotate(45deg); }
.tbox.s-speech.side-right .bubble::after { border-color: var(--ink); }
.tbox.s-speech:not(:has(.speaker)) { display: block; }
.wordbox { background: #fff; border: 0; padding: 0; gap: 1.6mm 2mm; }
.wordbox span { display: inline-flex; align-items: stretch; padding: 0 2.6mm 0 0 !important; border: 1pt solid var(--accent) !important; border-radius: 1.6mm !important; background: #fff; overflow: hidden; font-weight: 700; }
.wordbox span::before { content: ''; width: 2mm; margin-right: 2mm; background: var(--accent); }
.unit table:not(.tbl-set) { border-collapse: separate; border-spacing: 0; border: 1pt solid var(--accent); border-radius: 2.4mm; overflow: hidden; }
.unit table:not(.tbl-set) th, .unit table:not(.tbl-set) tr:first-child > td { background: var(--tint); font-family: Karla, sans-serif; font-weight: 800; border-bottom: 1pt solid var(--accent); }
.callout .c-label, .tbox.s-info .tbox-title { display: inline-block; padding: .4mm 3mm .6mm; border-radius: 99px; background: var(--accent); color: #fff !important; font: 800 9pt Karla, sans-serif; text-transform: none; letter-spacing: 0; }
/* The approved Young learner look. Discs and labels with white words use the class colour's strong shade
   (4.5:1). Instructions 13pt, text 12pt, writing lines 9mm apart, as in a young learners' book. */
.ex-n, .section h2::before { background: var(--accent-strong); }
.ex-n { box-shadow: 0 .6mm 0 color-mix(in srgb, var(--accent-strong) 60%, #000); }
.callout .c-label, .tbox.s-info .tbox-title, .tbox.s-speech .speaker { background: var(--accent-strong); }
.mb-max, .total .mb-max, .pn { background: var(--accent-strong) !important; }
.ex-head { font-size: 13pt; line-height: 1.3; }
.ex-text { font-size: 1em; }
.ex-task-icon + .ex-task-icon { margin-left: -1mm; }
.unit .ex-body { font-size: 12pt; }
.line { height: 9mm; }
/* A section starts a new part of the page: room above it, so it never sits under the task before. */
.section { padding: 5mm 0 3mm; }
/* The word box: one pill with a class-colour edge; the word the example used is crossed out. */
.wordbox { display: inline-flex; flex-wrap: wrap; gap: 1mm 4mm; padding: 1.4mm 5mm; border: 1.2pt solid var(--accent) !important; border-radius: 99px; background: #fff; }
.wordbox span { padding: 0 !important; border: 0 !important; border-radius: 0 !important; background: none; font-weight: 700; overflow: visible; }
.wordbox span::before { content: none; }
.wordbox span.w-used { text-decoration: line-through; text-decoration-thickness: 1.2pt; color: #8a857f; }
/* The example's answer, written in by hand in the class colour. */
.ex-ans { font: 400 1.12em Kalam, cursive; font-style: normal; color: var(--accent-strong); border-bottom-color: var(--ink); padding: 0 2mm; }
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
