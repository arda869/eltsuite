import { suiteScriptSafeMeta } from '../src/lib/suiteScriptMeta';
import { calAttrs, calDays, WEEKDAYS, type CalSlot } from '../src/lib/calendar';
import { isPair, pairFree } from '../src/lib/calendarPair';
import { briefOf, type MediaBrief } from '../src/lib/mediaBrief';
import { questionLabel, SUITE_SCRIPT_HEADER, type SuiteScriptTypes } from '../src/lib/suiteScript';
import type { SuiteScriptActivityDraft, SuiteScriptBundle, SuiteScriptTaskDraft } from '../src/lib/suiteScriptBundle';
import type { JSONContent } from '@tiptap/react';

function makeCommand(b: MediaBrief): string {
  const fields = Object.entries(b).filter(([, v]) => !(v === '' || (Array.isArray(v) && !v.length))).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `@make(${fields.join(', ')})`;
}

// The older text form (“SuiteScript v1”), written as ELT Suite wrote it until December 2026. The app only reads it
// now (src/lib/oldScript.ts). The tests write it here to check that everything teachers kept in it still reads.
const CHART_OPTIONAL = ['horizontal', 'min', 'max', 'step', 'unit', 'xLabel', 'yLabel', 'footnote', 'showValues', 'palette'] as const;
const MAP_ITEM_KEYS = new Set(['kind', 'x', 'y', 'w', 'h', 'points', 'label', 'icon', 'fill', 'dashed', 'rotation', 'iconStyle', 'iconColor', 'style', 'pattern', 'entries', 'panel']);
const MAP_OPTIONAL = ['ink', 'paper', 'showBorder', 'panels'] as const;
// Calendars: the view, the dates or an undated week, the times, the events and blanks, and how
// learners answer. Answers stay under teacherOnly. Days are written as a teacher would say them:
// a date for a dated calendar, a weekday for an undated week, a number for an undated month.
const dayName = (a: ReturnType<typeof calAttrs>, day: number): string | number => {
  const d = calDays(a)[day];
  if (a.start && d?.date) return d.date.toISOString().slice(0, 10);
  if (a.view === 'month') return day + 1;
  return a.view === 'day' ? WEEKDAYS[(a.weekday || 0) % 7] : WEEKDAYS[day % 7];
};

const encoded = (value: unknown) => JSON.stringify(value);

const command = (name: string, value: unknown) => `@${name}(${encoded(value)})`;

const quoteLiteral = (value: string) => value.replace(/@/g, '@@');

// Native elements can contain tables, timelines and nested question settings.
// Keep small commands compact, but show larger structures one field per line so
// teachers can read and fold them without changing their underlying data.
function nativeCommand(name: 'element' | 'question', node: JSONContent, label?: string): string {
  const prefix = label === undefined ? '' : `type: ${encoded(label)}, `;
  const compact = `@${name}(${prefix}data: ${encoded(node)})`;
  if (compact.length <= 110) return compact;
  // Long elements open on readable lines, the way Format lays them out.
  return prettyCommand(compact, true) ?? compact;
}

function fileCommand(node: JSONContent): string {
  const name = node.type === 'picture' ? 'image' : node.type === 'pdfBlock' ? 'pdf' : node.type === 'collab' ? 'collab' : node.attrs?.kind === 'video' ? 'video' : 'audio';
  const meta = suiteScriptSafeMeta(node);
  const fields = [encoded(node.attrs?.suiteRef)];
  if (node.type === 'inlineMedia') fields.push('inline: true');
  if (Object.keys(meta).length) fields.push(`meta: ${encoded(meta)}`);
  if (node.content?.length) fields.push(`content: ${encoded(node.content)}`);
  return `@${name}(${fields.join(', ')})`;
}

function inline(nodes: JSONContent[], labels: SuiteScriptTypes): string {
  return nodes.map(node => {
    if (node.type === 'text') {
      const text = node.text ?? '';
      const marks = node.marks ?? [];
      if (!marks.length) return quoteLiteral(text);
      if (marks.length === 1 && ['bold', 'italic', 'underline', 'strike'].includes(marks[0].type ?? '') && !marks[0].attrs) return command(marks[0].type!, text);
      return `@marked(text: ${encoded(text)}, marks: ${encoded(marks)})`;
    }
    if (node.type === 'hardBreak') return '@break()';
    if (node.type === 'mediaBrief') return makeCommand(briefOf(node.attrs?.brief as Record<string, unknown>));
    if (node.type === 'stress' && Array.isArray(node.attrs?.syllables) && node.attrs.syllables.length > 0 && (node.attrs.style ?? 'box') === 'box') return `@stress(${node.attrs.syllables.map(encoded).join(', ')}, stressed: ${Number(node.attrs.stressed ?? 0) + 1})`;
    if (node.attrs?.suiteRef && ['media', 'inlineMedia', 'picture', 'pdfBlock', 'collab'].includes(node.type ?? '')) {
      return fileCommand(node);
    }
    const label = questionLabel(node, labels);
    if (label) {
      return nativeCommand('question', node, label);
    }
    if (node.type === 'media' || node.type === 'inlineMedia') {
      const kind = node.attrs?.kind === 'video' ? 'video' : 'audio';
      return `@${kind}(data: ${encoded(node)})`;
    }
    return nativeCommand('element', node);
  }).join('');
}

function block(node: JSONContent, labels: SuiteScriptTypes): string {
  // A copied native file keeps its checked reference in suiteRef. Do not emit
  // its class-owned media ID, document key or URL through generic JSON.
  if (node.attrs?.suiteRef && ['media', 'inlineMedia', 'picture', 'pdfBlock', 'collab'].includes(node.type ?? '')) {
    return fileCommand(node);
  }
  if (node.type === 'timeline') {
    const attrs = node.attrs ?? {};
    const marks = Array.isArray(attrs.items) ? attrs.items as Record<string, unknown>[] : [];
    const markLines = marks.map(mark => {
      const fields = ['kind', 'x', 'x2', 'label', 'side', 'color', 'count']
        .filter(key => mark[key] !== undefined)
        .map(key => `${key}: ${encoded(mark[key])}`);
      return `    { ${fields.join(', ')} }`;
    });
    const marksText = markLines.length ? `[\n${markLines.join(',\n')}\n  ]` : '[]';
    return `@timeline(\n  title: ${encoded(attrs.title ?? '')},\n  sentence: ${encoded(attrs.sentence ?? '')},\n  now: ${encoded(attrs.now ?? 600)},\n  showNow: ${encoded(attrs.showNow ?? true)},\n  ends: ${encoded(attrs.ends ?? true)},\n  marks: ${marksText}\n)`;
  }
  if (node.type === 'chart' || node.type === 'map') return figureCommand(node);
  if (node.type === 'calendar') return calendarCommand(node);
  if (node.type === 'paragraph') {
    const children = node.content ?? [];
    // A lone generic @element would otherwise be read as a block, losing its
    // paragraph wrapper (and making an inline node invalid in Tiptap).
    if (children.length === 1 && inline(children, labels).startsWith('@element(')) return nativeCommand('element', node);
    return inline(children, labels);
  }
  if (node.type === 'heading' && node.content?.every(child => child.type === 'text' && !child.marks)) return node.attrs?.level === 1 ? command('heading', (node.content ?? []).map(child => child.text ?? '').join('')) : command('heading', { level: node.attrs?.level ?? 1, text: (node.content ?? []).map(child => child.text ?? '').join('') });
  if ((node.type === 'bulletList' || node.type === 'orderedList') && !node.attrs && node.content?.every(child => child.type === 'listItem' && child.content?.length === 1 && child.content[0].type === 'paragraph')) {
    const name = node.type === 'bulletList' ? 'bullet' : 'numbered';
    return node.content.map(child => `@${name}(data: ${encoded(child)})`).join('\n');
  }
  const label = questionLabel(node, labels);
  if (label) return nativeCommand('question', node, label);
  if (['gap', 'choice', 'mcq', 'pack', 'communicativeActivity'].includes(node.type ?? '')) return inline([node], labels);
  return nativeCommand('element', node);
}

// Values as a teacher would write them: { x: 0.2, y: 0.5 } rather than {"x":0.2,"y":0.5}.
function readable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(readable).join(', ')}]`;
  if (v && typeof v === 'object') { const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined); return e.length ? `{ ${e.map(([k, x]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${readable(x)}`).join(', ')} }` : '{}'; }
  return JSON.stringify(v);
}

function figureCommand(node: JSONContent): string {
  const f = (node.attrs?.figure ?? {}) as Record<string, unknown>;
  const caption = String(node.attrs?.caption ?? '');
  if (node.type === 'chart') {
    const series = Array.isArray(f.series) ? (f.series as Record<string, unknown>[]).map(item => `    { name: ${encoded(item.name ?? '')}, values: ${encoded(item.values ?? [])}${item.color ? `, color: ${encoded(item.color)}` : ''}${item.dashed !== undefined ? `, dashed: ${encoded(item.dashed)}` : ''} }`) : [];
    const fields = [`type: ${encoded(f.chart ?? 'bars')}`, `title: ${encoded(f.title ?? '')}`, `categories: ${encoded(f.categories ?? [])}`, `series: [\n${series.join(',\n')}\n  ]`,
      ...CHART_OPTIONAL.filter(key => f[key] !== undefined).map(key => `${key}: ${encoded(f[key])}`), ...(caption ? [`caption: ${encoded(caption)}`] : [])];
    return `@chart(\n  ${fields.join(',\n  ')}\n)`;
  }
  const items = Array.isArray(f.items) ? (f.items as Record<string, unknown>[]).filter(item => !item.hidden).map(item => {
    const parts = [...MAP_ITEM_KEYS].filter(key => item[key] !== undefined).map(key => `${key}: ${readable(item[key])}`);
    return `    { ${parts.join(', ')} }`;
  }) : [];
  const fields = [`title: ${encoded(f.title ?? '')}`, `items: [\n${items.join(',\n')}\n  ]`, ...MAP_OPTIONAL.filter(key => f[key] !== undefined).map(key => `${key}: ${readable(f[key])}`), ...(caption ? [`caption: ${encoded(caption)}`] : [])];
  return `@map(\n  ${fields.join(',\n  ')}\n)`;
}

function calendarCommand(node: JSONContent): string {
  const a = calAttrs(node.attrs);
  const slot = (x: CalSlot) => {
    const parts = [`day: ${encoded(dayName(a, x.day))}`, ...(a.view !== 'month' ? [`time: ${encoded(x.time)}`] : []), ...(x.end ? [`end: ${encoded(x.end)}`] : []),
      ...(x.blank ? ['blank: true'] : [`text: ${encoded(x.text)}`]), ...(x.blank && x.example ? ['example: true'] : []), ...(!x.blank && x.locked === false ? ['locked: false'] : []),
      ...(x.options?.length ? [`options: ${encoded(x.options)}`] : []), ...(x.blank && x.answers?.some(v => v.trim()) ? [`teacherOnly: { answers: ${encoded(x.answers.filter(v => v.trim()))} }`] : [])];
    return `    { ${parts.join(', ')} }`;
  };
  const fields = [`title: ${encoded(a.title)}`, `view: ${encoded(a.view)}`, `start: ${encoded(a.start)}`,
    ...(a.view === 'week' ? [`days: ${a.days}`] : []), ...(a.view === 'day' && !a.start ? [`weekday: ${encoded(WEEKDAYS[(a.weekday || 0) % 7])}`] : []),
    ...(a.view !== 'month' ? [`from: ${encoded(`${String(a.from).padStart(2, '0')}:00`)}`, `to: ${encoded(`${String(a.to).padStart(2, '0')}:00`)}`, `step: ${a.step === 30 ? 30 : 60}`] : []),
    `mode: ${encoded(a.mode)}`, ...(a.shared ? ['shared: true'] : []), ...(a.review ? ['review: true'] : []),
    ...(node.attrs?.spellingOverride ? ['spellingOverride: true'] : []), ...(node.attrs?.noCorrectAnswer ? ['noCorrectAnswer: true'] : []),
    `slots: [\n${a.slots.map(slot).join(',\n')}\n  ]`,
    ...(isPair(a) ? [`pair: ${encoded({ free: pairFree(a) })}`] : []),
    ...(a.expect.length ? [`teacherOnly: { agreed: [\n${a.expect.map(ex => `    { at: [${ex.at.map(at => `{ day: ${encoded(dayName(a, at.day))}${a.view !== 'month' ? `, time: ${encoded(at.time)}` : ''} }`).join(', ')}]${ex.answers.some(v => v.trim()) ? `, answers: ${encoded(ex.answers.filter(v => v.trim()))}` : ''} }`).join(',\n')}\n  ] }`] : [])];
  return `@calendar(\n  ${fields.join(',\n  ')}\n)`;
}

export function toSuiteScript(content: JSONContent[], labels: SuiteScriptTypes = {}): string {
  return `${SUITE_SCRIPT_HEADER}\n${content.map(node => block(node, labels)).join('\n')}`;
}

const body = (nodes: JSONContent[], labels: SuiteScriptTypes) => toSuiteScript(nodes, labels).split('\n').slice(1).join('\n');
function taskSource(task: SuiteScriptTaskDraft, labels: SuiteScriptTypes): string {
  const fields = [`title: ${JSON.stringify(task.title)}`, `kind: ${JSON.stringify(task.kind)}`, ...(task.version ? [`version: ${JSON.stringify(task.version)}`] : []), ...(['audience', 'layout', 'afterCheck', 'showScore', 'hidden', 'locked', 'colScroll', 'paper', 'anchor', 'identity'] as const).filter(key => task[key] !== undefined).map(key => `${key}: ${JSON.stringify(task[key])}`)];
  const lines = ['@task(', ...fields.map((field, index) => `  ${field}${index < fields.length - 1 ? ',' : ''}`), ')'];
  for (const [name, nodes] of [['instructions', task.instructions], ['content', task.content], ['teacherNotes', task.teacherNotes], ['paperInstructions', task.paperInstructions]] as const) {
    if (!nodes.length && name !== 'content') continue;
    lines.push(`@${name}()`, body(nodes, labels));
  }
  lines.push('@endtask()');
  return lines.join('\n');
}
export function toSuiteScriptBundle(bundle: SuiteScriptBundle, labels: SuiteScriptTypes = {}): string {
  if (bundle.kind === 'task') return `SuiteScript v1\n${taskSource(bundle.task, labels)}`;
  const a = bundle.activity;
  const fields = ['level', 'aim', 'minutes', 'summary', 'focus'].filter(key => a[key as keyof SuiteScriptActivityDraft] !== undefined).map(key => `${key}: ${JSON.stringify(a[key as keyof SuiteScriptActivityDraft])}`);
  return `SuiteScript v1\n@activity(\n  title: ${JSON.stringify(a.title)}${fields.length ? ',' : ''}\n${fields.map((field, index) => `  ${field}${index < fields.length - 1 ? ',' : ''}`).join('\n')}\n)\n${a.tasks.map(task => taskSource(task, labels)).join('\n')}\n@endactivity()`;
}

// Readable SuiteScript, the way a code editor's "Format" button lays out code.
//
// Only whitespace between the parts of a command changes: words inside quotes, prose lines and the
// order of everything stay exactly as they were. A command that fits on one line stays on one line;
// a longer one puts each field on its own indented line, and lists of objects put each object on
// its own line. Block commands stay at the start of their line, as SuiteScript needs.

export const PRETTY_WIDTH = 88;
const INDENT = '  ';

type Atom = { kind: 'atom'; text: string };
type Group = { kind: 'group'; open: '(' | '[' | '{'; items: Item[] };
type Part = Atom | Group;
type Item = { key?: string; value: Part[] };

const CLOSE: Record<Group['open'], string> = { '(': ')', '[': ']', '{': '}' };

class Unbalanced extends Error {}

// Reads the inside of a bracket, from `at` (just after the opening bracket) to its closing bracket.
function readGroup(src: string, at: number, open: Group['open']): { group: Group; end: number } {
  const close = CLOSE[open];
  const items: Item[] = [];
  let item: Item = { value: [] };
  let i = at;
  const pushAtom = (text: string) => { if (text) item.value.push({ kind: 'atom', text }); };
  while (i < src.length) {
    const c = src[i];
    if (c === close) {
      if (item.value.length || item.key !== undefined) items.push(item);
      return { group: { kind: 'group', open, items }, end: i + 1 };
    }
    if (/\s/.test(c)) { i++; continue; }
    if (c === ',') { items.push(item); item = { value: [] }; i++; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      if (j >= src.length) throw new Unbalanced('Unclosed quote.');
      pushAtom(src.slice(i, j + 1)); i = j + 1; continue;
    }
    if (c === ':' && item.key === undefined && item.value.length === 1 && item.value[0].kind === 'atom') {
      item.key = (item.value[0] as Atom).text; item.value = []; i++; continue;
    }
    if (c === '(' || c === '[' || c === '{') {
      const inner = readGroup(src, i + 1, c);
      item.value.push(inner.group); i = inner.end; continue;
    }
    if (c === ')' || c === ']' || c === '}') throw new Unbalanced('Mismatched bracket.');
    let j = i;
    while (j < src.length && !/[\s,:"()[\]{}]/.test(src[j])) j++;
    if (j === i) { j = i + 1; }
    // An atom glued to a following group (as in @bold("x")) stays one value: no space between them.
    pushAtom(src.slice(i, j)); i = j;
  }
  throw new Unbalanced('Unclosed bracket.');
}

function flatPart(p: Part): string {
  if (p.kind === 'atom') return p.text;
  if (!p.items.length) return p.open + CLOSE[p.open];
  const inner = p.items.map(flatItem).join(', ');
  return p.open === '{' ? `{ ${inner} }` : `${p.open}${inner}${CLOSE[p.open]}`;
}
function flatValue(parts: Part[]): string { return parts.map(flatPart).join(''); }
function flatItem(item: Item): string { return (item.key !== undefined ? `${item.key}: ` : '') + flatValue(item.value); }

const isGroup = (p: Part | undefined): p is Group => !!p && p.kind === 'group';
// A list of two or more objects or lists reads better one per line, even when it would fit.
const listOfBlocks = (g: Group) => g.open === '[' && g.items.filter(it => isGroup(it.value[it.value.length - 1]) && (it.value[it.value.length - 1] as Group).items.length > 0).length >= 2;
// An object holding another non-empty object or list is broken open too.
const deep = (g: Group) => g.open === '{' && g.items.some(it => { const last = it.value[it.value.length - 1]; return isGroup(last) && last.items.length > 2 && last.items.some(x => isGroup(x.value[x.value.length - 1])); });

function prettyPart(p: Part, indent: string, room: number): string {
  if (p.kind === 'atom') return p.text;
  const flat = flatPart(p);
  if (flat.length <= room && !listOfBlocks(p) && !deep(p)) return flat;
  if (!p.items.length) return flat;
  const inner = indent + INDENT;
  const lines = p.items.map((it, n) => {
    const head = it.key !== undefined ? `${it.key}: ` : '';
    const tail = n < p.items.length - 1 ? ',' : '';
    return inner + head + prettyValue(it.value, inner, PRETTY_WIDTH - inner.length - head.length - tail.length) + tail;
  });
  return `${p.open}\n${lines.join('\n')}\n${indent}${CLOSE[p.open]}`;
}
function prettyValue(parts: Part[], indent: string, room: number): string {
  let out = ''; let used = 0;
  for (const p of parts) { const s = prettyPart(p, indent, room - used); out += s; used += s.length; }
  return out;
}

/** Formats one block command (`@name(` … `)`), or returns null when its brackets don't balance. */
export function prettyCommand(text: string, forceFields = false): string | null {
  const m = /^@([A-Za-z][\w-]*)\(/.exec(text);
  if (!m) return null;
  let parsed: { group: Group; end: number };
  try { parsed = readGroup(text, m[0].length, '('); } catch { return null; }
  if (text.slice(parsed.end).trim()) return null;
  const head = `@${m[1]}`;
  const g = parsed.group;
  const flat = head + flatPart(g);
  const fields = g.items.length >= 2 && (forceFields || flat.length > 72 || g.items.some(it => isGroup(it.value[it.value.length - 1]) && (it.value[it.value.length - 1] as Group).items.length > 1));
  if (!fields && flat.length <= PRETTY_WIDTH && !listOfBlocks(g)) return flat;
  if (g.items.length === 1 && !g.items[0].key) {
    // One value (a long string or one object): keep it on the command's line.
    return `${head}(${prettyValue(g.items[0].value, '', PRETTY_WIDTH - head.length - 2)})`;
  }
  return head + prettyPart({ ...g, items: g.items }, '', fields ? 0 : PRETTY_WIDTH - head.length);
}

const COMMAND_START = /^@([A-Za-z][\w-]*)\(/;

/**
 * Lays out a whole script: each block command (one that starts a line and ends it) is formatted.
 * Prose lines and empty lines are left exactly as they are, because their spaces and empty lines
 * are part of the text.
 */
export function prettySuiteScript(source: string, known?: (name: string) => boolean): string {
  const text = source.replace(/\r\n?/g, '\n');
  const firstBreak = text.indexOf('\n');
  if (firstBreak < 0) return text;
  const out: string[] = [text.slice(0, firstBreak)];
  let i = firstBreak + 1;
  while (i <= text.length) {
    const next = text.indexOf('\n', i);
    const lineEnd = next < 0 ? text.length : next;
    const line = text.slice(i, lineEnd);
    const m = COMMAND_START.exec(line);
    if (m && (!known || known(m[1]))) {
      // Find the end of this command, which may run over several lines.
      let depth = 0; let quoted = false; let end = -1;
      for (let j = i + m[0].length - 1; j < text.length; j++) {
        const c = text[j];
        if (quoted) { if (c === '\\') j++; else if (c === '"') quoted = false; continue; }
        if (c === '"') quoted = true;
        else if (c === '(') depth++;
        else if (c === ')' && --depth === 0) { end = j + 1; break; }
      }
      if (end > 0) {
        const after = text.indexOf('\n', end);
        const restEnd = after < 0 ? text.length : after;
        if (text.slice(end, restEnd) === "") {
          const formatted = prettyCommand(text.slice(i, end));
          if (formatted !== null) { out.push(formatted); i = restEnd + 1; continue; }
        }
      }
    }
    out.push(line);
    i = lineEnd + 1;
  }
  return out.join('\n');
}
