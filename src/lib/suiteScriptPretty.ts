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
