// Picture panels (PicturePanels.tsx): the model and the paper version.
export type PanelLook = 'panels' | 'bubbles';
export type PanelsAttrs = { id: string; look: PanelLook; cols: number };

export function panelsAttrs(a: Record<string, unknown> | undefined): PanelsAttrs {
  const cols = Number(a?.cols);
  return { id: String(a?.id ?? ''), look: a?.look === 'bubbles' ? 'bubbles' : 'panels', cols: cols >= 1 && cols <= 4 ? Math.round(cols) : 3 };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The panels on paper: a grid of hairline frames; badges in an accent chip, bubbles drawn, “You” lines. */
export function panelsPaperHtml(look: PanelLook, cols: number, panels: { badge: string; bubble: string; reply: boolean; html: string }[]): string {
  return `<div class="ppw ppw-${look}" style="grid-template-columns: repeat(${Math.min(cols, panels.length || 1)}, 1fr)">${panels.map((p) => `<div class="ppw-p">${p.badge || p.bubble ? `<div class="ppw-top">${p.badge ? `<span class="ppw-badge">${esc(p.badge)}</span>` : ''}${p.bubble ? `<span class="ppw-bubble">${esc(p.bubble)}</span>` : ''}</div>` : ''}<div class="ppw-body">${p.reply ? '<span class="ppw-you">You</span>' : ''}${p.html}</div></div>`).join('')}</div>`;
}

export const PANELS_PAPER_CSS = `.ppw { display: grid; gap: calc(3mm * var(--dn-space, 1)) 3mm; margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); }
.ppw-p { break-inside: avoid; display: flex; flex-direction: column; gap: calc(1.6mm * var(--dn-space, 1)) 1.6mm; padding: calc(2.4mm * var(--dn-space, 1)) 2.4mm; border: .9pt solid #a9a49d; border-radius: 2mm; }
.ppw-top { display: flex; align-items: flex-start; gap: calc(2mm * var(--dn-space, 1)) 2mm; }
.ppw-badge { padding: .4mm 2mm; border-radius: 1.2mm; background: var(--accent); color: #fff; font: 800 9pt/1.4 Karla, sans-serif; letter-spacing: .04em; }
.ppw-bubble { position: relative; margin-left: auto; padding: calc(1.2mm * var(--dn-space, 1)) 2.6mm; border: .9pt solid #262420; border-radius: 3mm; background: #fff; font: 600 9.4pt/1.3 var(--serif, Fraunces), serif; }
.ppw-bubble::after { content: ''; position: absolute; left: 3mm; bottom: -1.6mm; width: 2.4mm; height: 2.4mm; background: #fff; border: solid #262420; border-width: 0 .9pt .9pt 0; transform: rotate(45deg); }
.ppw-body { display: flex; flex-direction: column; gap: 1mm; }
.ppw-p:has(.ppw-you) .ppw-body > :last-child:not(.ppw-you) { order: 2; } .ppw-you { order: 1; } .ppw-body p { margin: 0; } .ppw-body .ws-picture { margin: 0 auto; }
.ppw-you { align-self: flex-start; padding: .3mm 2.2mm; border-radius: 99px; border: .9pt solid var(--accent); color: var(--accent); font: 800 7.5pt/1.4 Karla, sans-serif; text-transform: uppercase; letter-spacing: .06em; }`;
