import { CLOSE, HOLDER, OPEN, closeOf, distance, field, held, holder, nameKey, optionsOf, protect, signs, split, typed, yesNo } from './syntax';
import { ALL_NAMES, formOf } from './forms';
import { INFO } from './formsTask';
import { merged } from './kept';
import { put } from './put';
import type { Attrs, Form, Node, Note, Reader, Setting } from './types';

// Reads the plain form: text becomes paragraphs, lists and tables as usual, and what is in curly brackets
// becomes the real elements. Nothing is lost: what we don’t know stays as it was typed, with a note.

export type ReadOptions = { id?: () => string; /** The element behind a “kept” code, if this lesson or this device has it. */ kept?: (code: string) => Node | null | undefined; /** The first element is read as one we have (kept.ts). */ first?: true };
type Found = { form: Form; raw: string; line: number; as: string };
/** The settings every element can have. */
export const KEPT: Setting = { n: 'kept', p: '__kept', t: 'text' };

let count = 0;
const someId = () => (Date.now() % 1e7).toString(36) + (count++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5);
const blank = (line: string) => !line.trim();
const paragraph = (content: Node[]): Node => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' });
const INLINE = new Set(['text', 'hardBreak', 'gap', 'choice', 'dropgap', 'picture', 'icon', 'sym', 'stress', 'ipa', 'subst', 'phonChart', 'phonCard', 'inlineMedia', 'mediaBrief', 'plink', 'activityRef', 'mention']);
export const isInline = (n: Node) => INLINE.has(n.type ?? '');

const ways = (s: Setting) => [s.n, ...(s.also ?? [])].map(nameKey);
/** What a setting’s words mean, or undefined when they mean nothing to it. */
export function valueOf(s: Setting, text: string, attrs: Attrs): unknown {
  if (s.read) return s.read(text, attrs);
  if (s.t === 'text') return field(text);
  if (s.t === 'flag') return yesNo(text);
  if (s.t === 'list') return optionsOf(text).map(field).filter((x, _i, all) => x || all.length > 1);
  if (s.t === 'number') { const m = /-?\d+(?:[.,]\d+)?/.exec(signs(text)); return m ? Number(m[0].replace(',', '.')) : undefined; }
  const key = nameKey(text), names = Object.entries(s.t);
  return (names.find(([k]) => nameKey(k) === key) ?? names.find(([, v]) => nameKey(String(v)) === key))?.[1];
}

export class PlainReader implements Reader {
  notes: Note[] = [];
  /** How many elements were read. */
  made = 0;
  private items: Found[] = [];
  private now = 1;
  private opts: ReadOptions;
  constructor(opts: ReadOptions = {}) { this.opts = opts; }
  id = () => this.opts.id?.() ?? someId();
  note = (line: number, text: string, as?: string) => { if (!this.notes.some((n) => n.line === line && n.text === text)) this.notes.push({ line, text, ...(as ? { typed: as } : {}) }); };

  /** Takes the elements out of a text and puts a holder where each one was. */
  hide(text: string, line = 1): string {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '\n') line++;
      // A block of code is text to look at, brackets and all.
      if (c === '`' && text.startsWith('```', i) && /(?:^|\n)[ \t]*$/.test(out)) {
        const end = text.indexOf('\n```', i + 3), stop = end < 0 ? text.length : end + 4;
        out += text.slice(i, stop); line += text.slice(i, stop).split('\n').length - 1; i = stop - 1;
        continue;
      }
      if (c !== '{' && c !== '[') { out += c; continue; }
      const twice = c === '{' && text[i + 1] === '{', from = i + (twice ? 1 : 0), shut = c === '{' ? '}' : ']';
      const head = /^\s*([^:;=|{}[\]\n]{1,70}?)\s*([:;\n}\]]|$)/.exec(text.slice(from + 1));
      const form = head ? formOf(head[1]) : undefined;
      // Square brackets are ordinary signs, so they need the name and its colon.
      if (!head || (c === '[' && (!form || head[2] !== ':'))) { out += c; continue; }
      const end = closeOf(text, from, c, shut);
      if (form && end >= 0 && (end - from < 60000)) {
        out += holder(this.items.length);
        this.items.push({ form, raw: text.slice(from + 1 + head[0].length - (head[2] === shut ? 1 : head[2] === '\n' || head[2] === ';' ? 1 : 0), end), line, as: typed(text.slice(i, end + 1)) });
        line += text.slice(i, end + 1).split('\n').length - 1;
        i = end + (twice && text[end + 1] === '}' ? 1 : 0);
        continue;
      }
      if (form) this.note(line, `This {${head[1].trim()}} has no closing bracket. Add } at its end.`, typed(text.slice(i, text.indexOf('\n', i) < 0 ? undefined : text.indexOf('\n', i))));
      else if (end >= 0 && head[2] !== '' && !HOLDER.test(head[1])) this.unknown(head[1], head[2], typed(text.slice(i, end + 1)), line);
      out += c;
    }
    return out;
  }
  /** What an element is, and how it was typed, before it is read. */
  formAt = (n: number) => this.items[n].form;
  typedAt = (n: number) => this.items[n].as;
  /** Names in brackets that mean nothing to us, with the nearest one that does. */
  unknownNames: { name: string; near: boolean }[] = [];
  private unknown(name: string, sign: string, as: string, line: number) {
    const key = nameKey(name);
    // Words in brackets are not always an element: only a name before a colon looks like one.
    if (!key || !/\p{L}/u.test(key) || key.split(' ').length > 6) return;
    let best = '', far = 99;
    for (const [k, form] of ALL_NAMES) {
      const d = distance(key, k) / Math.max(key.length, k.length) + (k.split(' ').some((w) => w.length > 3 && key.split(' ').includes(w)) ? -0.25 : 0);
      if (d < far) { far = d; best = form.eg; }
    }
    const near = far <= 0.4;
    if (sign !== ':' && !near) return;
    this.unknownNames.push({ name: signs(name).trim(), near });
    this.note(line, near ? `We don’t know “${signs(name).trim()}”, so we’ve kept your own text. Try ${shortly(best)}` : `We don’t know “${signs(name).trim()}”, so we’ve kept your own text. “Copy for your AI” has all the names you can use.`, as);
  }

  settings = (line: string, settings: Setting[], attrs: Attrs, set?: Set<string>): string => {
    const [first, ...rest] = split(line, /;/);
    let main = first;
    for (const part of rest) {
      const m = /^\s*([^:]*?)\s*(?::([\s\S]*))?$/.exec(part)!, key = nameKey(m[1]);
      let hit = settings.find((s) => ways(s).includes(key)), text: string | undefined = m[2];
      // “; winding path” or “; go back 2”: the value says which setting it is.
      if (!hit || (m[2] === undefined && hit.t !== 'flag')) {
        const own = settings.find((s) => s.bare && valueOf(s, part, attrs) !== undefined);
        if (own) { hit = own; text = part; }
      }
      const value = hit ? valueOf(hit, text ?? (typeof hit.t === 'object' && 'yes' in hit.t ? 'yes' : ''), attrs) : undefined;
      if (hit && value !== undefined) { put(attrs, hit.p, value); set?.add(hit.p); continue; }
      if (m[2] !== undefined && key && key.split(' ').length <= 3) this.note(this.now, hit ? `We don’t know “${field(m[2])}” for “${signs(m[1]).trim()}”, so it’s still in the text.` : `We don’t know the setting “${signs(m[1]).trim()}” here, so it’s still in the text.`);
      main += ';' + part;
    }
    return main.trim();
  };

  private item(n: number): Node[] {
    const { form, raw: whole, line } = this.items[n], was = this.now, raw = this.hide(whole, line);
    this.now = line;
    held.text = (k) => this.items[k].as;
    this.made++;
    // A sentence’s own element may run over a line; everything else has lines.
    const rows = split(form.inline ? raw.replace(/^\s*\n|\n\s*$/g, '').replace(/\s*\n\s*(?=;)/g, ' ') : raw, /\n/);
    const node = form.base(), attrs = (node.attrs ??= {}), set = new Set<string>();
    let head = rows[0], body: string[] | null = rows.length > 1 ? rows.slice(1) : null;
    if (form.inline && body) {
      // Options on lines of their own: “- at home”, “b) at work ✓”, and perhaps “correct: b” as a line too.
      const [start, ...sets] = split(head, /;/), lines = body.filter((x) => {
        const m = /^\s*;?\s*([^:=/|]{2,30}):/.exec(x), own = !!m && (form.settings ?? []).some((s) => ways(s).includes(nameKey(m[1])));
        if (own) sets.push(x.replace(/^\s*;/, ''));
        return !own;
      });
      const rest = [start, ...lines], one = rest.some((x) => /\s\/(\s|$)/.test(x)) || form.type.startsWith('mark:');
      head = [one ? rest.join(' ') : rest.map((x) => x.trim().replace(/^(?:[-•]\s+|[a-h][.)]\s+)/i, '')).filter(Boolean).join(' / '), ...sets].join(';');
      body = null;
    }
    if (body?.length && blank(body[body.length - 1])) body = body.slice(0, -1);
    const all = [...(form.settings ?? []), KEPT];
    // “{; setting}”: what follows the name can start with a setting.
    let main = this.settings(head, all, attrs, set);
    // A setting on a line of its own at the end, as some AI chats write it.
    while (body?.length) {
      const last = body[body.length - 1], m = /^\s*;?\s*([^:=/|]{2,30}):/.exec(last), hit = m && all.find((s) => ways(s).includes(nameKey(m[1])));
      if (!hit || form.rich) break;
      this.settings(';' + last.replace(/^\s*;/, ''), all, attrs, set);
      body = body.slice(0, -1);
    }
    const code = field(String(attrs.__kept ?? '')).toLowerCase();
    delete attrs.__kept;
    if (form.main && main) {
      const value = valueOf(form.main, main, attrs);
      if (value !== undefined) { put(attrs, form.main.p, value); set.add(form.main.p); main = ''; }
    }
    let made: Node | Node[] | void = undefined;
    const old = code ? this.opts.kept?.(code) : null;
    if (form.read) made = form.read({ main, body, line, set, kept: !!old || (!!this.opts.first && n === 0) }, node, this);
    else if (main) this.note(line, `We don’t know what “${field(main)}” means in {${form.n}}, so it was left out.`);
    let nodes = made ? (Array.isArray(made) ? made : [made]) : [node];
    if (code) {
      if (old) nodes = [merged(old, nodes)];
      else if (/^(picture|media|inlineMedia|mediaBrief|pdfBlock)$/.test(form.type)) this.note(line, `This ${form.n} isn’t in this lesson, so there’s an empty one in its place. Add it again.`);
      else if (form.type !== 'element' && form.type !== 'pdfBlock') this.note(line, `The words of this {${form.n}} are here, but not its pictures, sizes or extra settings. Add those again.`);
    }
    if (nodes[0]?.type === INFO) nodes = [{ ...nodes[0], attrs: { ...nodes[0].attrs, as: this.items[n].as, line } }];
    // An element with nothing behind it (a PDF, a form that is gone) has to stay as it was typed.
    if (!nodes.length || !nodes[0].type) nodes = [{ type: 'text', text: held.text(n) }];
    this.now = was;
    return nodes;
  }

  inline = (text: string): Node[] => {
    const out: Node[] = [];
    const add = (nodes: Node[], marks: Node['marks'] = []) => { for (const n of nodes) out.push(marks?.length ? { ...n, marks: [...(n.marks ?? []), ...marks] } : n); };
    const plain = (t: string) => { const s = signs(t); if (s) add([{ type: 'text', text: s }]); };
    let rest = text;
    while (rest) {
      let first: { at: number; m: RegExpExecArray; k: number } | null = null;
      for (const [k, [re]] of MARKS.entries()) { const m = re.exec(rest); if (m && (!first || m.index < first.at)) first = { at: m.index, m, k }; }
      if (!first) { plain(rest); break; }
      plain(rest.slice(0, first.at));
      const { m, k } = first;
      if (k === 0) add(this.item(Number(m[1])));
      else if (k === 1) add([{ type: 'hardBreak' }]);
      else {
        const mark = k === 2 && HOLDER.test(m[1]) ? [] : MARKS[k][1]!(m);
        add(k === 2 && mark.length ? [{ type: 'text', text: signs(m[1]) }] : this.inline(m[1]), mark);
      }
      rest = rest.slice(first.at + m[0].length);
    }
    return joined(out);
  };

  /** One line of text: a paragraph, or the elements that take a line of their own with the words around them. */
  private lineBlocks(text: string): Node[] {
    const out: Node[] = [];
    let words: Node[] = [];
    const flush = (always = false) => { const t = trimmed(words); if (t.length || always) out.push(paragraph(t)); words = []; };
    for (const n of this.inline(text)) if (isInline(n)) words.push(n); else { flush(); out.push(n); }
    if (words.length || !out.length) flush(!out.length);
    return out;
  }
  line = (text: string): Node[] => split(text, /(?:^|[ \t]+)\/\/(?=[ \t]|$)[ \t]*/).flatMap((x) => this.lineBlocks(x));

  blocks = (given: string[]): Node[] => {
    const least = Math.min(...given.filter((l) => !blank(l)).map((l) => /^[ \t]*/.exec(l)![0].length));
    const lines = Number.isFinite(least) && least ? given.map((l) => l.slice(least)) : given;
    const out: Node[] = [];
    let gap = 0;
    for (let i = 0; i < lines.length;) {
      const line = lines[i];
      if (blank(line)) { gap++; i++; continue; }
      if (out.length) for (let n = 1; n < gap; n++) out.push({ type: 'paragraph' });
      gap = 0;
      let m: RegExpExecArray | null;
      if (/^\s*```/.test(line)) {
        let j = i + 1;
        while (j < lines.length && !/^\s*```/.test(lines[j])) j++;
        out.push({ type: 'codeBlock', content: [{ type: 'text', text: typed(lines.slice(i + 1, j).join('\n')) }] });
        i = j + 1;
      } else if (/^\s*(?:-{3,}|(?:\*\s*){3,})\s*$/.test(line)) { out.push({ type: 'horizontalRule' }); i++; }
      else if ((m = /^\s*#{1,6}\s+(.*?)\s*#*$/.exec(line))) { const content = trimmed(this.inline(m[1])); out.push({ type: 'heading', attrs: { level: 3 }, ...(content.length ? { content } : {}) }); i++; }
      else if (/^\s*#{2,6}\s*$/.test(line)) { out.push({ type: 'heading', attrs: { level: 3 } }); i++; }
      else if (/^\s*>/.test(line)) {
        let j = i;
        while (j < lines.length && /^\s*>/.test(lines[j])) j++;
        const inside = this.blocks(lines.slice(i, j).map((l) => l.replace(/^\s*> ?/, '')));
        out.push({ type: 'blockquote', content: inside.length ? inside : [{ type: 'paragraph' }] });
        i = j;
      } else if (/^\s*\|.*\|\s*$/.test(line) || (line.includes('|') && RULE.test(lines[i + 1] ?? ''))) {
        let j = i;
        while (j < lines.length && lines[j].includes('|')) j++;
        out.push(this.table(lines.slice(i, j)));
        i = j;
      } else if (LIST.test(line)) {
        let j = i + 1;
        // A blank line between points belongs to the list; one before ordinary text ends it.
        while (j < lines.length && (LIST.test(lines[j]) || /^\s{2,}\S/.test(lines[j]) || (blank(lines[j]) && j + 1 < lines.length && (LIST.test(lines[j + 1]) && sameList(line, lines[j + 1]) || /^\s{2,}\S/.test(lines[j + 1]))))) j++;
        out.push(...this.list(lines.slice(i, j).filter((l) => !blank(l))));
        i = j;
      } else { out.push(...this.lineBlocks(line)); i++; }
    }
    if (out.length) for (let n = 1; n < gap; n++) out.push({ type: 'paragraph' });
    return out;
  };

  private list(lines: string[]): Node[] {
    const out: Node[] = [];
    let list: Node | null = null, kind = '';
    for (let i = 0; i < lines.length;) {
      const m = LIST.exec(lines[i])!;
      const type = /\d/.test(m[2]) ? 'orderedList' : 'bulletList', indent = m[1].length;
      if (!list || kind !== type) { kind = type; const start = type === 'orderedList' ? parseInt(m[2], 10) : 1; list = { type, ...(start !== 1 ? { attrs: { start } } : {}), content: [] }; out.push(list); }
      let j = i + 1;
      while (j < lines.length && /^\s*/.exec(lines[j])![0].length > indent) j++;
      const own = this.lineBlocks(m[3].replace(/^\[[ x]\]\s+/i, '')), under = lines.slice(i + 1, j);
      const item = own[0]?.type === 'paragraph' ? own : [{ type: 'paragraph' }, ...own];
      if (under.length) {
        const first = under.findIndex((l) => LIST.test(l)), cut = first < 0 ? under.length : first;
        for (const l of under.slice(0, cut)) item.push(...this.lineBlocks(l.trim()));
        if (first >= 0) { const least = Math.min(...under.slice(cut).map((l) => /^\s*/.exec(l)![0].length)); item.push(...this.list(under.slice(cut).map((l) => l.slice(least)).map((l) => (LIST.test(l) ? l : '- ' + l.trim())))); }
      }
      list.content!.push({ type: 'listItem', content: item });
      i = j;
    }
    return out;
  }

  table(lines: string[]): Node {
    const cells = (l: string) => split(l.trim().replace(/^\|/, '').replace(/\|$/, ''), /\|/).map((c) => c.trim());
    const at = lines.findIndex((l) => RULE.test(l)), rows = lines.filter((l) => !RULE.test(l)).map(cells), wide = Math.max(...rows.map((r) => r.length));
    return {
      type: 'table', attrs: { fit: 'page', look: 'simple' },
      content: rows.map((r, n) => ({ type: 'tableRow', content: Array.from({ length: wide }, (_, k) => { const inside = this.line((r[k] ?? '').replace(/<br\s*\/?>/gi, ' // ')); return { type: n === 0 && at === 1 ? 'tableHeader' : 'tableCell', content: inside.length ? inside : [{ type: 'paragraph' }] }; }) })),
    };
  }
}

const RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const LIST = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/;
const sameList = (a: string, b: string) => /\d/.test(LIST.exec(a)![2]) === /\d/.test(LIST.exec(b)![2]);
const shortly = (eg: string) => { const [first, second] = eg.split('\n'); return second === undefined ? `${first}.` : `${first} with each line below it, then }.`; };

// Formatting, as it is written in Markdown (and the few HTML tags AI chats use).
const mark = (type: string, attrs?: Attrs) => [{ type, ...(attrs ? { attrs } : {}) }];
const MARKS: [RegExp, ((m: RegExpExecArray) => { type: string; attrs?: Attrs }[]) | null][] = [
  [new RegExp(`${OPEN}(\\d+)${CLOSE}`), null],
  [/<br\s*\/?>/i, null],
  [/`([^`\n]+)`/, () => mark('code')],
  [/\[([^\]\n]+)\]\(\s*(https?:\/\/[^\s)]+|mailto:[^\s)]+)\s*(?:"[^"]*")?\)/i, (m) => mark('link', { href: signs(m[2]) })],
  [/\*\*\*(?=\S)([^*]+?)(?<=\S)\*\*\*/, () => [...mark('bold'), ...mark('italic')]],
  [/\*\*(?=[^\s*])(.+?)(?<=\S)\*\*(?!\*)/, () => mark('bold')],
  [/(?<![\p{L}\p{N}_])__(?=[^\s_])(.+?)(?<=[^\s_])__(?![\p{L}\p{N}_])/u, () => mark('bold')],
  [/<(?:b|strong)>(.+?)<\/(?:b|strong)>/i, () => mark('bold')],
  [/(?<![\p{L}\p{N}*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\p{L}\p{N}*])/u, () => mark('italic')],
  [/(?<![\p{L}\p{N}_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\p{L}\p{N}_])/u, () => mark('italic')],
  [/<(?:i|em)>(.+?)<\/(?:i|em)>/i, () => mark('italic')],
  [/<u>(.+?)<\/u>/i, () => mark('underline')],
  [/~~(?=\S)(.+?)(?<=\S)~~/, () => mark('strike')],
  [/==(?=[^\s=])(.+?)(?<=[^\s=])==/, () => mark('highlight')],
];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
/** Text side by side with the same formatting is one piece. */
export function joined(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (const n of nodes) {
    const last = out[out.length - 1];
    if (n.type === 'text' && last?.type === 'text' && same(n.marks, last.marks)) out[out.length - 1] = { ...last, text: (last.text ?? '') + n.text };
    else out.push(n);
  }
  return out;
}
/** Without the spaces at the ends of a line. */
export function trimmed(nodes: Node[]): Node[] {
  const out = [...nodes];
  while (out[0]?.type === 'text') { const text = out[0].text!.replace(/^\s+/, ''); if (text) { out[0] = { ...out[0], text }; break; } out.shift(); }
  while (out[out.length - 1]?.type === 'text') { const n = out[out.length - 1], text = n.text!.replace(/\s+$/, ''); if (text) { out[out.length - 1] = { ...n, text }; break; } out.pop(); }
  return out;
}

// These carry an id of their own: a question without one would show its answer to learners.
const HAS_ID = new Set(['picture', 'gap', 'mcq', 'choice', 'dropgap', 'match', 'order', 'writing', 'pq', 'survey', 'flashDeck', 'miniGame', 'randomPick', 'communicativeActivity', 'board', 'drawBoard', 'timeline', 'chart', 'map', 'calendar', 'clock', 'cueCards', 'mediaBrief', 'picturePanels', 'diagram', 'diagramCell', 'subTask', 'speakingPractice', 'pronunciation', 'upload', 'collab', 'investigation', 'classroomGame', 'gameBlock', 'tt', 'reflect']);
export const withIds = (nodes: Node[], id: () => string): Node[] => nodes.map((n) => {
  const need = HAS_ID.has(n.type ?? '') && !n.attrs?.id, key = n.type === 'collab' && !n.attrs?.docKey;
  return need || key || n.content ? { ...n, ...(need || key ? { attrs: { ...n.attrs, ...(need ? { id: id() } : {}), ...(key ? { docKey: id() + id() } : {}) } } : {}), ...(n.content ? { content: withIds(n.content, id) } : {}) } : n;
});
/** A word bank written with every word in it keeps only the words that aren’t the answer to a gap. */
export function settled(content: Node[]): Node[] {
  const answers: string[] = [], find = (nodes: Node[]) => { for (const n of nodes) { if (n.type === 'dropgap') answers.push(String(n.attrs?.answer ?? '').toLowerCase()); find(n.content ?? []); } };
  const fix = (nodes: Node[]): Node[] => nodes.map((n) => {
    if (n.type === 'wordbank' && n.attrs?.__all) { const { __all: _, ...attrs } = n.attrs, left = [...answers]; return { ...n, attrs: { ...attrs, extras: (attrs.extras as string[]).filter((x) => { const i = left.indexOf(x.toLowerCase()); if (i >= 0) left.splice(i, 1); return i < 0; }) } }; }
    return n.content ? { ...n, content: fix(n.content) } : n;
  });
  find(content);
  return fix(content);
}
/** The elements and text in a piece of plain text (no tasks): what a teacher pastes inside a task. */
export function readBlocks(text: string, opts: ReadOptions = {}): { content: Node[]; notes: Note[]; made: number; near: boolean } {
  const r = new PlainReader(opts), content = r.blocks(r.hide(protect(text)).split('\n')).map((n) => {
    if (n.type !== INFO) return n;
    r.note(n.attrs!.line, 'Labels, versions, settings and teacher’s notes go with a whole task, so put them under the task’s # title. We’ve kept your own text on this line.');
    return paragraph([{ type: 'text', text: n.attrs!.as }]);
  });
  return { content: withIds(settled(content), r.id), notes: r.notes, made: r.made, near: r.unknownNames.some((x) => x.near) };
}
