import { formFor, formOf } from './forms';
import { again, findKept, keptCode } from './kept';
import { at } from './put';
import { PlainReader, isInline } from './read';
import { sameContent, sameNode, usualOf } from './same';
import { fieldWords, protect, words, type Care } from './syntax';
import type { Attrs, Form, Node, Setting, Writer } from './types';

// Writes a task’s content as plain text. Every element is read back straight away: if anything in it isn’t the
// same (a picture, a drawing, a setting with no words for it), it gets a “kept” code, and the code brings it back.

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Brackets in ordinary words, like “{name}”, need a sign before them only if they could be read as an element. */
function likeElement(text: string): boolean {
  let depth = 0;
  for (const c of text) { if (c === '{') depth++; else if (c === '}' && --depth < 0) return true; }
  return depth !== 0 || [...text.matchAll(/\{\s*([^:;|{}\n]{1,70})/g)].some((m) => !!formOf(m[1])) || /\{[^{}]*:/.test(text);
}
/** Attributes laid over the usual ones, inside settings too. */
const over = (usual: Attrs, own: Attrs): Attrs => { const out: Attrs = { ...usual }; for (const [k, v] of Object.entries(own)) out[k] = v && usual[k] && typeof v === 'object' && !Array.isArray(v) && typeof usual[k] === 'object' && !Array.isArray(usual[k]) ? over(usual[k], v) : v ?? usual[k]; return out; };
const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

function valueText(s: Setting, value: unknown, attrs: Attrs, w: Writer): string | null {
  if (s.write) return s.write(value, attrs);
  if (s.t === 'text') return typeof value === 'object' ? null : w.field(value);
  if (s.t === 'flag') return value ? '' : 'no';
  if (s.t === 'number') return typeof value === 'number' ? String(value) : null;
  if (s.t === 'list') return Array.isArray(value) && value.every((x) => typeof x !== 'object') ? w.list(value) : null;
  const name = Object.entries(s.t).find(([, v]) => eq(v, value))?.[0] ?? null;
  return name === 'yes' ? '' : name;
}

const MARKDOWN: Record<string, (inner: string, mark: Attrs, care: Care) => string> = {
  bold: (t, _, care) => (care === 2 ? `<b>${t}</b>` : `**${t}**`), italic: (t, _, care) => (care === 2 ? `<i>${t}</i>` : `*${t}*`), strike: (t) => `~~${t}~~`, code: (t) => `\`${t}\``,
};
const OUTER = ['link', 'definition', 'highlight', 'textColor', 'glabel', 'inton', 'sstress', 'speechSound', 'underline', 'bold', 'italic', 'strike', 'code'];

class PlainWriter implements Writer {
  care: Care;
  private inItem: boolean;
  private texts: Map<Node, string>;
  constructor(care: Care, inItem: boolean, texts: Map<Node, string>) { this.care = care; this.inItem = inItem; this.texts = texts; }

  field = (text: unknown) => fieldWords(String(text ?? ''), this.care, likeElement(String(text ?? '')));
  list = (values: unknown[]) => values.map((v) => this.field(v)).join(' / ');

  private leaf(n: Node): string {
    if (n.type === 'text') return words(n.text ?? '', this.care, this.inItem, likeElement(n.text ?? ''));
    if (n.type === 'hardBreak') return '{new line}';
    return this.element(n);
  }
  private wrap(mark: { type: string; attrs?: Attrs }, inner: string, nodes: Node[]): string {
    const lead = /^\s*/.exec(inner)![0], tail = inner.length > lead.length ? /\s*$/.exec(inner)![0] : '', core = inner.slice(lead.length, inner.length - tail.length);
    if (!core) return inner;
    if (mark.type === 'code') return `${lead}\`${nodes.map((n) => n.text ?? '').join('').trim().replace(/[{}\\]/g, '\\$&')}\`${tail}`;
    if (mark.type === 'link' && /^(https?:\/\/|mailto:)[^\s()]+$/i.test(mark.attrs?.href ?? '')) return `${lead}[${core}](${mark.attrs!.href})${tail}`;
    if (mark.type === 'highlight' && (mark.attrs?.color ?? 'yellow') === 'yellow') return `${lead}==${core}==${tail}`;
    if (MARKDOWN[mark.type]) return `${lead}${MARKDOWN[mark.type](core, mark.attrs ?? {}, this.care)}${tail}`;
    const form = formFor({ type: 'mark:' + mark.type });
    if (!form) return inner;
    const attrs = mark.type === 'definition' ? (mark.attrs?.data ?? {}) : mark.attrs ?? {}, usual: Attrs = { color: mark.type === 'highlight' ? 'yellow' : 'grey', s: mark.type === 'inton' ? 'arrow' : mark.type === 'sstress' ? 'dot' : 'cross', shape: 'circle', tone: 'accent', at: 'above', l: 'strong' };
    return `${lead}{${form.n}: ${this.inItem || this.care ? core : core.replace(/(?<!\\);/g, '\\;')}${this.settings(attrs, usual, form.settings ?? [])}}${tail}`;
  }
  private runs(nodes: Node[]): string {
    let out = '';
    for (let i = 0; i < nodes.length;) {
      const marks = nodes[i].marks ?? [];
      if (!marks.length) { out += this.leaf(nodes[i]); i++; continue; }
      const has = (n: Node, m: Attrs) => (n.marks ?? []).some((x) => x.type === m.type && eq(x.attrs, m.attrs));
      const far = (m: Attrs) => { let j = i; while (j < nodes.length && has(nodes[j], m)) j++; return j; };
      const first = [...marks].sort((a, b) => far(b) - far(a) || OUTER.indexOf(a.type) - OUTER.indexOf(b.type))[0], end = far(first), part = nodes.slice(i, end).map((n) => ({ ...n, marks: n.marks!.filter((m) => m.type !== first.type) }));
      // An element keeps the text it has without its formatting.
      part.forEach((n, k) => { const was = this.texts.get(nodes[i + k]); if (was !== undefined) this.texts.set(n, was); });
      out += this.wrap(first, first.type === 'code' ? part.map((n) => n.text ?? '').join('') : this.runs(part), part);
      i = end;
    }
    return out;
  }
  inline = (nodes: Node[] | undefined): string => this.runs(nodes ?? []);
  line = (blocks: Node[] | undefined): string => (blocks ?? []).map((b) => (b.type === 'paragraph' ? this.inline(b.content).trim() : this.element(b))).join(' // ').trim();

  private items(list: Node, indent: string): string[] {
    let n = Number(list.attrs?.start ?? 1);
    return (list.content ?? []).flatMap((item) => {
      const sign = list.type === 'orderedList' ? `${n++}.` : '-', inner = indent + ' '.repeat(sign.length + 1), [first, ...rest] = item.content ?? [];
      const lines = [`${indent}${sign} ${first?.type === 'paragraph' ? this.inline(first.content).trim() : ''}`.trimEnd()];
      for (const b of first && first.type !== 'paragraph' ? [first, ...rest] : rest) lines.push(...(b.type === 'bulletList' || b.type === 'orderedList' ? this.items(b, inner) : [inner + (b.type === 'paragraph' ? this.inline(b.content).trim() : this.element(b))]));
      return lines.length === 1 && lines[0] === `${indent}${sign}` ? [`${indent}${sign} `] : lines;
    });
  }
  /** One block on lines of its own, before it is checked. */
  raw(b: Node): string {
    if (b.type === 'paragraph') return this.inline(b.content).trim();
    if (b.type === 'heading' && (b.attrs?.level ?? 1) === 3) return `### ${this.inline(b.content).trim()}`.trimEnd();
    if (b.type === 'bulletList' || b.type === 'orderedList') return this.items(b, '').join('\n');
    if (b.type === 'horizontalRule') return '---';
    if (b.type === 'blockquote') return this.blocks(b.content).split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
    if (b.type === 'codeBlock') return '```\n' + (b.content ?? []).map((n) => n.text ?? '').join('') + '\n```';
    if (b.type === 'table') return tableText(b, this);
    return this.element(b);
  }
  /** One block, written so that it reads back the same. */
  private block(b: Node): string {
    const known = this.texts.get(b);
    if (known !== undefined) return known;
    if (!NATIVE.has(b.type ?? '')) return this.element(b);
    for (const care of [0, 1, 2] as Care[]) {
      const w = new PlainWriter(care, this.inItem, this.texts), text = w.raw(b);
      if (reads(text, [b])) { this.texts.set(b, text); return text; }
    }
    // A table with colours or merged cells, a list that starts with letters: its own brackets, and what they can’t say is kept.
    const text = b.type === 'paragraph' || !formFor(b) ? new PlainWriter(1, this.inItem, this.texts).raw(b) : this.element(b);
    this.texts.set(b, text);
    return text;
  }
  blocks = (blocks: Node[] | undefined): string => {
    let out = '', gap = 0, last: Node | null = null;
    for (const b of blocks ?? []) {
      if (b.type === 'paragraph' && !b.content?.length) { gap++; continue; }
      let text = this.block(b);
      // Two lists of the same kind one after the other would read as one.
      if (last && b.type === last.type && LIST.has(b.type ?? '') && !text.startsWith('{')) text = `{${formFor(b)!.n}:\n${text}\n}`;
      if (last) out += last.type === 'paragraph' && (b.type === 'paragraph' || LIST.has(b.type ?? '')) && !gap ? '\n' : '\n'.repeat(gap + 2);
      out += text; gap = 0; last = b;
    }
    return last && gap ? out + '\n'.repeat(gap + 1) : out;
  };

  settings = (attrs: Attrs, base: Attrs, settings: Setting[]): string => {
    let out = '';
    const done = new Set<string>();
    for (const s of settings) {
      if (s.p.startsWith('__') || done.has(s.p)) continue;
      const value = at(attrs, s.p), was = at(base, s.p);
      if (!s.always && ((eq(value, was) && !s.always) || (empty(value) && empty(was)) || (value === false && was === undefined) || value === undefined)) continue;
      const text = valueText(s, value, attrs, this);
      if (text === null) continue;
      done.add(s.p);
      out += text === '' && s.t !== 'text' ? `; ${s.n}` : s.bare ? `; ${text}` : `; ${s.n}: ${text}`;
    }
    return out;
  };

  /** An element in its brackets. Care, and a code for what the words can’t say, are worked out once. */
  element(n: Node): string {
    const known = this.texts.get(n);
    if (known !== undefined) return known;
    const form = formFor(n);
    let text: string | null = null;
    if (form) for (const care of [0, 1, 2] as Care[]) { const t = this.form(form, n, care); if (reads(t, [n])) { text = t; break; } }
    if (text === null) text = this.form(form ?? null, n, 1, keptCode(n));
    this.texts.set(n, text);
    return text;
  }
  form(form: Form | null, n: Node, care: Care, code?: string): string {
    if (!form) return `{element: ${NAMES[n.type ?? ''] ?? 'from this lesson'}; kept: ${code}}`;
    const w = new PlainWriter(care, true, this.texts), made = form.base(), base = { ...made, attrs: over(usualOf(n.type ?? ''), made.attrs ?? {}) }, attrs = n.attrs ?? {};
    const own = form.write?.(n, w, base);
    let main = own?.main ?? '';
    const mainPath = form.main?.p;
    if (!main && form.main && !(own && 'main' in own)) { const v = at(attrs, form.main.p); if (!empty(v) && (form.main.always || !eq(v, at(base.attrs, form.main.p)))) main = valueText(form.main, v, attrs, w) ?? ''; }
    const rest = w.settings(attrs, base.attrs, (form.settings ?? []).filter((s) => !own?.done?.includes(s.p) && (s.p !== mainPath || (own && 'main' in own && !main))));
    const head = `{${form.n}${main ? (main.startsWith(';') ? main : `: ${main}`) : ''}${own?.after ?? ''}${rest}${code ? `; kept: ${code}` : ''}`;
    // A new element with nothing in it yet needs its name only.
    if (!code && sameNode(n, made) && !/[\p{L}\p{N}]/u.test(head.slice(form.n.length + 1) + (own?.lines ?? []).join(''))) return `{${form.n}}`;
    if (!own?.lines) return `${head}}`;
    // A colon shows that lines follow, unless something already stands after the name.
    return `${head}${head === `{${form.n}` ? ':' : ''}\n${own.lines.join('\n')}${own.lines.length ? '\n' : ''}}`;
  }
}
const LIST = new Set(['bulletList', 'orderedList']);
const NATIVE = new Set(['paragraph', 'heading', 'bulletList', 'orderedList', 'horizontalRule', 'blockquote', 'codeBlock', 'table']);
const NAMES: Record<string, string> = { image: 'picture', activityRef: 'link to an activity', bankLink: 'link to a bank', storyboard: 'storyboard', investigation: 'language investigation', classroomGame: 'class game', gameBlock: 'game', mcq: 'multiple choice', mention: 'name' };

function tableText(node: Node, w: Writer): string { return formFor(node)!.write!(node, w, node)!.lines!.join('\n'); }

/** Whether a text reads back as this content. */
function reads(text: string, content: Node[]): boolean {
  const r = new PlainReader({ kept: (code) => findKept(content, code) }), made = r.blocks(r.hide(protect(text)).split('\n'));
  const inline = content.length === 1 && isInline(content[0]);
  return sameContent(inline ? [{ type: 'paragraph', content }] : content, made);
}
again.read = (n) => {
  const w = new PlainWriter(1, false, new Map()), text = w.form(formFor(n) ?? null, n, 1);
  const r = new PlainReader({ first: true, kept: (code) => findKept(n.content ?? [], code) }), made = r.blocks(r.hide(protect(text)).split('\n'));
  return made.length === 1 && made[0].type === 'paragraph' && isInline(n) ? made[0].content ?? [] : made;
};

/** A task’s content (or a piece of it) as plain text. */
export function writeBlocks(content: Node[] | undefined): string {
  const blocks = content ?? [], inline = blocks.length > 0 && blocks.every((n) => isInline(n));
  return new PlainWriter(0, false, new Map()).blocks(inline ? [{ type: 'paragraph', content: blocks }] : blocks);
}
/** One line of words with their formatting, as in an instruction. */
export const writeInline = (content: Node[] | undefined): string => writeBlocks([{ type: 'paragraph', content: content ?? [] }]);
/** The settings of a whole task, without the first “;”. */
export const writeTaskSettings = (attrs: Attrs, settings: Setting[]) => new PlainWriter(0, true, new Map()).settings(attrs, { layout: 'single' }, settings).replace(/^; /, '');
export { keptCode };
