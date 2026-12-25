// Cue cards: the model and the paper version (CueCards.tsx draws them on screen).
import { newId } from './tasks';

export type CueCard = { id: string; kicker: string; title: string; text: string; points: string[]; close: string; note: string };
export type CueLayout = 'cards' | 'deck';
export type CueAttrs = { id: string; layout: CueLayout; print: 'inline' | 'cutout'; cards: CueCard[] };

export const blankCue = (p: Partial<CueCard> = {}): CueCard => ({ id: newId(), kicker: '', title: '', text: '', points: [], close: '', note: '', ...p });

export function cueAttrs(a: Record<string, unknown> | undefined): CueAttrs {
  const cards = Array.isArray(a?.cards) ? (a!.cards as Partial<CueCard>[]) : [];
  return {
    id: String(a?.id ?? ''),
    layout: a?.layout === 'deck' ? 'deck' : 'cards',
    print: a?.print === 'cutout' ? 'cutout' : 'inline',
    cards: (cards.length ? cards : [{}]).map((c) => ({
      ...blankCue(),
      ...c,
      id: String(c.id || newId()),
      points: Array.isArray(c.points) ? c.points.map(String) : [],
    })),
  };
}

export function newCueCards() {
  return {
    type: 'cueCards',
    attrs: {
      id: newId(),
      layout: 'cards',
      print: 'inline',
      cards: [
        blankCue({ kicker: 'Card A', title: 'A place you love', text: 'Describe a place you love to visit.\nYou should say:', points: ['where it is', 'how often you go there', 'what you do there'], close: 'and explain why you love it.', note: 'You have one minute to think. Then talk for one to two minutes.' }),
        blankCue({ kicker: 'Card B', title: 'A useful skill', text: 'Describe a skill you learned that is useful.\nYou should say:', points: ['what the skill is', 'when and how you learned it', 'how often you use it'], close: 'and explain why it is useful to you.', note: 'You have one minute to think. Then talk for one to two minutes.' }),
      ],
    },
  };
}

// ---- Paper ---------------------------------------------------------------------------------------

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The richWords key of a card's short field (src/editor/richWords.ts), kept by the card's id. */
export const cueField = (id: string, field: 'kicker' | 'title' | 'close' | 'note') => `cue.${id}.${field}`;

/** One card's face as HTML, for the worksheet and the cut-out sheet. html: its fields with their marks,
 * already printed, by cueField. */
export function cueCardHtml(c: CueCard, html: Record<string, string> = {}): string {
  const w = (f: 'kicker' | 'title' | 'close' | 'note') => html[cueField(c.id, f)] ?? esc(c[f]);
  const lines = c.text.split('\n').filter((l) => l.trim());
  const pts = c.points.filter((p) => p.trim());
  return (c.kicker || c.title ? `<div class="cuew-top">${c.kicker ? `<span class="cuew-k">${w('kicker')}</span>` : ''}${c.title ? `<b class="cuew-t">${w('title')}</b>` : ''}</div>` : '')
    + lines.map((l, i) => `<p${i === 0 ? ' class="cuew-lead"' : ''}>${esc(l)}</p>`).join('')
    + (pts.length ? `<ul>${pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '')
    + (c.close ? `<p>${w('close')}</p>` : '')
    + (c.note ? `<p class="cuew-note">${w('note')}</p>` : '');
}

/** The cards printed in place: calm boxes, two across when there are several. */
export function cueCardsPaperHtml(attrs: Record<string, unknown>, html: Record<string, string> = {}): string {
  const a = cueAttrs(attrs);
  return `<div class="cuew${a.cards.length > 1 ? ' two' : ''}">${a.cards.map((c) => `<div class="cuew-card">${cueCardHtml(c, html)}</div>`).join('')}</div>`;
}

/** Plain text of a card, for Word and plain exports. */
export function cueCardText(c: CueCard): string[] {
  return [[c.kicker, c.title].filter(Boolean).join(': '), ...c.text.split('\n'), ...c.points.filter((p) => p.trim()).map((p) => '• ' + p), c.close, c.note].filter((l) => l && l.trim());
}

export const CUE_PAPER_CSS = `.cuew { display: grid; gap: calc(4mm * var(--dn-space, 1)) 4mm; margin: calc(2mm * var(--dn-space, 1)) 0 calc(4mm * var(--dn-space, 1)); } .cuew.two { grid-template-columns: 1fr 1fr; }
.cuew-card, .cut-cue { break-inside: avoid; padding: 4mm 5mm; border: .9pt solid #a9a49d; border-radius: 2mm; background: #fff; }
.cuew-top { display: flex; align-items: baseline; gap: calc(2.5mm * var(--dn-space, 1)) 2.5mm; margin-bottom: calc(1.6mm * var(--dn-space, 1)); padding-bottom: calc(1.4mm * var(--dn-space, 1)); border-bottom: .6pt solid #d6d3cd; }
.cuew-k { font: 800 7pt Karla, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }
.cuew-t { font: 800 10.5pt Karla, sans-serif; }
.cuew-card p, .cut-cue p { margin: 0 0 1mm; } .cuew-lead { font-weight: 600; }
.cuew-card ul, .cut-cue ul { margin: .5mm 0 1.4mm; padding-left: 5mm; } .cuew-card li::marker, .cut-cue li::marker { color: var(--accent); }
.cuew-note { margin-top: calc(2mm * var(--dn-space, 1)) !important; font: 8pt/1.4 Karla, sans-serif; color: #66615b; }`;
