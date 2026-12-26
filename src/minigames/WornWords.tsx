import type { JSONContent } from '@tiptap/core';
import { RichInline } from '../communicative/richText';
import { textColor } from '../lib/textColours';
import { raised } from './dress';
import { readable } from './hands';

// Words with their marks on a plate, a button or a list of a minigame: the marks a lesson shows, from the same component.
// Fetched only when a game has some (Worn.tsx).

const GAP = /(?<=^|\s)…(?=$|[\s.,?;:])/;
/** pale: they are on a dark plate, so a dark colour is lightened until it can be read. */
export default function WornWords({ nodes, pale }: { nodes: JSONContent[]; pale?: boolean }) {
  const parts: JSONContent[][] = [[]];
  for (const n of nodes) {
    const marks = pale ? n.marks?.map((m) => { const c = m.type === 'textColor' ? textColor(m.attrs?.color) : ''; return c && c[0] === '#' ? { ...m, attrs: { color: readable(c, '#ffffff') } } : m; }) : n.marks;
    if (n.type !== 'text') { parts[parts.length - 1].push(n); continue; }
    n.text!.split(GAP).forEach((text, i) => { if (i) parts.push([]); if (text) parts[parts.length - 1].push({ ...n, text, ...(marks ? { marks } : {}) }); });
  }
  return <span className="mini-marks" data-marks={raised(nodes) || undefined}>{parts.map((p, i) => <span key={i}>{i > 0 && <span className="mini-gap"><b className="mini-said">gap</b></span>}<RichInline nodes={p} /></span>)}</span>;
}
