import { inWords } from '../../functions/emoji/teaching.js';
import type { PictureFile } from '../lib/pictures';
import type { FileKind } from '../components/FileIcon';
// Finding things: every word typed must be found (at the start of a word, or anywhere in a longer
// word), in the name first. Names count more than text, whole names more than parts, and newer
// things a little more. Accents and case do not matter.

export type Group = 'This lesson' | 'Help' | 'Apps' | 'Files' | 'Messages' | 'Chats' | 'Classes' | 'Lessons' | 'Class notebooks' | 'Learners' | 'Colleagues' | 'Discussions' | 'Resource Hub' | 'Settings' | 'Admin';
export type Entry = { key: string; group: Group; title: string; sub?: string; text?: string; to: string; at?: number; icon: string; external?: boolean; /** Something the open page does, instead of a place to go. */ run?: () => void; keys?: string; /** A lesson’s text has a line for each task: the tasks, in the same order. */ places?: string[]; picture?: PictureFile; file?: { kind: FileKind; sub?: string } }; // keys: words that find it but aren’t shown; picture: opens over the page; file: whose icon it shows
export type Indexed = Entry & { nt: string; nx: string };
export type Hit = { e: Indexed; score: number; snippet?: { before: string; match: string; after: string }; /** The task of a lesson the words are in. */ task?: string };

export const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
// The words searched: the name, then the text, then where it is (so “pdf” or a class name finds it).
export const indexed = (was: Entry): Indexed => { const e = { ...was, text: inWords(was.text), sub: inWords(was.sub) }; return { ...e, nt: norm(inWords(e.title)), nx: norm([e.text ?? '', e.sub ?? '', e.keys ?? ''].join('\n')) }; };
export const tokens = (q: string) => norm(q).split(/[^\p{L}\p{N}'@.#-]+/u).map((t) => t.replace(/^[.'-]+|[.'-]+$/g, '')).filter(Boolean);

const wordStart = (hay: string, t: string) => { let i = hay.indexOf(t); while (i >= 0) { if (i === 0 || !/[\p{L}\p{N}]/u.test(hay[i - 1])) return i; i = hay.indexOf(t, i + 1); } return -1; };

export function search(list: Indexed[], q: string, now = Date.now()): Hit[] {
  const ts = tokens(q);
  if (!ts.length) return [];
  const phrase = norm(q.trim());
  const out: Hit[] = [];
  for (const e of list) {
    let score = 0;
    let ok = true;
    let firstText = -1, firstLen = 0;
    for (const t of ts) {
      const tw = wordStart(e.nt, t);
      if (tw >= 0) { score += tw === 0 ? 40 : 30; continue; }
      if (t.length > 2 && e.nt.includes(t)) { score += 16; continue; }
      const xw = e.nx ? wordStart(e.nx, t) : -1;
      if (xw >= 0) { score += 10; if (firstText < 0) { firstText = xw; firstLen = t.length; } continue; }
      if (t.length > 3 && e.nx.includes(t)) { score += 5; if (firstText < 0) { firstText = e.nx.indexOf(t); firstLen = t.length; } continue; }
      ok = false;
      break;
    }
    if (!ok) continue;
    if (e.nt === phrase) score += 80;
    else if (e.nt.startsWith(phrase)) score += 40;
    else if (ts.length > 1 && e.nt.includes(phrase)) score += 30;
    else if (ts.length > 1 && e.nx.includes(phrase)) { score += 15; firstText = e.nx.indexOf(phrase); firstLen = phrase.length; }
    if (e.at) score += Math.max(0, 8 - (now - e.at) / (86400000 * 30)); // up to 8 for things from the last months
    if (e.group === 'Apps') score += 6;
    const text = e.text ?? '';
    const [line, at] = firstText >= 0 ? inLine(e.nx, text, firstText) : [0, -1];
    const snippet = at >= 0 ? cut(text, at, firstLen, !!e.places) : undefined;
    out.push({ e, score, snippet, ...(snippet && e.places?.[line] ? { task: e.places[line] } : {}) });
  }
  return out.sort((a, b) => b.score - a.score || (b.e.at ?? 0) - (a.e.at ?? 0));
}

// Where the words found are in the text as it was written: the line, and the place in the text (-1 when they are after it, in
// where it is or its other words). Some letters are longer when they are made plain (… is three dots), so the place is
// counted from the start of its line, letter by letter in a line that has any.
function inLine(nx: string, text: string, found: number): [line: number, at: number] {
  let line = 0, from = 0, start = 0;
  for (let i = nx.indexOf('\n'); i >= 0 && i < found; i = nx.indexOf('\n', i + 1)) {
    const next = text.indexOf('\n', start);
    if (next < 0) return [line, -1];
    line++; from = i + 1; start = next + 1;
  }
  const end = text.indexOf('\n', start), own = text.slice(start, end < 0 ? text.length : end);
  let at = found - from;
  if (norm(own).length !== own.length) { let n = 0, k = 0; for (const c of own) { const l = norm(c).length; if (n + l > at) break; n += l; k += c.length; } at = k; }
  return [line, at < own.length ? start + at : -1];
}

// About a line of text around what was found.
function cut(text: string, at: number, len: number, oneLine = false) {
  const start = oneLine ? text.lastIndexOf('\n', at) + 1 : 0, next = oneLine ? text.indexOf('\n', at) : -1, end = next < 0 ? text.length : next;
  const from = Math.max(start, at - 50);
  const to = Math.min(end, at + len + 80);
  return { before: (from > start ? '…' : '') + text.slice(from, at).replace(/\s+/g, ' '), match: text.slice(at, at + len), after: text.slice(at + len, to).replace(/\s+/g, ' ') + (to < end ? '…' : '') };
}
