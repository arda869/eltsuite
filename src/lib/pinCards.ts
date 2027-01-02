import { drawCode } from './drawCode';

// The cards a teacher cuts out and gives to learners, so they can sign in: their name as they type it, the class code, their
// PIN, and a code to scan. In the letters of every other printed page (house style, worksheetHtml.ts), from our own files.
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export type PinCard = { name: string; pin: string };
export async function pinCardsHtml({ title, code, link, cards, origin = '', accent = '#8f4a2c' }: { title: string; code: string; link: string; cards: PinCard[]; origin?: string; accent?: string }): Promise<string> {
  const { svg } = await drawCode(link), address = esc(link.replace(/^https?:\/\//, ''));
  const card = (l: PinCard) => `<div class="pc"><div class="pc-top"><div class="n">${esc(l.name)}</div><span class="qr" aria-hidden="true">${svg}</span></div>
<p class="how">Scan this. Type your name exactly as it is here.</p>
<dl><div><dt>Class code</dt><dd>${esc(code)}</dd></div><div><dt>PIN</dt><dd>${esc(l.pin)}</dd></div></dl><div class="u">${address}</div></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(`PIN cards · ${title}`)}</title><style>
@font-face { font-family: Fraunces; src: url('${origin}/fonts/Fraunces.ttf') format('truetype'); font-weight: 100 900; font-display: block; }
@font-face { font-family: Karla; src: url('${origin}/fonts/Karla.ttf') format('truetype'); font-weight: 200 800; font-display: block; }
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; } body { margin: 0; color: #262420; font: 9pt/1.4 Karla, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 12mm; } }
h1 { margin: 0 0 6mm; font: 800 15.5pt/1.2 Karla, sans-serif; }
.g { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
.pc { display: flex; flex-direction: column; gap: 2mm; min-width: 0; padding: 5mm; border: .35mm dashed #a9a49d; border-radius: 2.5mm; break-inside: avoid; }
.pc-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 4mm; min-width: 0; }
.n { min-width: 0; font: 600 15pt/1.25 Fraunces, serif; overflow-wrap: anywhere; }
.qr { flex: none; width: 24mm; height: 24mm; } .qr svg { display: block; width: 100%; height: 100%; }
.how { margin: 0; font: 400 10.2pt/1.4 Fraunces, serif; }
dl { display: flex; gap: 8mm; margin: 0; } dt { font: 700 7.5pt/1.3 Karla, sans-serif; color: ${esc(accent)}; } dd { margin: 0; font: 800 15pt/1.3 Karla, sans-serif; letter-spacing: .08em; }
.u { font-size: 8pt; color: #66615b; overflow-wrap: anywhere; }
</style></head><body><h1>${esc(title)}</h1><div class="g">${cards.map(card).join('')}</div><script>document.fonts.ready.then(() => setTimeout(() => { if (window.__autoPrint !== false) print(); }, 200));</script></body></html>`;
}
