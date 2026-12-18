import { prettyCommand } from './suiteScriptPretty';
import type { JSONContent } from '@tiptap/react';
import { suiteScriptSafeMeta, suiteScriptValidMeta } from './suiteScriptMeta';
import { calAttrs, calDays, calTimes, WEEKDAYS, type CalSlot } from './calendar';
import { isPair, pairFree, pairSlots } from './calendarPair';
import { BRIEF_KINDS, briefNode, briefOf, makeCommand } from './mediaBrief';

// SuiteScript is deliberately plain text. The first line is the opt-in marker;
// ordinary prose and ordinary clipboard text remain ordinary editor content.
export const SUITE_SCRIPT_HEADER = 'SuiteScript v1';
export const SUITE_SCRIPT_MAX_CHARS = 200_000;
const MAX_BLOCKS = 2_000;
const MAX_COMMAND_CHARS = 20_000;
const MAX_NESTING = 32;
const KNOWN = new Set(['bold', 'italic', 'underline', 'strike', 'marked', 'break', 'stress', 'element', 'heading', 'numbered', 'bullet', 'question', 'audio', 'video', 'image', 'pdf', 'collab', 'timeline', 'chart', 'map', 'calendar', 'activity', 'endactivity', 'task', 'instructions', 'content', 'teacherNotes', 'paperInstructions', 'endtask', 'make']);
export type SuiteScriptTypes = Record<string, string>;
export type SuiteScriptParse = { content: JSONContent[]; errors: string[] };
const questionLabel = (node: JSONContent, labels: SuiteScriptTypes) =>
  (node.type === 'gap' ? (node.attrs?.letters ? labels['gap:letters'] : node.attrs?.stem ? labels['gap:stem'] : undefined) : undefined)
  ?? (node.type === 'choice' && node.attrs?.display === 'radio' && JSON.stringify(node.attrs?.options) === '["True","False","Not given"]' ? labels['choice:notgiven'] : undefined)
  ?? (node.type === 'choice' && node.attrs?.display === 'radio' && JSON.stringify(node.attrs?.options) === '["True","False"]' ? labels['choice:truefalse'] : undefined)
  ?? labels[`${node.type}:${node.attrs?.kind}`]
  ?? labels[`${node.type}:${node.attrs?.family}`]
  ?? labels[`${node.type}:${node.attrs?.about}`]
  ?? labels[`${node.type}:${node.attrs?.mode}`]
  ?? labels[`${node.type}:${node.attrs?.display}`]
  ?? (node.type === 'pack' ? labels[`pq:${node.attrs?.kind}`] : undefined)
  ?? (node.type === 'investigation' ? labels[`investigation:${node.attrs?.family}`] : undefined)
  ?? labels[node.type ?? ''];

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

export function toSuiteScript(content: JSONContent[], labels: SuiteScriptTypes = {}): string {
  return `${SUITE_SCRIPT_HEADER}\n${content.map(node => block(node, labels)).join('\n')}`;
}

// Teachers copy whole answers from AI chats: a sentence before the code, the code in one or more
// code blocks (sometimes with a "suitescript" or "Copy code" line), a sentence after. This finds
// the script in all of that. Code blocks that start with the header are joined in order, with one
// header; otherwise everything before the header line is dropped. Text without a header is
// returned unchanged, so ordinary paste is never touched.
export function unfenceSuiteScript(text: string): string {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const isHeader = (line: string) => line.trim() === SUITE_SCRIPT_HEADER;
  const join = (parts: string[]) => {
    const bodies = parts.map(part => {
      const lines = part.split('\n');
      const first = lines.findIndex(line => line.trim());
      return lines.slice(first + 1).filter(line => !isHeader(line)).join('\n').replace(/\s+$/, '');
    });
    return [SUITE_SCRIPT_HEADER, ...bodies.filter(body => body.trim())].join('\n');
  };
  const blocks = [...source.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/gm)].map(match => match[2]);
  const scripts = blocks.filter(block => isHeader(block.split('\n').find(line => line.trim()) ?? ''));
  if (scripts.length) return join(scripts);
  const lines = source.split('\n');
  const at = lines.findIndex(isHeader);
  if (at < 0) return text;
  if (at === 0 && !lines.slice(1).some(isHeader)) return text;
  return join([lines.slice(at).join('\n')]);
}

export function isSuiteScript(text: string): boolean {
  text = unfenceSuiteScript(text);
  return text.replace(/^\uFEFF/, '').replace(/^SuiteScript v1\r\n?/, `${SUITE_SCRIPT_HEADER}\n`).startsWith(`${SUITE_SCRIPT_HEADER}\n`);
}

function splitArgs(source: string): string[] {
  if (!source.trim()) return [];
  const out: string[] = [];
  let start = 0; let depth = 0; let quoted = false; let escape = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (escape) escape = false; else if (c === '\\') escape = true; else if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; continue; }
    if ('[{('.includes(c)) depth++;
    else if (']})'.includes(c)) depth--;
    else if (c === ',' && depth === 0) { out.push(source.slice(start, i).trim()); start = i + 1; }
    if (depth < 0 || depth > MAX_NESTING) throw new Error('SuiteScript command has invalid nesting.');
  }
  if (quoted || depth !== 0) throw new Error('Unclosed SuiteScript command.');
  out.push(source.slice(start).trim());
  return out;
}

function parseValue(source: string): unknown {
  // Teacher-facing examples use object keys like { answer: "..." }. Quote only
  // keys outside strings, then parse as JSON; never evaluate pasted code.
  let normalized = ''; let quoted = false; let escape = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { normalized += c; if (escape) escape = false; else if (c === '\\') escape = true; else if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; normalized += c; continue; }
    if (/[A-Za-z_$]/.test(c) && /[{,]\s*$/.test(normalized)) {
      const m = source.slice(i).match(/^([A-Za-z_$][\w$]*)\s*:/);
      if (m) { normalized += `"${m[1]}":`; i += m[0].length - 1; continue; }
    }
    normalized += c;
  }
  return JSON.parse(normalized);
}

function parseArgs(source: string): { positional: unknown[]; named: Record<string, unknown> } {
  const positional: unknown[] = []; const named: Record<string, unknown> = {};
  for (const part of splitArgs(source)) {
    const colon = part.match(/^([A-Za-z][\w-]*):\s*([\s\S]+)$/);
    if (colon) named[colon[1]] = parseValue(colon[2]);
    else positional.push(parseValue(part));
  }
  return { positional, named };
}

function readCommand(source: string, at: number): { name: string; args: ReturnType<typeof parseArgs>; end: number } | null {
  const match = source.slice(at).match(/^@([A-Za-z][\w-]*)\(/);
  if (!match || !KNOWN.has(match[1])) return null;
  const name = match[1]; const begin = at + match[0].length;
  let depth = 1; let quoted = false; let escape = false;
  for (let i = begin; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (escape) escape = false; else if (c === '\\') escape = true; else if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; continue; }
    if (c === '(') depth++;
    if (c === ')' && --depth === 0) return { name, args: parseArgs(source.slice(begin, i)), end: i + 1 };
    if (depth > MAX_NESTING || i - at > MAX_COMMAND_CHARS) throw new Error(`@${name} is too long or deeply nested.`);
    if (c !== ')' && c !== '(') continue;
  }
  throw new Error(`Unclosed @${name} command.`);
}

// Structural SuiteScript commands are parsed only by the explicit whole-task
// workflow. The ordinary rich-text paste path never routes them to metadata.
export function readSuiteScriptDirective(line: string) {
  const parsed = readCommand(line, 0);
  return parsed && parsed.end === line.length ? { name: parsed.name, ...parsed.args } : null;
}

function asNode(value: unknown): JSONContent {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof (value as { type?: unknown }).type !== 'string') throw new Error('A SuiteScript element is missing its type.');
  return value as JSONContent;
}

function asText(value: unknown): string {
  if (typeof value !== 'string') throw new Error('SuiteScript text must be quoted.');
  return value;
}

// Charts and maps: one named field per line, so a teacher (or an AI) can read and change the figures.
const CHART_TYPES = new Set(['bars', 'lines', 'pie', 'table']);
const CHART_OPTIONAL = ['horizontal', 'min', 'max', 'step', 'unit', 'xLabel', 'yLabel', 'footnote', 'showValues', 'palette'] as const;
const MAP_KINDS = new Set(['road', 'river', 'footpath', 'wall', 'fence', 'zone', 'building', 'room', 'water', 'roundabout', 'tree', 'gate', 'bridge', 'compass', 'icon', 'marker', 'label', 'area', 'door', 'tower', 'key']);
const MAP_LINES = ['road', 'river', 'footpath', 'wall', 'fence', 'bridge', 'area'];
const MAP_PATTERNS = new Set(['none', 'hatch', 'cross', 'dots', 'grey']);
const MAP_ITEM_KEYS = new Set(['kind', 'x', 'y', 'w', 'h', 'points', 'label', 'icon', 'fill', 'dashed', 'rotation', 'iconStyle', 'iconColor', 'style', 'pattern', 'entries', 'panel']);
const MAP_OPTIONAL = ['ink', 'paper', 'showBorder', 'panels'] as const;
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
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isColour = (v: unknown) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const CHART_PALETTE_DEFAULT = ['#443a40', '#9b86b5', '#6e9aa0', '#d69b68', '#b9c0ad', '#c76d6d'];
function chartNode(args: ReturnType<typeof parseArgs>): JSONContent {
  if (args.positional.length) throw new Error('@chart uses named fields.');
  const allowed = new Set(['type', 'title', 'categories', 'series', 'caption', ...CHART_OPTIONAL]);
  const unknown = Object.keys(args.named).find(key => !allowed.has(key));
  if (unknown) throw new Error(`@chart has an unknown field: ${unknown}.`);
  const n = args.named;
  const type = n.type ?? 'bars';
  if (typeof type !== 'string' || !CHART_TYPES.has(type)) throw new Error('@chart type must be "bars", "lines", "pie" or "table".');
  if (n.title !== undefined && typeof n.title !== 'string') throw new Error('@chart title must be quoted text.');
  if (!Array.isArray(n.categories) || !n.categories.length || n.categories.length > 40 || n.categories.some(c => typeof c !== 'string')) throw new Error('@chart categories must be a list of 1 to 40 quoted labels.');
  if (!Array.isArray(n.series) || !n.series.length || n.series.length > 12) throw new Error('@chart series must be a list of 1 to 12 series.');
  const categories = n.categories as string[];
  const series = n.series.map((value, index) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Chart series ${index + 1} must be an object.`);
    const item = value as Record<string, unknown>;
    const extra = Object.keys(item).find(key => !['name', 'values', 'color', 'dashed'].includes(key));
    if (extra) throw new Error(`Chart series ${index + 1} has an unknown field: ${extra}.`);
    if (typeof item.name !== 'string') throw new Error(`Chart series ${index + 1} needs a quoted name.`);
    if (!Array.isArray(item.values) || item.values.some(v => !isNum(v))) throw new Error(`Chart series ${index + 1} values must be numbers.`);
    if (item.values.length !== categories.length) throw new Error(`Chart series ${index + 1} needs one value for each of the ${categories.length} categories.`);
    if (item.color !== undefined && !isColour(item.color)) throw new Error(`Chart series ${index + 1} color must be like "#3d6fb6".`);
    if (item.dashed !== undefined && typeof item.dashed !== 'boolean') throw new Error(`Chart series ${index + 1} dashed must be true or false.`);
    return { name: item.name, values: item.values as number[], color: (item.color as string | undefined) ?? CHART_PALETTE_DEFAULT[index % CHART_PALETTE_DEFAULT.length], ...(item.dashed !== undefined ? { dashed: item.dashed } : {}) };
  });
  for (const key of ['min', 'max', 'step'] as const) if (n[key] !== undefined && !isNum(n[key])) throw new Error(`@chart ${key} must be a number.`);
  for (const key of ['horizontal', 'showValues'] as const) if (n[key] !== undefined && typeof n[key] !== 'boolean') throw new Error(`@chart ${key} must be true or false.`);
  for (const key of ['unit', 'xLabel', 'yLabel', 'footnote', 'caption'] as const) if (n[key] !== undefined && typeof n[key] !== 'string') throw new Error(`@chart ${key} must be quoted text.`);
  if (n.palette !== undefined && (!Array.isArray(n.palette) || n.palette.some(c => !isColour(c)))) throw new Error('@chart palette must be a list of colours like "#3d6fb6".');
  const figure = { kind: 'chart', chart: type, title: (n.title as string | undefined) ?? '', categories, series, ...Object.fromEntries(CHART_OPTIONAL.filter(key => n[key] !== undefined).map(key => [key, n[key]])) };
  return { type: 'chart', attrs: { id: 'suiteScript', figure, caption: (n.caption as string | undefined) ?? '' } };
}
function mapNode(args: ReturnType<typeof parseArgs>): JSONContent {
  if (args.positional.length) throw new Error('@map uses named fields.');
  const allowed = new Set(['title', 'items', 'caption', ...MAP_OPTIONAL]);
  const unknown = Object.keys(args.named).find(key => !allowed.has(key));
  if (unknown) throw new Error(`@map has an unknown field: ${unknown}.`);
  const n = args.named;
  if (n.title !== undefined && typeof n.title !== 'string') throw new Error('@map title must be quoted text.');
  if (n.caption !== undefined && typeof n.caption !== 'string') throw new Error('@map caption must be quoted text.');
  if (!Array.isArray(n.items) || n.items.length > 400) throw new Error('@map items must be a list (at most 400).');
  const unit = (v: unknown) => isNum(v) && v >= -0.5 && v <= 1.5;
  const items = n.items.map((value, index) => {
    const at = `Map item ${index + 1}`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${at} must be an object.`);
    const item = value as Record<string, unknown>;
    const extra = Object.keys(item).find(key => !MAP_ITEM_KEYS.has(key));
    if (extra) throw new Error(`${at} has an unknown field: ${extra}.`);
    if (typeof item.kind !== 'string' || !MAP_KINDS.has(item.kind)) throw new Error(`${at} needs a valid kind, such as "building", "road" or "marker".`);
    for (const key of ['x', 'y', 'w', 'h'] as const) if (item[key] !== undefined && !unit(item[key])) throw new Error(`${at} ${key} must be a number from 0 to 1.`);
    if (item.points !== undefined && (!Array.isArray(item.points) || item.points.length < 2 || item.points.some(p => !p || typeof p !== 'object' || !unit((p as Record<string, unknown>).x) || !unit((p as Record<string, unknown>).y)))) throw new Error(`${at} points must be a list of at least two { x, y } positions from 0 to 1.`);
    if (MAP_LINES.includes(item.kind) && item.points === undefined) throw new Error(`${at} (${item.kind}) needs points.`);
    if (item.kind === 'area' && Array.isArray(item.points) && item.points.length < 3) throw new Error(`${at} (area) needs at least three points.`);
    if (!MAP_LINES.includes(item.kind) && (item.x === undefined || item.y === undefined)) throw new Error(`${at} needs x and y.`);
    for (const key of ['label', 'icon'] as const) if (item[key] !== undefined && typeof item[key] !== 'string') throw new Error(`${at} ${key} must be quoted text.`);
    if (item.fill !== undefined && !isColour(item.fill)) throw new Error(`${at} fill must be like "#3d6fb6".`);
    if (item.iconColor !== undefined && !isColour(item.iconColor)) throw new Error(`${at} iconColor must be like "#3d6fb6".`);
    if (item.dashed !== undefined && typeof item.dashed !== 'boolean') throw new Error(`${at} dashed must be true or false.`);
    if (item.rotation !== undefined && !isNum(item.rotation)) throw new Error(`${at} rotation must be a number.`);
    if (item.iconStyle !== undefined && !['plain', 'shaded', 'boxed'].includes(String(item.iconStyle))) throw new Error(`${at} iconStyle must be "plain", "shaded" or "boxed".`);
    if (item.style !== undefined && (typeof item.style !== 'string' || item.style.length > 20)) throw new Error(`${at} style must be quoted text, such as "main" or "waves".`);
    if (item.pattern !== undefined && !MAP_PATTERNS.has(String(item.pattern))) throw new Error(`${at} pattern must be "none", "hatch", "cross", "dots" or "grey".`);
    if (item.panel !== undefined && item.panel !== 0 && item.panel !== 1) throw new Error(`${at} panel must be 0 (first) or 1 (second).`);
    if (item.entries !== undefined && (!Array.isArray(item.entries) || item.entries.length > 12 || item.entries.some(e => !e || typeof e !== 'object' || typeof (e as Record<string, unknown>).sym !== 'string' || typeof (e as Record<string, unknown>).label !== 'string'))) throw new Error(`${at} entries must be a list of { sym, label }.`);
    return { id: 'suiteScript', ...item };
  });
  for (const key of ['ink', 'paper'] as const) if (n[key] !== undefined && !isColour(n[key])) throw new Error(`@map ${key} must be like "#3d6fb6".`);
  if (n.showBorder !== undefined && typeof n.showBorder !== 'boolean') throw new Error('@map showBorder must be true or false.');
  if (n.panels !== undefined && (!Array.isArray(n.panels) || n.panels.length !== 2 || n.panels.some(p => !p || typeof p !== 'object' || typeof (p as Record<string, unknown>).title !== 'string'))) throw new Error('@map panels must be two { title } entries, for a before-and-after map.');
  const figure = { kind: 'map', title: (n.title as string | undefined) ?? '', items, showBorder: (n.showBorder as boolean | undefined) ?? true, ...(n.ink ? { ink: n.ink } : {}), ...(n.paper ? { paper: n.paper } : {}), ...(n.panels ? { panels: n.panels } : {}) };
  return { type: 'map', attrs: { id: 'suiteScript', figure, caption: (n.caption as string | undefined) ?? '' } };
}

// Calendars: the view, the dates or an undated week, the times, the events and blanks, and how
// learners answer. Answers stay under teacherOnly. Days are written as a teacher would say them:
// a date for a dated calendar, a weekday for an undated week, a number for an undated month.
const dayName = (a: ReturnType<typeof calAttrs>, day: number): string | number => {
  const d = calDays(a)[day];
  if (a.start && d?.date) return d.date.toISOString().slice(0, 10);
  if (a.view === 'month') return day + 1;
  return a.view === 'day' ? WEEKDAYS[(a.weekday || 0) % 7] : WEEKDAYS[day % 7];
};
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
function calendarNode(args: ReturnType<typeof parseArgs>): JSONContent {
  if (args.positional.length) throw new Error('@calendar uses named fields.');
  const allowed = new Set(['title', 'view', 'start', 'days', 'weekday', 'from', 'to', 'step', 'mode', 'shared', 'review', 'spellingOverride', 'noCorrectAnswer', 'slots', 'teacherOnly', 'pair']);
  const n = args.named;
  const unknown = Object.keys(n).find(key => !allowed.has(key));
  if (unknown) throw new Error(`@calendar has an unknown field: ${unknown}.`);
  const view = n.view ?? 'week';
  if (view !== 'day' && view !== 'week' && view !== 'month') throw new Error('@calendar view must be "day", "week" or "month".');
  const start = n.start ?? '';
  if (typeof start !== 'string' || (start && !/^\d{4}-\d{2}-\d{2}$/.test(start))) throw new Error('@calendar start must be a date like "2026-03-02", or "" for an undated calendar.');
  const hour = (v: unknown, field: string, fallback: number) => { if (v === undefined) return fallback; const m = typeof v === 'string' ? /^(\d{1,2}):00$/.exec(v) : null; const h = typeof v === 'number' ? v : m ? Number(m[1]) : NaN; if (!Number.isInteger(h) || h < 0 || h > 24) throw new Error(`@calendar ${field} must be a whole hour like "09:00".`); return h; };
  const from = hour(n.from, 'from', 9), to = hour(n.to, 'to', 17);
  if (to <= from) throw new Error('@calendar to must be later than from.');
  const step = n.step ?? 60;
  if (step !== 30 && step !== 60) throw new Error('@calendar step must be 30 or 60 minutes.');
  const days = n.days ?? 5;
  if (days !== 5 && days !== 7) throw new Error('@calendar days must be 5 or 7.');
  const weekdayValue = n.weekday ?? 'Monday';
  const weekday = typeof weekdayValue === 'string' ? WEEKDAYS.findIndex(d => d.toLowerCase() === weekdayValue.toLowerCase()) : -1;
  if (weekday < 0) throw new Error('@calendar weekday must be a day name like "Tuesday".');
  const mode = n.mode ?? 'read';
  if (mode !== 'read' && mode !== 'slots' && mode !== 'create') throw new Error('@calendar mode must be "read", "slots" or "create".');
  for (const key of ['shared', 'review', 'spellingOverride', 'noCorrectAnswer'] as const) if (n[key] !== undefined && typeof n[key] !== 'boolean') throw new Error(`@calendar ${key} must be true or false.`);
  if (n.title !== undefined && typeof n.title !== 'string') throw new Error('@calendar title must be quoted text.');
  const base = calAttrs({ view, start, days, weekday, from, to, step, mode });
  const grid = calDays(base), times = calTimes(base);
  const dayIndex = (value: unknown, at: string): number => {
    if (typeof value === 'number' && Number.isInteger(value)) { const i = value - 1; if (view === 'month' && !start && i >= 0 && i < grid.length) return i; }
    if (typeof value === 'string') {
      if (start) { const i = grid.findIndex(d => d.date?.toISOString().slice(0, 10) === value); if (i >= 0) return i; }
      else if (view === 'day') { if (value.toLowerCase() === WEEKDAYS[weekday].toLowerCase()) return 0; }
      else if (view === 'week') { const i = WEEKDAYS.findIndex(d => d.toLowerCase() === value.toLowerCase()); if (i >= 0 && i < days) return i; }
    }
    throw new Error(`${at} day ${JSON.stringify(value)} is not on this calendar.`);
  };
  const timeOf = (value: unknown, at: string): string => {
    if (view === 'month') { if (value === undefined || value === '') return ''; throw new Error(`${at} has a time, but a month calendar has none.`); }
    if (typeof value !== 'string' || !times.includes(value)) throw new Error(`${at} time must be one of the calendar's times, like "${times[0] ?? '09:00'}".`);
    return value;
  };
  const words = (v: unknown, at: string) => { if (v === undefined) return undefined; if (!Array.isArray(v) || v.some(x => typeof x !== 'string')) throw new Error(`${at} must be a list of quoted words.`); return v as string[]; };
  if (!Array.isArray(n.slots) || n.slots.length > 200) throw new Error('@calendar slots must be a list (at most 200).');
  const slots: CalSlot[] = n.slots.map((value, index) => {
    const at = `Calendar slot ${index + 1}`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${at} must be an object.`);
    const x = value as Record<string, unknown>;
    const extra = Object.keys(x).find(key => !['day', 'time', 'end', 'text', 'blank', 'example', 'locked', 'options', 'teacherOnly'].includes(key));
    if (extra) throw new Error(`${at} has an unknown field: ${extra}.`);
    const blank = x.blank === true;
    if (x.blank !== undefined && typeof x.blank !== 'boolean') throw new Error(`${at} blank must be true or false.`);
    if (!blank && typeof x.text !== 'string') throw new Error(`${at} needs text, or blank: true.`);
    if (x.end !== undefined && (typeof x.end !== 'string' || !/^\d{2}:\d{2}$/.test(x.end))) throw new Error(`${at} end must be a time like "11:00".`);
    const teacher = x.teacherOnly as Record<string, unknown> | undefined;
    if (teacher !== undefined && (!teacher || typeof teacher !== 'object' || Object.keys(teacher).some(key => key !== 'answers'))) throw new Error(`${at} teacherOnly takes answers only.`);
    if (teacher && !blank) throw new Error(`${at} has answers, so it needs blank: true.`);
    if (x.example !== undefined && (typeof x.example !== 'boolean' || !blank)) throw new Error(`${at} example is for a blank (true or false).`);
    if (x.locked !== undefined && typeof x.locked !== 'boolean') throw new Error(`${at} locked must be true or false.`);
    const options = words(x.options, `${at} options`);
    const answers = words(teacher?.answers, `${at} answers`);
    if (blank && mode === 'read') throw new Error(`${at} is a blank, so the calendar needs mode: "slots" or "create".`);
    return { id: 'suiteScript', day: dayIndex(x.day, at), time: timeOf(x.time, at), text: blank ? '' : String(x.text), ...(x.end ? { end: x.end as string } : {}), ...(blank ? { blank: true } : {}), ...(x.example ? { example: true } : {}), ...(x.locked === false ? { locked: false } : {}), ...(options?.length ? { options } : {}), ...(answers?.length ? { answers } : {}) };
  });
  const teacher = n.teacherOnly as Record<string, unknown> | undefined;
  if (teacher !== undefined && (!teacher || typeof teacher !== 'object' || Object.keys(teacher).some(key => key !== 'agreed'))) throw new Error('@calendar teacherOnly takes agreed only.');
  if (teacher && mode !== 'create') throw new Error('@calendar agreed times are for mode: "create".');
  const agreed = teacher?.agreed ?? [];
  if (!Array.isArray(agreed)) throw new Error('@calendar agreed must be a list.');
  const expect = agreed.map((value, index) => {
    const at = `Agreed time ${index + 1}`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${at} must be an object.`);
    const x = value as Record<string, unknown>;
    if (Object.keys(x).some(key => key !== 'at' && key !== 'answers')) throw new Error(`${at} takes at and answers.`);
    if (!Array.isArray(x.at) || !x.at.length) throw new Error(`${at} needs at: a list of one or more { day, time }.`);
    return { id: 'suiteScript', at: x.at.map((p, k) => { const v = p as Record<string, unknown>; return { day: dayIndex(v?.day, `${at}, choice ${k + 1}`), time: timeOf(v?.time, `${at}, choice ${k + 1}`) }; }), answers: words(x.answers, `${at} answers`) ?? [] };
  });
  // Find a time together: each learner's free times, as "day@HH:MM" (Monday or the first column is 0).
  let pair: { free: { A: string[]; B: string[] } } | undefined;
  if (n.pair !== undefined) {
    const p = n.pair as Record<string, unknown>, free = p?.free as Record<string, unknown> | undefined;
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some(key => key !== 'free') || !free || typeof free !== 'object' || Object.keys(free).some(key => key !== 'A' && key !== 'B')) throw new Error('@calendar pair takes free: { A: [...], B: [...] }.');
    if (mode !== 'slots' || view === 'month') throw new Error('@calendar pair needs mode: "slots" and a day or week view.');
    const valid = new Set(pairSlots(base));
    const list = (role: 'A' | 'B') => {
      const v = words(free[role] ?? [], `@calendar pair ${role}`)!;
      const wrong = v.find(x => !valid.has(x));
      if (wrong) throw new Error(`@calendar pair ${role} has ${JSON.stringify(wrong)}, which is not on this calendar. Use "day@HH:MM", with 0 for the first day, like "${[...valid][0]}".`);
      if (new Set(v).size !== v.length) throw new Error(`@calendar pair ${role} lists a time twice.`);
      return v;
    };
    pair = { free: { A: list('A'), B: list('B') } };
  }
  return { type: 'calendar', attrs: { ...base, spellingOverride: !!n.spellingOverride, noCorrectAnswer: !!n.noCorrectAnswer, id: 'suiteScript', title: (n.title as string | undefined) ?? '', shared: !!n.shared, review: !!n.review, slots, expect, pair: pair ?? null } };
}

const TIMELINE_KINDS = new Set(['event', 'point', 'wave', 'period', 'repeat', 'arrow', 'question']);
const TIMELINE_SPANS = new Set(['wave', 'period', 'repeat', 'arrow']);
const TIMELINE_MARK_KEYS = new Set(['kind', 'x', 'x2', 'label', 'side', 'color', 'count']);

function timelineNode(args: ReturnType<typeof parseArgs>): JSONContent {
  if (args.positional.length) throw new Error('@timeline uses named fields.');
  const allowed = new Set(['title', 'sentence', 'now', 'showNow', 'ends', 'marks']);
  const unknown = Object.keys(args.named).find(key => !allowed.has(key));
  if (unknown) throw new Error(`@timeline has an unknown field: ${unknown}.`);
  const title = args.named.title ?? '';
  const sentence = args.named.sentence ?? '';
  const now = args.named.now ?? 600;
  const showNow = args.named.showNow ?? true;
  const ends = args.named.ends ?? true;
  const marks = args.named.marks ?? [];
  if (typeof title !== 'string' || typeof sentence !== 'string') throw new Error('@timeline title and sentence must be quoted text.');
  if (typeof now !== 'number' || !Number.isFinite(now) || now < 30 || now > 970) throw new Error('@timeline now must be between 30 and 970.');
  if (typeof showNow !== 'boolean' || typeof ends !== 'boolean') throw new Error('@timeline showNow and ends must be true or false.');
  if (!Array.isArray(marks)) throw new Error('@timeline marks must be a list.');
  const items = marks.map((value, index) => {
    const n = index + 1;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Timeline mark ${n} must be an object.`);
    const mark = value as Record<string, unknown>;
    const extra = Object.keys(mark).find(key => !TIMELINE_MARK_KEYS.has(key));
    if (extra) throw new Error(`Timeline mark ${n} has an unknown field: ${extra}.`);
    if (typeof mark.kind !== 'string' || !TIMELINE_KINDS.has(mark.kind)) throw new Error(`Timeline mark ${n} needs a valid kind.`);
    if (typeof mark.x !== 'number' || !Number.isFinite(mark.x) || mark.x < 30 || mark.x > 970) throw new Error(`Timeline mark ${n} x must be between 30 and 970.`);
    if (mark.x2 !== undefined && (typeof mark.x2 !== 'number' || !Number.isFinite(mark.x2) || mark.x2 < 30 || mark.x2 > 970)) throw new Error(`Timeline mark ${n} x2 must be between 30 and 970.`);
    if (TIMELINE_SPANS.has(mark.kind) && (mark.x2 === undefined || mark.x2 === mark.x)) throw new Error(`Timeline mark ${n} needs an x2 different from x.`);
    if (mark.x2 !== undefined && !TIMELINE_SPANS.has(mark.kind)) throw new Error(`Timeline mark ${n} does not use x2.`);
    if (mark.label !== undefined && typeof mark.label !== 'string') throw new Error(`Timeline mark ${n} label must be quoted text.`);
    if (mark.side !== undefined && mark.side !== 'above' && mark.side !== 'below') throw new Error(`Timeline mark ${n} side must be "above" or "below".`);
    if (mark.color !== undefined && (typeof mark.color !== 'string' || !(mark.color === 'accent' || /^#[0-9a-fA-F]{6}$/.test(mark.color)))) throw new Error(`Timeline mark ${n} color must be "accent" or a six-digit hex colour.`);
    if (mark.count !== undefined && (mark.kind !== 'repeat' || !Number.isInteger(mark.count) || (mark.count as number) < 2 || (mark.count as number) > 12)) throw new Error(`Timeline mark ${n} count must be 2–12 and is only used for repeated marks.`);
    return { id: 'suiteScript', ...mark };
  });
  return { type: 'timeline', attrs: { id: 'suiteScript', title, sentence, now, showNow, ends, items } };
}

function valueOf(cmd: ReturnType<typeof readCommand> & object, labels: SuiteScriptTypes): JSONContent[] {
  const { name, args } = cmd;
  const first = args.positional[0];
  if (name === 'break') return [{ type: 'hardBreak' }];
  if (name === 'stress') {
    const syllables = args.positional.map(asText);
    const stressed = Number(args.named.stressed);
    if (!syllables.length || !Number.isInteger(stressed) || stressed < 1 || stressed > syllables.length) throw new Error('@stress needs an explicit one-based stressed syllable within the supplied parts.');
    return [{ type: 'stress', attrs: { syllables, stressed: stressed - 1, style: 'box' } }];
  }
  if (['bold', 'italic', 'underline', 'strike'].includes(name)) return [{ type: 'text', text: asText(first), marks: [{ type: name }] }];
  if (name === 'marked') {
    if (!Array.isArray(args.named.marks)) throw new Error('@marked needs marks.');
    return [{ type: 'text', text: asText(args.named.text), marks: args.named.marks as NonNullable<JSONContent['marks']> }];
  }
  if (name === 'element') return [asNode(args.named.data ?? first)];
  if (name === 'make') {
    // An asset still to be made: only a placeholder and its brief. Nothing is generated on paste.
    if (!BRIEF_KINDS.includes(args.named.kind as never)) throw new Error('@make needs kind: "image", "recording", "song" or "sound". AI video isn’t available.');
    return [briefNode(briefOf(args.named as Record<string, unknown>), 'suiteScript')];
  }
  if (['audio', 'video', 'image', 'pdf', 'collab'].includes(name) && typeof first === 'string' && !args.named.data) {
    if (args.named.inline !== undefined && (typeof args.named.inline !== 'boolean' || !['audio', 'video'].includes(name))) throw new Error('inline is only true or false for audio and video.');
    const nodeType = name === 'image' ? 'picture' : name === 'pdf' ? 'pdfBlock' : name === 'collab' ? 'collab' : args.named.inline ? 'inlineMedia' : 'media';
    const meta = suiteScriptValidMeta(nodeType, args.named.meta);
    const content = args.named.content;
    if (content !== undefined && (!Array.isArray(content) || !content.every(item => item && typeof item === 'object' && !Array.isArray(item) && typeof item.type === 'string'))) throw new Error(`@${name} content must be a list of native elements.`);
    return [{ type: nodeType, attrs: { suiteRef: first, ...meta, ...(name === 'audio' || name === 'video' ? { kind: name } : {}), ...(name === 'image' && typeof args.named.alt === 'string' ? { alt: args.named.alt } : {}) }, ...(content?.length ? { content: content as JSONContent[] } : {}) }];
  }
  if (name === 'audio' || name === 'video') {
    const node = asNode(args.named.data);
    if (!['media', 'inlineMedia'].includes(node.type ?? '') || node.attrs?.kind !== name) throw new Error(`@${name} has mismatched media data.`);
    return [node];
  }
  if (name === 'question') {
    const label = asText(args.named.type);
    if (args.named.data) {
      const node = asNode(args.named.data);
      if (questionLabel(node, labels) !== label) throw new Error(`Unknown or mismatched question type: ${label}.`);
      return [node];
    }
    if (label !== labels['choice:letters'] && label !== labels['choice:radio']) throw new Error(`Unsupported question type: ${label}.`);
    const options = args.named.options;
    if (!Array.isArray(options) || !options.every(option => typeof option === 'string') || options.length < 2) throw new Error('@question needs at least two quoted options.');
    const teacherOnly = args.named.teacherOnly as { answer?: unknown } | undefined;
    const answer = teacherOnly?.answer;
    const correct = (options as string[]).indexOf(answer as string);
    if (teacherOnly && correct < 0) throw new Error('The teacher-only answer must match one of the options.');
    return [{ type: 'choice', attrs: { id: 'suiteScript', options, correct, display: 'radio' } }];
  }
  throw new Error(`Unknown SuiteScript command: @${name}.`);
}

function parseInline(line: string, labels: SuiteScriptTypes): JSONContent[] {
  const out: JSONContent[] = [];
  let prose = '';
  const flush = () => { if (prose) out.push({ type: 'text', text: prose }); prose = ''; };
  for (let at = 0; at < line.length;) {
    if (line.startsWith('@@', at)) { prose += '@'; at += 2; continue; }
    if (line[at] !== '@') { prose += line[at++]; continue; }
    const cmd = readCommand(line, at);
    if (!cmd) { prose += line[at++]; continue; }
    flush();
    out.push(...valueOf(cmd, labels).map(node => (node.type === 'media' ? { ...node, type: 'inlineMedia' } : node)));
    at = cmd.end;
  }
  flush();
  return out;
}

function statements(body: string): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  let start = 0; let line = 2; let startLine = 2; let depth = 0; let quoted = false; let escape = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (!depth && c === '@' && body[i + 1] === '@') { i++; continue; }
    if (!depth && c === '@') {
      const match = body.slice(i).match(/^@([A-Za-z][\w-]*)\(/);
      if (match && KNOWN.has(match[1])) { depth = 1; i += match[0].length - 1; continue; }
    }
    if (depth) {
      if (quoted) { if (escape) escape = false; else if (c === '\\') escape = true; else if (c === '"') quoted = false; }
      else { if (c === '"') quoted = true; else if (c === '(') depth++; else if (c === ')') depth--; }
    }
    if (c === '\n') {
      if (depth === 0) { out.push({ text: body.slice(start, i), line: startLine }); start = i + 1; startLine = line + 1; }
      line++;
    }
  }
  out.push({ text: body.slice(start), line: startLine });
  return out;
}

export function parseSuiteScript(text: string, labels: SuiteScriptTypes = {}): SuiteScriptParse {
  text = unfenceSuiteScript(text);
  if (!isSuiteScript(text)) return { content: [], errors: ['Missing SuiteScript v1 header.'] };
  if (text.length > SUITE_SCRIPT_MAX_CHARS) return { content: [], errors: [`SuiteScript is too long (maximum ${SUITE_SCRIPT_MAX_CHARS} characters).`] };
  const body = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').slice(1).join('\n');
  const lines = statements(body);
  if (lines.length > MAX_BLOCKS) return { content: [], errors: [`SuiteScript has too many blocks (maximum ${MAX_BLOCKS}).`] };
  const content: JSONContent[] = []; const errors: string[] = [];
  lines.forEach(({ text: line, line: lineNumber }) => {
    try {
      const start = readCommand(line, 0);
      if (start && start.end === line.length) {
        if (start.name === 'heading') {
          const value = start.args.positional[0];
          const data = value && typeof value === 'object' ? value as { level?: number; text?: string } : { level: 1, text: asText(value) };
          if (!Number.isInteger(data.level) || (data.level ?? 0) < 1 || (data.level ?? 0) > 6) throw new Error('Heading level must be 1–6.');
          content.push({ type: 'heading', attrs: { level: data.level }, content: [{ type: 'text', text: asText(data.text) }] }); return;
        }
        if (start.name === 'bullet' || start.name === 'numbered') {
          if (start.args.positional.length > 1 && !start.args.named.data) {
            const type = start.name === 'bullet' ? 'bulletList' : 'orderedList';
            content.push({ type, content: start.args.positional.map(value => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: asText(value) }] }] })) });
            return;
          }
          const item = start.args.named.data ? asNode(start.args.named.data) : { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: asText(start.args.positional[0]) }] }] };
          if (item.type !== 'listItem') throw new Error('List command needs a list item.');
          const type = start.name === 'bullet' ? 'bulletList' : 'orderedList';
          const last = content.at(-1);
          if (last?.type === type) last.content = [...(last.content ?? []), item];
          else content.push({ type, content: [item] });
          return;
        }
        if (start.name === 'element') { content.push(asNode(start.args.named.data ?? start.args.positional[0])); return; }
        if (start.name === 'timeline') { content.push(timelineNode(start.args)); return; }
        if (start.name === 'chart') { content.push(chartNode(start.args)); return; }
        if (start.name === 'map') { content.push(mapNode(start.args)); return; }
        if (start.name === 'calendar') { content.push(calendarNode(start.args)); return; }
        if (start.name === 'question') {
          const nodes = valueOf(start, labels);
          const prompt = start.args.named.prompt;
          if (typeof prompt === 'string') content.push({ type: 'paragraph', content: [{ type: 'text', text: prompt }, ...nodes] });
          else if (start.args.named.data && nodes.length === 1 && !['gap', 'choice', 'dropgap'].includes(nodes[0].type ?? '')) content.push(nodes[0]);
          else content.push(...nodes.map(node => ({ type: 'paragraph', content: [node] })));
          return;
        }
        if (['audio', 'video', 'image', 'pdf', 'collab'].includes(start.name)) {
          const nodes = valueOf(start, labels);
          content.push(...nodes.map(node => ['inlineMedia', 'picture'].includes(node.type ?? '') ? { type: 'paragraph', content: [node] } : node)); return;
        }
      }
      content.push({ type: 'paragraph', ...(line ? { content: parseInline(line, labels) } : {}) });
    } catch (error) { errors.push(`Line ${lineNumber}: ${error instanceof Error ? error.message : String(error)}`); }
  });
  let nextId = 0;
  const assignDraftIds = (node: JSONContent): void => {
    if (node.attrs?.id === 'suiteScript') node.attrs.id = `suiteScript-${++nextId}`;
    if (node.type === 'calendar') {
      for (const key of ['slots', 'expect'] as const) if (Array.isArray(node.attrs?.[key])) node.attrs![key] = (node.attrs![key] as Record<string, unknown>[]).map(item => item.id === 'suiteScript' ? { ...item, id: `suiteScript-${++nextId}` } : item);
    }
    if (node.type === 'map' && Array.isArray((node.attrs?.figure as { items?: unknown[] } | undefined)?.items)) {
      const figure = node.attrs!.figure as { items: Record<string, unknown>[] };
      figure.items = figure.items.map(item => item.id === 'suiteScript' ? { ...item, id: `suiteScript-${++nextId}` } : item);
    }
    if (node.type === 'timeline' && Array.isArray(node.attrs?.items)) {
      node.attrs.items = (node.attrs.items as Record<string, unknown>[]).map(item =>
        item.id === 'suiteScript' ? { ...item, id: `suiteScript-${++nextId}` } : item);
    }
    node.content?.forEach(assignDraftIds);
  };
  content.forEach(assignDraftIds);
  return { content: errors.length ? [] : content, errors };
}

// Messages cannot carry teacher keys or a private learner version. Convert a
// SuiteScript draft to text before inserting it into a recipient-visible chat.
export function suiteScriptMessageSafe(content: JSONContent[]): JSONContent[] {
  const visible = (node: JSONContent): string => {
    if (node.type === 'text') return node.text ?? '';
    if (node.type === 'choice') return (node.attrs?.options as string[] | undefined)?.join(' / ') ?? '';
    if (node.type === 'gap') return '________';
    if (node.type === 'stress') return (node.attrs?.syllables as string[] | undefined)?.join('') ?? '';
    if (node.type === 'inlineMedia' || node.type === 'media') return node.attrs?.kind === 'video' ? '[Video]' : '[Audio]';
    if (node.type === 'hardBreak') return '\n';
    // Unknown nodes can carry private notes or answers in their descendants.
    // The message projection is allowlisted, never a generic content walk.
    if (!['paragraph', 'heading', 'listItem', 'bulletList', 'orderedList'].includes(node.type ?? '')) return '[Activity]';
    return (node.content ?? []).map(visible).join(node.type === 'paragraph' ? '' : ' ');
  };
  return content.map(node => ({ type: 'paragraph', content: [{ type: 'text', text: visible(node) }] }));
}
