// Small pieces of the printed house style that stand on their own (no imports), for places that draw a printed
// piece without the whole worksheet style: Collab's own print and downloads (src/collab/export.ts).

// A timeline's drawing rules.
export const TIMELINE_CSS = `.tl-line { stroke: #2b2a28; stroke-width: 2.5; color: #2b2a28; } .tl-end { font: 600 calc(12px * var(--tl-u, 1.25)) var(--sans, Karla), sans-serif; letter-spacing: .1em; fill: #8a847d; } .tl-now line { stroke: #2b2a28; stroke-width: 3; } .tl-now text { font: 700 calc(13px * var(--tl-u, 1.25)) var(--sans, Karla), sans-serif; letter-spacing: .1em; fill: #2b2a28; } .tl-label { font: calc(17px * var(--tl-u, 1.25)) var(--serif, Fraunces), serif; } .tl-q { font: 700 calc(34px * var(--tl-m, 1)) var(--serif, Fraunces), serif; } .tl { margin: 2mm 0 4mm; break-inside: avoid; } .tl-title { font: 700 9pt/1.3 var(--sans, Karla), sans-serif; margin: 0 0 1mm; } .tl-sentence { font: italic 10.2pt/1.5 var(--serif, Fraunces), serif; text-align: center; margin: 1mm 0 0; } .tl-hit { display: none; }`;
export const paperFontsCss = (origin = '') => `@font-face { font-family: Fraunces; src: url('${origin}/fonts/Fraunces.ttf') format('truetype'); font-weight: 100 900; font-display: block; } @font-face { font-family: Karla; src: url('${origin}/fonts/Karla.ttf') format('truetype'); font-weight: 200 800; font-display: block; }`;

/** A Collab document's accent: the app's own colour (as APP_COLOUR.collab in src/startPages/catalogue.ts). */
export const COLLAB_ACCENT = '#2f6f9f';
