import { Fragment, type Mark, type MarkType, type Node as PMNode } from '@tiptap/pm/model';
import { shared } from './word/compare';

// What somebody who is suggesting did, as a suggestion. It takes the text as it was and as they left it, and gives
// the text to keep: every word that went is there, crossed out; every word that came is marked as theirs; and what
// isn’t words (a table’s shape, the page, how something looks) is as it was. suggest.ts puts every change through
// it, so a new button or shortcut can’t get round it.
// Your own suggested words are yours: they change and go at once, and so does the look of a paragraph that is all yours.

export type Who = { by: string; name: string; color: string };
export type Caret = { node: PMNode; offset: number };
export type Kept = { doc: PMNode; /** Something that isn’t words was left out. */ refused: boolean; at: (Caret | null)[] };

/** Somebody’s mark on words they suggested, to keep when somebody else crosses those words out. (Words two people wrote
 * at the same moment can carry both their marks: the first by id is the one that counts, here and in the server's check.) */
export const overOf = (marks: readonly Mark[], ins: MarkType) => {
  const m = marks.filter((x) => x.type === ins).sort((a, b) => (a.attrs.by < b.attrs.by ? -1 : 1))[0];
  return m ? Object.fromEntries(Object.entries(m.attrs).filter(([, v]) => v !== null)) : null;
};

type Tok = { text: string; marks: readonly Mark[]; atom?: PMNode };
const HOLDS = new Set(['doc', 'docSection', 'blockquote', 'bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem']);
const OWN_BLOCKS = new Set(['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem']);
const SPACES = new Set(['hardBreak', 'docTab']);
const MOST = 6000;

const cut = (n: PMNode): Tok[] => {
  const out: Tok[] = [];
  n.forEach((c) => { if (c.isText) for (const text of c.text!) out.push({ text, marks: c.marks }); else out.push({ text: '\ufffc' + c.type.name + JSON.stringify(c.attrs), marks: c.marks, atom: c }); });
  return out;
};
const size = (t: Tok) => (t.atom ? t.atom.nodeSize : t.text.length);

export function keepAsSuggestion(was: PMNode, now: PMNode, who: Who, carets: Caret[] = []): Kept {
  const { suggestIns: ins, suggestDel: del, comment } = was.type.schema.marks as Record<string, MarkType>;
  const at: (Caret | null)[] = carets.map(() => null);
  let refused = false;
  const mine = (t: Tok) => (t.atom && SPACES.has(t.atom.type.name) ? t.atom.attrs.sg === who.by : t.marks.some((m) => m.type === ins && m.attrs.by === who.by));
  const gone = (t: Tok) => t.marks.some((m) => m.type === del);
  const put = (type: MarkType, t: Tok, block: boolean): Tok => (t.atom
    ? type === ins && SPACES.has(t.atom.type.name) ? { ...t, atom: t.atom.type.create({ ...t.atom.attrs, sg: who.by }) } : t
    : { ...t, marks: type.create({ ...who, ...(block ? { block: true } : {}), ...(type === del ? { over: overOf(t.marks, ins) } : {}) }).addToSet(t.marks.filter((m) => m.type !== ins && m.type !== del && (type === del || m.type !== comment))) });
  const nodes = (b: PMNode, toks: Tok[]) => {
    const out: PMNode[] = [];
    for (let i = 0; i < toks.length;) {
      if (toks[i].atom) { out.push(toks[i++].atom!); continue; }
      let j = i, text = '';
      while (j < toks.length && !toks[j].atom && (toks[j].marks === toks[i].marks || same(toks[j].marks, toks[i].marks))) text += toks[j++].text;
      out.push(b.type.schema.text(text, toks[i].marks)); i = j;
    }
    return Fragment.fromArray(out);
  };
  const same = (a: readonly Mark[], b: readonly Mark[]) => a.length === b.length && a.every((m, i) => m.eq(b[i]));
  // The end of what is shared: `to` in these words is where the caret goes.
  const note = (n: PMNode, made: PMNode, toks: Tok[], placed: number[]) => carets.forEach((c, i) => {
    if (c.node !== n) return;
    let k = 0, seen = 0;
    const list = cut(n);
    while (k < list.length && seen < c.offset) seen += size(list[k++]);
    const upTo = k ? placed[k - 1] + 1 : 0;
    at[i] = { node: made, offset: toks.slice(0, upTo).reduce((s, t) => s + size(t), 0) };
  });

  /** Words that all came from this person, or none at all, in plain paragraphs and lists. */
  const free = (n: PMNode): boolean => (n.isTextblock ? OWN_BLOCKS.has(n.type.name) && cut(n).every(mine) : OWN_BLOCKS.has(n.type.name) && n.childCount > 0 && kids(n).every(free));
  const kids = (n: PMNode) => Array.from({ length: n.childCount }, (_, i) => n.child(i));

  // New paragraphs, all marked as theirs. What isn’t words stays out.
  const fresh = (n: PMNode, block: boolean): PMNode | null => {
    if (!OWN_BLOCKS.has(n.type.name)) { refused = true; return null; }
    if (n.isTextblock) {
      const all = cut(n), toks: Tok[] = [], placed: number[] = [];
      for (const t of all) { if (t.atom && !SPACES.has(t.atom.type.name)) refused = true; else toks.push(put(ins, t, block)); placed.push(toks.length - 1); }
      const made = n.copy(nodes(n, toks));
      note(n, made, toks, placed);
      return made;
    }
    const list = kids(n).map((c) => fresh(c, block)).filter((c): c is PMNode => !!c);
    const content = Fragment.fromArray(list);
    return list.length && n.type.validContent(content) ? n.copy(content) : null;
  };

  // One paragraph as it was and as it is now.
  const line = (a: PMNode, b: PMNode, block: boolean): PMNode => {
    if (free(a) && OWN_BLOCKS.has(b.type.name)) return fresh(b, block && !a.type.spec.isolating)!;
    if (a.type !== b.type || JSON.stringify(a.attrs) !== JSON.stringify(b.attrs)) refused = true;
    const x = cut(a), y = cut(b);
    const { toks, placed } = weave(x, y, b);
    const made = a.copy(nodes(a, toks));
    note(b, made, toks, placed);
    return made;
  };
  // The words of two paragraphs together. placed: where each word of the new one is in what comes out.
  const weave = (x: Tok[], y: Tok[], b: PMNode | null) => {
    const toks: Tok[] = [], placed: number[] = new Array(y.length).fill(-1);
    let p = 0, q = 0;
    while (p < x.length && p < y.length && x[p].text === y[p].text) p++;
    while (q < x.length - p && q < y.length - p && x[x.length - 1 - q].text === y[y.length - 1 - q].text) q++;
    // “aa” to “aaa”: the new letter is the one beside the caret.
    const c = b && carets.find((k) => k.node === b);
    if (c && (p + q === x.length || p + q === y.length)) {
      let k = 0, seen = 0; while (k < y.length && seen < c.offset) seen += size(y[k++]);
      const more = Math.max(0, y.length - x.length), start = k - more;
      if (start >= 0 && start < p) { let ok = true; const left = Math.min(x.length, y.length) - start; for (let i = 0; i < left && ok; i++) ok = x[x.length - 1 - i].text === y[y.length - 1 - i].text; if (ok) { p = start; q = left; } }
    }
    type Run = [number, number];
    let pairs: [Run, Run][] = [[[p, x.length - q], [p, y.length - q]]];
    // Words that changed are changed as whole words: “colour”, not one letter of it.
    // Only their own new letters changed (writing with an input method does that at each key): that stays letter by letter.
    if (x.length - p - q > 0 && y.length - p - q > 0 && x.length + y.length < MOST && !x.slice(p, x.length - q).every(mine)) {
      const w = (t: Tok[]) => { const out: { key: string; from: number; to: number }[] = []; for (let i = 0; i < t.length;) { let j = i + 1; if (!t[i].atom && /[\p{L}\p{N}\p{M}]/u.test(t[i].text)) while (j < t.length && !t[j].atom && /[\p{L}\p{N}\p{M}’']/u.test(t[j].text)) j++; out.push({ key: t.slice(i, j).map((u) => u.text).join(''), from: i, to: j }); i = j; } return out; };
      const m = w(x), n = w(y), out: [Run, Run][] = [];
      let i = 0, j = 0;
      for (const [s, t] of [...shared(m.map((k) => k.key), n.map((k) => k.key)), [m.length, n.length] as [number, number]]) {
        if (s > i || t > j) out.push([[m[i]?.from ?? x.length, m[s]?.from ?? x.length], [n[j]?.from ?? y.length, n[t]?.from ?? y.length]]);
        i = s + 1; j = t + 1;
      }
      pairs = out;
    }
    let i = 0, j = 0;
    const keep = (to: number) => { for (; i < to; i++, j++) { if (!same(x[i].marks, y[j].marks)) { if (mine(x[i])) { toks.push(put(ins, y[j], !!x[i].marks.find((k) => k.type === ins)?.attrs.block)); placed[j] = toks.length - 1; continue; } refused = true; } toks.push(x[i]); placed[j] = toks.length - 1; } };
    for (const [[f, t], [g, h]] of pairs) {
      keep(f);
      j = g;
      const near = x[f - 1] ?? x[t], all = !!near && mine(near) && !!near.marks.find((k) => k.type === ins)?.attrs.block;
      for (; i < t; i++) {
        if (mine(x[i])) continue;
        // A picture or a note isn’t words: it can’t be crossed out, so it stays.
        if (x[i].atom) { refused = true; toks.push(x[i]); } else toks.push(gone(x[i]) ? x[i] : put(del, x[i], false));
      }
      const before = toks.length - 1;
      for (; j < h; j++) { if (y[j].atom && !SPACES.has(y[j].atom!.type.name)) refused = true; else toks.push(put(ins, y[j], all)); placed[j] = toks.length - 1; }
      // With nothing new, the caret waits before what was crossed out, ready to take out more.
      void before;
    }
    keep(x.length);
    return { toks, placed };
  };

  // The one paragraph in a block that is just that (a paragraph, a list item), and the block again round other words.
  const only = (n: PMNode): PMNode | null => (n.isTextblock ? (OWN_BLOCKS.has(n.type.name) ? n : null) : OWN_BLOCKS.has(n.type.name) && n.childCount === 1 ? only(n.child(0)) : null);
  const round = (n: PMNode, inner: PMNode): PMNode => (n.isTextblock ? inner : n.copy(Fragment.from(round(n.child(0), inner))));
  const plainText = (n: PMNode) => n.textBetween(0, n.content.size, '', '\ufffc');

  const cross = (n: PMNode): PMNode => {
    if (n.isTextblock) { const t = cut(n); if (t.some((k) => k.atom && !SPACES.has(k.atom.type.name))) refused = true; return n.copy(nodes(n, t.filter((k) => !mine(k)).map((k) => (gone(k) || k.atom ? k : put(del, k, false))))); }
    if (n.isLeaf || !n.childCount) { if (n.isAtom) refused = true; return n; }
    if (n.type.spec.tableRole) refused = true;
    return n.copy(Fragment.fromArray(kids(n).map(cross)));
  };

  // Paragraphs that were split, joined, pasted or taken out: their words in one run, with the breaks between them.
  const flow = (a: PMNode[], b: PMNode[], block: boolean): PMNode[] => {
    const x = a.map((n) => cut(only(n)!)), y = b.map((n) => cut(only(n)!));
    // What is shared at the start and the end, breaks and all.
    let i = 0, o = 0;
    for (;;) { if (o < x[i].length && o < y[i].length && x[i][o].text === y[i][o].text) o++; else if (o === x[i].length && o === y[i].length && i + 1 < x.length && i + 1 < y.length) { i++; o = 0; } else break; }
    let j = 0, u = 0;
    for (;;) {
      const s = x[x.length - 1 - j], t = y[y.length - 1 - j], room = (list: Tok[][], k: number) => list.length - 1 - k > i || list[i].length - u > o;
      if (u < s.length && u < t.length && s[s.length - 1 - u].text === t[t.length - 1 - u].text && room(x, j) && room(y, j)) u++;
      else if (u === s.length && u === t.length && x.length - 2 - j >= i && y.length - 2 - j >= i && (x.length - 2 - j > i || x[i].length >= o) && (y.length - 2 - j > i || y[i].length >= o)) { j++; u = 0; } else break;
    }
    const xe = x.length - 1 - j, ye = y.length - 1 - j; // the last paragraphs with anything different
    const tail = x[xe].slice(x[xe].length - u), head = x[i].slice(0, o), breaks = ye - i;
    const out = a.slice(0, i), end = a.slice(xe + 1);
    const taken = (k: number) => x[k].slice(k === i ? o : 0, k === xe ? x[k].length - u : undefined);
    const crossed = (list: Tok[]) => list.filter((t) => { if (t.atom && !SPACES.has(t.atom.type.name)) refused = true; return !mine(t); }).map((t) => (gone(t) || t.atom ? t : put(del, t, false)));
    const add = (list: Tok[], whole: boolean) => list.filter((t) => { const no = t.atom && !SPACES.has(t.atom.type.name); if (no) refused = true; return !no; }).map((t) => put(ins, t, whole));
    const make = (from: PMNode, toks: Tok[]) => { const p = only(from)!, made = p.copy(nodes(p, toks)); return { block: round(from, made), made }; };
    const caret = (n: PMNode, made: PMNode, before: number, f: (off: number) => number) => carets.forEach((c, k) => { if (c.node === only(n)) { let m = 0, seen = 0; const l = cut(c.node); while (m < l.length && seen < c.offset) seen += size(l[m++]); if (m >= before) at[k] = { node: made, offset: f(m) }; } });
    const wide = (toks: Tok[], n: number) => toks.slice(0, Math.max(0, n)).reduce((s, t) => s + size(t), 0);

    if (breaks <= 0) {
      // Taken out across paragraphs, or two of them joined. The breaks stay: nobody can suggest one away.
      if (xe > i && !taken(i).length && !taken(xe).length && xe === i + 1 && !(tail.length && tail.every(mine))) refused = true;
      const came = add(y[i].slice(o, y[i].length - u), false), pull = xe > i && tail.length > 0 && tail.every(mine);
      const first = [...head, ...crossed(taken(i)), ...came, ...(pull ? tail : xe === i ? tail : [])], f = make(a[i], first);
      caret(b[i], f.made, 0, (m) => wide(first, m <= o ? m : first.length - (pull || xe === i ? tail.length : 0) - came.length + Math.min(came.length, m - o)));
      out.push(f.block);
      for (let k = i + 1; k <= xe; k++) {
        const rest = k === xe && !pull ? tail : [], left = [...crossed(taken(k)), ...rest];
        if (!left.length && x[k].length) continue; // all of it was this person’s own
        if (!x[k].length && k < xe) continue; // an empty line
        out.push(make(a[k], left).block);
      }
      return [...out, ...end];
    }
    const fresh1 = (n: PMNode, toks: Tok[]) => { const m = make(n, toks); caret(n, m.made, 0, (k) => wide(toks, k)); return m.block; };
    const middle = (k: number) => fresh1(b[k], add(y[k], block));
    const none = Array.from({ length: xe - i + 1 }, (_, k) => taken(i + k)).every((t) => !t.length);
    if (!head.length && none && xe === i && tail.length && !tail.every(mine)) {
      // New lines before a paragraph: it stays as it is.
      for (let k = i; k < ye; k++) out.push(middle(k));
      const came = add(y[ye].slice(0, y[ye].length - u), false), all = [...came, ...tail], m = make(a[i], all);
      caret(b[ye], m.made, 0, (k) => wide(all, k));
      return [...out, m.block, ...end];
    }
    // A break in the middle: what came after it is crossed out here and suggested there.
    const came = add(y[i].slice(o), false), rest = xe === i ? crossed(tail) : [], first = [...head, ...crossed(taken(i)), ...came, ...rest], f = make(a[i], first);
    caret(b[i], f.made, 0, (m) => wide(first, m <= o ? m : first.length - rest.length - came.length + (m - o)));
    out.push(f.block);
    for (let k = i + 1; k <= xe; k++) { const left = crossed(k === xe ? [...taken(k), ...tail] : taken(k)); if (left.length || !x[k].length) out.push(make(a[k], left).block); }
    for (let k = i + 1; k < ye; k++) out.push(middle(k));
    const last = y[ye].slice(0, y[ye].length - u), moved = tail.filter((t) => !t.atom && !gone(t));
    out.push(fresh1(b[ye], add([...last, ...moved], block)));
    return [...out, ...end];
  };

  const pairable = (a: PMNode, b: PMNode) => a.type === b.type || (a.isTextblock && b.isTextblock);
  const one = (a: PMNode, b: PMNode, block: boolean): PMNode => {
    if (a === b || a.eq(b)) return a;
    if (a.isTextblock && b.isTextblock) return line(a, b, block);
    if (a.isLeaf || a.isAtom || a.type !== b.type) { refused = true; return a; }
    if (JSON.stringify(a.attrs) !== JSON.stringify(b.attrs)) { if (free(a)) return b.copy(Fragment.fromArray(many(kids(a), kids(b), a, block))); refused = true; }
    return a.copy(Fragment.fromArray(many(kids(a), kids(b), a, block)));
  };
  const many = (a: PMNode[], b: PMNode[], parent: PMNode, inFlow: boolean): PMNode[] => {
    const block = inFlow && HOLDS.has(parent.type.name);
    let s = 0, e = 0;
    while (s < a.length && s < b.length && (a[s] === b[s] || a[s].eq(b[s]))) s++;
    while (e < a.length - s && e < b.length - s && (a[a.length - 1 - e] === b[b.length - 1 - e] || a[a.length - 1 - e].eq(b[b.length - 1 - e]))) e++;
    const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), wrap = (m: PMNode[]) => [...a.slice(0, s), ...m, ...a.slice(a.length - e)];
    if (!x.length && !y.length) return a;
    if (x.length === y.length && x.every((n, i) => pairable(n, y[i]))) return wrap(x.map((n, i) => one(n, y[i], block)));
    // A table, a set of cards, the parts of an activity: its shape stays.
    if (parent.type.spec.tableRole || !(HOLDS.has(parent.type.name) || parent.type.spec.isolating || x.every((n) => n.isTextblock))) { refused = true; return a; }
    const ok = (m: PMNode[]) => { const f = Fragment.fromArray(m); if (parent.type.validContent(f)) return m; refused = true; return a; };
    if (x.every(free)) return ok(wrap(y.map((n) => fresh(n, block)).filter((n): n is PMNode => !!n)));
    if (x.length && y.length && x.every(only) && y.every(only)) {
      const words = (l: PMNode[]) => l.map((n) => plainText(only(n)!)).join('');
      // The same words in the same number of lines: only how they look or stand has changed.
      if (x.length === y.length && words(x) === words(y)) { refused = true; return a; }
      return ok(wrap(flow(x, y, block)));
    }
    if (x.length && x.map(plainText).join('') === y.map(plainText).join('')) { refused = true; return a; }
    // Anything else: what is the same stays, what went is crossed out where it was, and new paragraphs come after it.
    const key = (n: PMNode) => JSON.stringify(n.toJSON()), out: PMNode[] = [];
    let i = 0, j = 0;
    for (const [p, q] of [...shared(x.map(key), y.map(key)), [x.length, y.length] as [number, number]]) {
      const was1 = x.slice(i, p), now1 = y.slice(j, q);
      if (was1.length === now1.length && was1.every((n, k) => pairable(n, now1[k]))) out.push(...was1.map((n, k) => one(n, now1[k], block)));
      else out.push(...was1.filter((n) => !(free(n) && plainText(n))).map(cross), ...now1.map((n) => fresh(n, block)).filter((n): n is PMNode => !!n));
      if (p < x.length) out.push(x[p]);
      i = p + 1; j = q + 1;
    }
    return ok(wrap(out));
  };
  const doc = one(was, now, true);
  return { doc, refused, at };
}

/** Where a caret noted in a paragraph is in the finished text. */
export function placeOf(doc: PMNode, c: Caret | null): number | null {
  if (!c) return null;
  let found: number | null = null;
  doc.descendants((n, pos) => { if (n === c.node) found = pos + 1 + c.offset; return found === null; });
  return found;
}
