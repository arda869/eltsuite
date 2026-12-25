// The printed clock (4.16), in the worksheet house style: a 38 mm face in ink, numbers in the
// label face, no colour. "Show" draws the hands; "Set the time" leaves them for learners to draw.
// Pure: worksheetHtml.ts and the tests use it without React.
import { clockAttrs, formatTime, handAngles, parseTime } from './clock';

const at = (angle: number, r: number) => { const rad = (angle * Math.PI) / 180; return { x: 100 + Math.sin(rad) * r, y: 100 - Math.cos(rad) * r }; };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const f = (n: number) => n.toFixed(2);
/** The printed clock: a 38 mm face in ink. "Show" draws the hands; "set" leaves them for learners to draw. */
/** html: fields with their marks, already printed (the prompt), in place of the plain words. */
export function clockPaperHtml(attrs: Record<string, unknown>, n?: number, html: Record<string, string> = {}): string {
  const a = clockAttrs(attrs);
  const t = parseTime(a.time) ?? { h: 0, m: 0 };
  const ticks = Array.from({ length: 60 }, (_, i) => { const big = i % 5 === 0; const p = at(i * 6, big ? 79 : 83), q = at(i * 6, 88); return `<line class="${big ? 'big' : ''}" x1="${f(p.x)}" y1="${f(p.y)}" x2="${f(q.x)}" y2="${f(q.y)}"/>`; }).join('');
  const nums = a.numbers ? Array.from({ length: 12 }, (_, i) => { const p = at((i + 1) * 30, 66); return `<text x="${f(p.x)}" y="${f(p.y)}" font-size="15" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`; }).join('') : '';
  const { hour, minute } = handAngles(t);
  const hh = at(hour, 50), mm = at(minute, 74);
  const hands = a.mode === 'show' ? `<line class="ck-p-h" x1="100" y1="100" x2="${f(hh.x)}" y2="${f(hh.y)}"/><line class="ck-p-m" x1="100" y1="100" x2="${f(mm.x)}" y2="${f(mm.y)}"/>` : '';
  const face = `<svg class="ck-p-face" viewBox="0 0 200 200" aria-hidden="true"><circle class="ck-p-rim" cx="100" cy="100" r="92"/>${ticks}${hands}${nums}<circle class="ck-p-cap" cx="100" cy="100" r="4"/></svg>`;
  const prompt = a.prompt || n ? `<p class="ck-p-prompt">${n ? `<b class="qn">${n}</b> ` : ''}${html.prompt ?? esc(a.prompt)}</p>` : '';
  const under = a.mode === 'set' ? `<span class="ck-p-how">Draw the hands.</span>${a.digital ? '<span class="ck-p-digital"><i></i>:<i></i></span>' : ''}` : a.digital ? `<span class="ck-p-time">${esc(formatTime(t))}</span>` : '';
  return `<div class="ck-p">${prompt}<div class="ck-p-row">${face}${under ? `<div class="ck-p-under">${under}</div>` : ''}</div></div>`;
}
/** Paper CSS, in mm and pt: ink on white, the label face for numbers. */
export const CLOCK_PAPER_CSS = `.ck-p { margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); break-inside: avoid; } .ck-p-prompt { margin: 0 0 calc(2mm * var(--dn-space, 1)); } .ck-p-row { display: flex; align-items: flex-end; gap: calc(6mm * var(--dn-space, 1)) 6mm; } .ck-p-face { width: 38mm; height: 38mm; flex: none; overflow: visible; } .ck-p-face .ck-p-rim { fill: #fff; stroke: #262420; stroke-width: 2.6; } .ck-p-face line { stroke: #a9a49d; stroke-width: 1.2; stroke-linecap: round; } .ck-p-face line.big { stroke: #262420; stroke-width: 2.6; } .ck-p-face text { font-family: Karla, sans-serif; font-weight: 700; fill: #262420; paint-order: stroke; stroke: #fff; stroke-width: 5; stroke-linejoin: round; } .ck-p-face .ck-p-h { stroke: #262420; stroke-width: 7; } .ck-p-face .ck-p-m { stroke: #262420; stroke-width: 4.2; } .ck-p-cap { fill: #262420; } .ck-p-under { display: grid; gap: calc(2mm * var(--dn-space, 1)) 2mm; padding-bottom: 1mm; } .ck-p-how { font: 600 7.6pt/1.2 Karla, sans-serif; color: #66615b; } .ck-p-digital { display: inline-flex; align-items: flex-end; gap: 1mm; font: 600 12pt Fraunces, serif; color: #262420; } .ck-p-digital i { display: inline-block; width: 9mm; border-bottom: .3mm solid #262420; height: 6mm; } .ck-p-time { font: 600 12pt Fraunces, serif; color: #262420; }`;
