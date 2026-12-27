import type { JSONContent } from '@tiptap/react';
import type { Words } from './taskMerge';

// A typing mistake put right from a phone (components/FixWords.tsx): one plain line of a task at a time. This says which
// lines are plain, and puts the corrected words in with the marks they had. Everything else in the task stays as it is.
// Only type imports, so the rules can be tested in Node.
//
// Where a line is (`at`): 't' the task's title, 'n' its plain instruction, 'n:0' a line of its instruction with marks,
// 'c:0.2' a line of the task, by its place among the parts, and 'c:0.2|options.1' the words of a question there.

export type Line = { at: string; text: string };

// The parts a plain line can be in. Tables, dialogues, cards and activities have settings of their own around their words.
const HOLDS = new Set(['doc', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'textBox', 'textBoxPart', 'subTask', 'reveal']);
/** Questions with their choices listed. True or false has the same choices everywhere, and choices inside a sentence are part of it. */
const LISTED = new Set(['letters', 'radio']);
const listsOptions = (n: JSONContent) => n.type === 'mcq' || (n.type === 'choice' && LISTED.has(String(n.attrs?.display ?? 'letters')));
const wordy = (n?: JSONContent) => n?.type === 'text' || n?.type === 'hardBreak';
const blank = (n: JSONContent) => n.type === 'hardBreak' || (n.type === 'text' && !n.text?.trim());

/** The part of a paragraph or heading that is plain words: all of it, or a question in front of its listed choices. */
function run(n: JSONContent): number {
  const kids = n.content ?? [], end = kids.findIndex((k) => !wordy(k));
  if (end < 0) return kids.length;
  return kids[end].type === 'choice' && listsOptions(kids[end]) && kids.slice(end + 1).every(blank) ? end : 0;
}
const said = (list: JSONContent[]) => list.map((n) => (n.type === 'hardBreak' ? '\n' : n.text ?? '')).join('');
const trimEnds = (s: string) => s.replace(/^\s+|\s+$/g, '');
const lineOf = (n: JSONContent) => trimEnds(said((n.content ?? []).slice(0, run(n))));

/** A field's own words with marks: one paragraph of plain words, or null when it holds more. */
const richOf = (n: JSONContent, field: string): JSONContent | null | undefined => {
  const d = (n.attrs?.richWords as Record<string, JSONContent> | null | undefined)?.[field];
  if (!d?.content?.length) return undefined;
  return d.content.length === 1 && (d.content[0].content ?? []).every((k) => k.type === 'text') ? d.content[0] : null;
};
const fieldsOf = (n: JSONContent): [string, string][] => {
  const a = n.attrs ?? {};
  const all: [string, string][] = n.type === 'subTask' ? [['instr', String(a.instr ?? '')]]
    : listsOptions(n) ? [...(n.type === 'mcq' ? [['prompt', String(a.prompt ?? '')] as [string, string]] : []), ...((a.options ?? []) as unknown[]).map((o, i): [string, string] => [`options.${i}`, String(o ?? '')])]
    : [];
  return all.flatMap(([f, plain]): [string, string][] => {
    const rich = richOf(n, f), text = trimEnds(rich ? said(rich.content ?? []) : plain);
    return rich === null || !text || text.includes('\n') ? [] : [[f, text]];
  });
};

function walk(root: JSONContent, from: 'n' | 'c', see: (at: string, node: JSONContent) => void) {
  const go = (n: JSONContent, path: number[]) => {
    see(`${from}:${path.join('.')}`, n);
    if (HOLDS.has(n.type ?? '') || n.type === 'paragraph' || n.type === 'heading') n.content?.forEach((k, i) => go(k, [...path, i]));
  };
  go(root, []);
}
const linesIn = (root: JSONContent, from: 'n' | 'c') => {
  const out: Line[] = [];
  walk(root, from, (at, n) => {
    if (n.type === 'paragraph' || n.type === 'heading') { const text = lineOf(n); if (text) out.push({ at, text }); }
    for (const [f, text] of fieldsOf(n)) out.push({ at: `${at}|${f}`, text });
  });
  return out;
};
/** Every line of a task that can be corrected on a phone. */
export function linesOf(w: Words): Line[] {
  const top: Line[] = [{ at: 't', text: trimEnds(w.title) }, ...(w.instrDoc ? linesIn(w.instrDoc, 'n') : [{ at: 'n', text: trimEnds(w.instructions) }])];
  return [...top.filter((l) => l.text), ...linesIn(w.content, 'c')];
}

/** The same content, with each part that has such a line saying where it is (`fix`), for TaskRenderer. */
export function withPlaces(root: JSONContent, from: 'n' | 'c'): JSONContent {
  const ats = new Set(linesIn(root, from).map((l) => l.at.split('|')[0]));
  const go = (n: JSONContent, path: number[]): JSONContent => {
    const at = `${from}:${path.join('.')}`, deeper = HOLDS.has(n.type ?? '') || n.type === 'paragraph' || n.type === 'heading';
    const out = deeper && n.content ? { ...n, content: n.content.map((k, i) => go(k, [...path, i])) } : n;
    return ats.has(at) ? { ...out, attrs: { ...n.attrs, fix: at } } : out;
  };
  return go(root, []);
}

/** Where a line is now: where it was, or where the same words went when a colleague changed the task. Null when they are
 *  not there any more. */
export function findLine(w: Words, at: string, was: string): string | null {
  const all = linesOf(w);
  if (all.some((l) => l.at === at && l.text === was)) return at;
  const kind = (a: string) => a.replace(/[\d.]+/, '').replace(/\d+$/, ''), same = all.filter((l) => l.text === was && kind(l.at) === kind(at));
  return same.length === 1 ? same[0].at : null;
}

type Char = { ch: string; node: JSONContent };
/** New words for old ones: every letter that stays keeps its marks, and a new one has the marks of what it replaces, or
 *  of the letter in front of it. */
export function reword(list: JSONContent[], text: string): JSONContent[] {
  const all = list.flatMap((node): Char[] => (node.type === 'hardBreak' ? [{ ch: '\n', node }] : Array.from(node.text ?? '', (ch) => ({ ch, node }))));
  let from = 0, end = all.length;
  while (from < end && !all[from].ch.trim()) from++;
  while (end > from && !all[end - 1].ch.trim()) end--;
  const old = all.slice(from, end), now = Array.from(text);
  let a = 0, z = 0;
  while (a < old.length && a < now.length && old[a].ch === now[a]) a++;
  while (z < old.length - a && z < now.length - a && old[old.length - 1 - z].ch === now[now.length - 1 - z]) z++;
  const o = old.slice(a, old.length - z), t = now.slice(a, now.length - z), mid: Char[] = [];
  const w = t.length + 1, best = o.length * t.length <= 4e6 ? new Uint32Array((o.length + 1) * w) : null;
  if (best) for (let i = o.length - 1; i >= 0; i--) for (let j = t.length - 1; j >= 0; j--) best[i * w + j] = o[i].ch === t[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  // Letter by letter through both: `over` is the letter being replaced.
  for (let i = 0, j = 0, over: JSONContent | null = null; j < t.length;) {
    if (best && i < o.length && o[i].ch === t[j] && best[i * w + j] === best[(i + 1) * w + j + 1] + 1) { mid.push({ ch: t[j++], node: o[i++].node }); over = null; }
    else if (i < o.length && (!best || best[(i + 1) * w + j] >= best[i * w + j + 1])) { if (o[i].node.type === 'text') over ??= o[i].node; i++; }
    else {
      const near = (over ?? [...mid].reverse().find((c) => c.node.type === 'text')?.node ?? old.slice(0, a).reverse().find((c) => c.node.type === 'text')?.node ?? old.slice(a).find((c) => c.node.type === 'text')?.node) as JSONContent;
      mid.push({ ch: t[j], node: t[j] === '\n' ? { type: 'hardBreak' } : near }); j++;
    }
  }
  const out: JSONContent[] = [];
  let last: JSONContent | null = null;
  for (const c of [...all.slice(0, from), ...old.slice(0, a), ...mid, ...old.slice(old.length - z), ...all.slice(end)]) {
    if (c.node.type === 'hardBreak') { out.push(c.node); last = null; }
    else if (last && JSON.stringify(last.marks ?? []) === JSON.stringify(c.node.marks ?? [])) last.text += c.ch;
    else out.push(last = { ...c.node, text: c.ch });
  }
  return out;
}

const oneLine = (s: string) => trimEnds(s.replace(/\s*\n\s*/g, ' '));
/** The words as they go in: with no empty ends, and with a new line only in a line that has one. */
export const tidy = (text: string, was: string) => (was.includes('\n') ? trimEnds(text.replace(/\r\n?/g, '\n')) : oneLine(text.replace(/\r\n?/g, '\n')));

/** What changes in the task when the line at `at` says `text`. Null when that line isn't plain, or there are no words. */
export function correct(w: Words, at: string, text: string): Partial<Words> | null {
  const line = linesOf(w).find((l) => l.at === at), now = line && tidy(text, line.text);
  if (!line || !now) return null;
  if (at === 't') return { title: now };
  if (at === 'n') return { instructions: now };
  const [place, field] = at.split('|'), path = place.slice(2).split('.').filter(Boolean).map(Number);
  const put = (n: JSONContent): JSONContent => {
    if (!field) { const to = run(n), kids = n.content ?? []; return { ...n, content: [...reword(kids.slice(0, to), now), ...kids.slice(to)] }; }
    const a = { ...n.attrs }, rich = richOf(n, field), i = field.startsWith('options.') ? Number(field.slice(8)) : -1;
    if (rich) a.richWords = { ...a.richWords, [field]: { ...a.richWords[field], content: [{ ...rich, content: reword(rich.content ?? [], now) }] } };
    if (i >= 0) a.options = (a.options as string[]).map((o, k) => (k === i ? now : o)); else a[field] = now;
    return { ...n, attrs: a };
  };
  const into = (n: JSONContent, [i, ...rest]: number[]): JSONContent => (i === undefined ? put(n) : { ...n, content: n.content!.map((k, x) => (x === i ? into(k, rest) : k)) });
  if (place[0] === 'c') return { content: into(w.content, path) };
  const instrDoc = into(w.instrDoc!, path);
  // The plain words beside it, as the instruction's own field writes them (InstrEditor).
  const plain = (n: JSONContent): string => (n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(plain).join(n.type === 'paragraph' || n.type === 'heading' ? '' : ' '));
  return { instrDoc, instructions: plain(instrDoc).replace(/\s+/g, ' ').trim() };
}
