import { PARTNERS } from '../../../functions/speaking/partners.js';
import { IMAGE_SIZES, IMAGE_STYLES, SFX_KEYS, briefNode, briefOf, sfxKey, styleKey } from '../mediaBrief';
import { DEVELOPMENT_FORMS, OBSERVE_CRITERIA, type TTKind } from '../../training/developmentForms';
import { formQuestions, OBSERVER_FILLS } from '../../training/whoFills';
import { distance, field, halvesOf, nameKey, optionsOf, signs, split, unbullet } from './syntax';
import { linesOf } from './formsQuestions';
import { newSay, sayNode } from '../../pronunciation/model';
import type { Attrs, Form, Item, Node, Reader, Setting, Writer } from './types';

// Pictures and sound, charts, maps, times and dates, tables, places to write and hand in work, questionnaires
// and the forms for teachers’ own training.

const some = (it: Item) => !!it.body?.some((l) => l.trim());
const num = (t: string) => Number(t.replace(',', '.').replace(/−/g, '-'));
/** A flag that stands for one value of a setting. */
const only = (n: string, p: string, value: unknown, also?: string[]): Setting => ({ n, also, p, t: 'flag', read: () => value, write: (v) => (v === value ? '' : null) });
const minutes = (p: string, n = 'minutes'): Setting => ({ n, also: ['time', 'time limit'], p, t: 'number', read: (t) => { const m = /(\d+(?:[.,]\d+)?)\s*(s\w*)?/i.exec(signs(t)); return m ? Math.round(num(m[1]) * (m[2] ? 1 : 60)) : undefined; }, write: (v) => String(Math.round((v / 60) * 100) / 100) });
/** What learners get back from a tool with feedback (functions/ai/feedback-choice.js): nothing said is general feedback. */
const feedbackSetting: Setting = { n: 'feedback', p: 'feedback', t: 'list', read: (t) => { const all = optionsOf(t); return /^(a )?mark$/i.test(all[0] ?? '') ? { kind: 'mark', areas: [], guide: null } : /^general/i.test(all[0] ?? '') ? undefined : { kind: 'areas', areas: all.slice(0, 3), guide: null }; }, write: (v) => (v?.kind === 'mark' ? 'a mark' : v?.kind === 'areas' && v.areas?.length ? v.areas.join(' / ') : null) };

// ---- Charts
const COLOURS = ['#443a40', '#9b86b5', '#6e9aa0', '#d69b68', '#b9c0ad', '#c76d6d'];
const chartOf = (chart: string, title: string, categories: string[], series: [string, number[]][]) => ({ kind: 'chart', chart, title, categories, series: series.map(([name, values], i) => ({ name, values, color: COLOURS[i % COLOURS.length], dashed: false })) });
const F = (n: string, key: string, t: Setting['t'], also?: string[]): Setting => ({ n, also, p: 'figure.' + key, t });

// ---- Maps
const PLACES = ['road', 'river', 'footpath', 'wall', 'fence', 'bridge', 'area', 'building', 'room', 'zone', 'water', 'roundabout', 'tree', 'gate', 'tower', 'door', 'compass', 'icon', 'marker', 'label', 'key'];
const pct = (n: number | undefined) => String(Math.round((n ?? 0) * 10000) / 100), part = (t: string) => Math.round(num(t) * 100) / 10000;
const N = '-?\\d+(?:[.,]\\d+)?', PAIR = new RegExp(`(${N})\\s*[,;]\\s*(${N})`, 'g');
const mapItem = (id: string, l: string): Attrs | null => {
  const [place, label] = halvesOf(split(l, /;/)[0]), m = /^\s*([\p{L} ]+?)\s*(?:\bat\b|\bfrom\b|:)?\s*(?=-?\d)(.*)$/iu.exec(place), kind = m ? PLACES.find((k) => nameKey(m[1]) === k || nameKey(m[1]) === k + 's') : undefined;
  if (!m || !kind) return null;
  const points = [...m[2].matchAll(PAIR)].map((x) => ({ x: part(x[1]), y: part(x[2]) }));
  return points.length ? { id, kind, ...(points.length > 1 ? { points } : points[0]), label: field(label ?? '') } : null;
};
const SIZE: Record<string, number[]> = { building: [0.14, 0.12], room: [0.2, 0.2], zone: [0.24, 0.2], water: [0.2, 0.14], area: [0.2, 0.2], roundabout: [0.08, 0.1] };
const sizeOf = (kind: string) => SIZE[kind] ?? [0.06, 0.08];
const MAP: Setting[] = [
  { n: 'size', p: '__size', t: 'text', bare: true, read: (t) => { const m = new RegExp(`^\\s*(${N})\\s*(?:×|x|by)\\s*(${N})\\s*$`, 'i').exec(signs(t)); return m ? [part(m[1]), part(m[2])] : undefined; } },
  { n: 'look', also: ['style'], p: 'style', t: 'text' }, { n: 'pattern', p: 'pattern', t: 'text' }, { n: 'picture', also: ['symbol'], p: 'icon', t: 'text' }, { n: 'turned', p: 'rotation', t: 'number' }, { n: 'map', p: 'panel', t: { before: 0, after: 1 } },
];

// ---- Days and times
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function clockTime(text: string): string | undefined {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*$/i.exec(signs(text));
  if (!m || Number(m[1]) > 24 || Number(m[2] ?? 0) > 59) return undefined;
  const h = (Number(m[1]) % (m[3] ? 12 : 24)) + (/^p/i.test(m[3] ?? '') ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`;
}
/** “Monday 14:00” or “day 3 9:30–10:30”: the day (from 0), the time and when it ends. */
function when(text: string): { day: number; time: string; end?: string } | null {
  const m = /^\s*(?:(\p{L}+)\.?|day\s*(\d+)|(\d{1,2})(?!\s*[:.]))\s*(?:[,at]*\s+(.+))?$/iu.exec(signs(text));
  if (!m) return null;
  const day = m[1] ? DAYS.findIndex((d) => m[1].length > 2 && d.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 9))) : Number(m[2] ?? m[3]) - 1, [a, b] = (m[4] ?? '').split(/\s*(?:–|-|to)\s*/);
  if (day < 0 || (a && !clockTime(a)) || (b && !clockTime(b))) return null;
  return { day, time: a ? clockTime(a)! : '', ...(b ? { end: clockTime(b) } : {}) };
}
const shortTime = (t: string) => t.replace(/^0(?=\d:)/, '');
const dayName = (day: number, days = 7) => (day < 7 && days <= 7 ? DAYS[day] : `day ${day + 1}`);
const hour: Setting['read'] = (t) => { const x = clockTime(t); return x ? Number(x.slice(0, 2)) || (/24/.test(t) ? 24 : 0) : undefined; };
const SPAN: Setting[] = [{ n: 'from', p: 'from', t: 'number', read: hour }, { n: 'to', p: 'to', t: 'number', read: hour }, { n: 'minutes', also: ['each'], p: 'step', t: 'number' }, { n: 'days', p: 'days', t: 'number' }];
/** What a calendar needs to show its events: when it starts and ends, and whether learners fill something in. */
function fitTo(slots: Attrs[], view = 'week'): Attrs {
  const hours = slots.filter((s) => s.time).map((s) => Number(s.time.slice(0, 2))), out: Attrs = {};
  if (slots.some((s) => s.blank)) out.mode = 'slots';
  if (slots.some((s) => /:[1-5]\d$/.test(s.time ?? ''))) out.step = 30;
  if (hours.length && Math.min(...hours) < 9) out.from = Math.min(...hours);
  if (hours.length && Math.max(...hours) >= 17) out.to = Math.max(...hours) + 1;
  if (view !== 'month' && slots.some((s) => s.day > 4)) out.days = 7;
  return out;
}
const CAL = (own: string[], a: Attrs) => own.map((k) => (k === 'mode' ? ({ slots: '; learners fill it in', create: '; learners add events', read: '; learners read it' } as Attrs)[a.mode ?? 'read'] : `; ${k === 'step' ? 'minutes' : k}: ${a[k] ?? ''}`)).join('');
const SLOT: Setting[] = [
  { n: 'answer', also: ['answers', 'correct'], p: 'answers', t: 'list' }, { n: 'choices', also: ['options'], p: 'options', t: 'list' }, { n: 'example', p: 'example', t: 'flag' }, { n: 'learners can move it', p: 'locked', t: 'flag', read: () => false, write: (v) => (v === false ? '' : null) },
];

// ---- Questionnaires and reflection
const questionSettings: Setting[] = [
  { n: 'scale', also: ['rating', 'scale from', 'points from'], p: '__scale', t: 'text', bare: true, read: (t) => { const m = /^\s*(?:scale|rating)?\s*(?:from)?\s*1\s*(?:–|-|to)\s*(\d+)\s*$/i.exec(signs(t)); return m ? Number(m[1]) : /^\s*(?:scale|rating)?\s*$/i.test(t) ? 5 : undefined; } },
  ...([['faces', 'emoji', ['smileys', 'emojis']], ['thumbs', 'thumbs', ['thumbs up']], ['stars', 'stars', []], ['choose several', 'multi', ['more than one answer', 'several answers', 'tick all']], ['put in order', 'rank', ['rank', 'ranking']], ['tick', 'checklist', ['checklist', 'tick boxes']], ['open answer', 'text', ['comment', 'open', 'written answer', 'text']], ['choose one', 'single', ['one answer']]] as [string, string, string[]][])
    .map(([n, value, also]) => only(n, 'type', value, also)),
  { n: 'low', also: ['left', 'at one end', '1'], p: 'low', t: 'text' }, { n: 'high', also: ['right', 'at the other end', '5'], p: 'high', t: 'text' }, { n: 'points', p: 'points', t: 'list', read: (t) => optionsOf(t).map(num).filter(Number.isFinite) },
];
const askOf = (line: string, r: Reader, kind: 'survey' | 'reflect'): Attrs => {
  const a: Attrs = {}, main = r.settings(line, questionSettings, a), scale = a.__scale as number | undefined, [prompt, all] = halvesOf(main), options = all === null ? null : optionsOf(all).map(field);
  delete a.__scale;
  const type = a.type ?? (scale ? 'scale' : options ? (kind === 'survey' ? 'single' : 'choice') : 'text');
  const kindOf = kind === 'reflect' ? ({ emoji: 'faces', single: 'choice', multi: 'checklist' } as Attrs)[type] ?? type : ({ checklist: 'multi', stars: 'scale' } as Attrs)[type] ?? type;
  const out: Attrs = { id: r.id(), type: kindOf, prompt: field(prompt) };
  if (kindOf === 'scale') { out[kind === 'survey' ? 'max' : 'points'] = scale ?? 5; out.low = a.low ?? 'Not at all'; out.high = a.high ?? (kind === 'survey' ? 'Very much' : 'Very'); }
  if (options) out.options = options;
  if (kind === 'survey' && a.points?.length) out.points = a.points;
  return out;
};
const NAMES: Attrs = { emoji: 'faces', faces: 'faces', thumbs: 'thumbs', stars: 'stars', multi: 'choose several', rank: 'put in order', checklist: 'tick' };
const askLine = (q: Attrs, w: Writer, kind: 'survey' | 'reflect'): string => {
  const usual = kind === 'survey' ? 'Very much' : 'Very', scale = q.type === 'scale' ? `; scale 1–${(kind === 'survey' ? q.max : q.points) ?? 5}${q.low !== 'Not at all' ? `; low: ${w.field(q.low)}` : ''}${q.high !== usual ? `; high: ${w.field(q.high)}` : ''}` : '';
  return `${w.field(q.prompt)}${q.options ? ` = ${w.list(q.options)}` : ''}${scale}${NAMES[q.type] ? `; ${NAMES[q.type]}` : ''}${kind === 'survey' && q.points?.length ? `; points: ${q.points.join(' / ')}` : ''}`;
};
const RANGE = /^\s*(?:score|scores|points)?\s*(-?\d+)\s*(?:–|-|to)\s*(-?\d+)\s*(?:points)?\s*$/i;

const reflect = (about: 'self' | 'peer', n: string, also: string[], eg: string, cando = false): Form => {
  const usual = (q: Attrs) => q.type === 'scale' && q.points === 3 && q.low === 'Not yet' && q.high === 'Yes, easily';
  return {
    n, also, type: 'reflect', eg, is: (a) => (a.about ?? 'self') === about && (!cando || (!!a.items?.length && a.items.every(usual))), base: () => ({ type: 'reflect', attrs: { about, items: [] } }), tell: cando ? 'something learners can do on each line' : 'a question on each line, with ; stars, ; faces, ; scale 1–5, or = choices',
    main: { n: 'title', p: 'title', t: 'text' }, settings: [only('the teacher chooses who gives feedback to whom', 'pairing', 'teacher', ['the teacher pairs learners']), { n: 'show them to each other', also: ['share'], p: 'share', t: 'flag' }],
    read: (it, node, r) => { if (some(it)) node.attrs!.items = it.body!.map(unbullet).filter(Boolean).map((l) => (cando ? { id: r.id(), type: 'scale', prompt: field(l), points: 3, low: 'Not yet', high: 'Yes, easily' } : askOf(l, r, 'reflect'))); },
    write: (node, w) => ({ lines: node.attrs?.items?.length ? node.attrs.items.map((q: Attrs) => (cando ? w.field(q.prompt) : askLine(q, w, 'reflect'))) : undefined }),
  };
};

// ---- Teacher training: a name and its words on each line
const KNOWN: Partial<Record<TTKind, [string, string][]>> = {
  analysis: [['target', 'Target language'], ['context', 'Context and model sentence'], ['meaning', 'Meaning'], ['form', 'Form'], ['pron', 'Pronunciation'], ['appropriacy', 'Use, register and appropriacy']],
  plan: [['aim', 'Main aim'], ['subaims', 'Subsidiary aims'], ['level', 'Level and length'], ['assume', 'Assumptions']],
  observe: [['who', 'Teacher'], ['by', 'Observer'], ['when', 'Lesson and date'], ['strengths', 'Strengths'], ['actions', 'Action points for the next lesson']],
  loop: [['tech', 'The technique'], ['why', 'What I did, and why'], ['qs', 'Questions for you']],
};
const fieldsOf = (kind: TTKind): [string, string][] => KNOWN[kind] ?? (DEVELOPMENT_FORMS[kind]?.fields ?? []).map((f) => [f.id, f.label] as [string, string]);
// The questions the trainer fills in (src/training/whoFills.ts), by their names. A new observation form's are one setting.
const theTrainers = (kind: TTKind): Setting => {
  const names = formQuestions({ kind }).map((id) => [id, fieldsOf(kind).find(([k]) => k === id)?.[1] ?? OTHER[id] ?? OBSERVE_CRITERIA.flatMap((g) => g.items).find((c) => c.id === id)?.t ?? id] as const);
  const usual = kind === 'observe' ? OBSERVER_FILLS.join() : '';
  return { n: 'the trainer fills in', also: ['trainer fills in', 'for the trainer'], p: 'trainer', t: 'list',
    read: (t) => { const said = optionsOf(t).map((x) => nameKey(x)); if (usual && said[0] === nameKey('the observer’s part')) return OBSERVER_FILLS; const ids = names.filter(([, label]) => said.includes(nameKey(label))).map(([id]) => id); return ids.length ? ids : undefined; },
    write: (v: string[] | null) => (!v?.length ? null : v.join() === usual ? 'the observer’s part' : names.filter(([id]) => v.includes(id)).map(([, label]) => label).join(' / ')) };
};
const OTHER: Record<string, string> = { ccqs: 'Concept-checking questions', problems: 'Anticipated problems', stages: 'Stages' };
const training = (kind: TTKind, n: string, also: string[], mode: string): Form => {
  const all = fieldsOf(kind);
  return {
    n, also, type: 'tt', is: (a) => (a.kind ?? 'analysis') === kind, base: () => ({ type: 'tt', attrs: { kind, mode, data: {} } }), main: { n: 'title', p: 'title', t: 'text' },
    settings: [mode === 'model' ? only('trainees complete it', 'mode', 'complete') : only('a model to read', 'mode', 'model'), ...(kind === 'loop' ? [] : [theTrainers(kind)])],
    read: (it, node, r) => {
      let last = '';
      for (const l of it.body ?? []) {
        if (!l.trim()) continue;
        const [a, b] = halvesOf(l), key = nameKey(a), hit = b === null ? undefined : all.find(([id, label]) => nameKey(label) === key || id === key) ?? all.map((f) => [distance(nameKey(f[1]), key) / Math.max(key.length, 1), f] as const).sort((x, y) => x[0] - y[0]).find(([d]) => d < 0.3)?.[1];
        if (hit) { last = hit[0]; node.attrs!.data[last] = field(b!); } else if (last) node.attrs!.data[last] += '\n' + field(l); else r.note(it.line, `We don’t know “${field(a)}” in {${n}}. Its lines are: ${all.map(([, x]) => x).join(', ')}.`);
      }
    },
    write: (node, w) => { const d = node.attrs?.data ?? {}, rows = all.filter(([id]) => typeof d[id] === 'string' && d[id]).map(([id, label]) => `${label} = ${w.field(d[id])}`); return { lines: rows.length ? rows : undefined }; },
    eg: `{${n}:\n${all.slice(0, 2).map(([, label]) => `${label} = …`).join('\n')}\n}`,
  };
};

// ---- Pictures and sound still to be made or added
const SCRIPTS = { hidden: 'none', shown: 'show', 'line by line': 'karaoke' };
/** A recording whose script nobody has chosen for follows the task's gaps (lib/scriptGaps.ts). Written without a script; one with it was chosen. */
const follows = (type: string, kind: string) => type === 'media' && kind === 'audio';
const player = (type: 'media' | 'inlineMedia', kind: 'audio' | 'video', n: string, also: string[], eg: string): Form => ({
  n, also, type, ...(type === 'inlineMedia' ? { inline: true as const } : {}), is: (a) => (a.kind ?? 'audio') === kind, base: () => ({ type, attrs: { kind, ...(type === 'inlineMedia' ? { scriptMode: 'none' } : {}), ...(follows(type, kind) ? { scriptAuto: true } : {}) } }), eg,
  main: { n: 'title', p: 'title', t: 'text' },
  settings: [{ n: 'plays', also: ['times'], p: 'plays', t: 'number' }, { n: 'script', p: 'scriptMode', t: SCRIPTS }],
  tell: n === 'recording' ? 'with lines, a recording for the teacher to make: a name and a colon before each line' : undefined,
  write: (node) => {
    const said = follows(type, kind) && !node.attrs?.scriptAuto && Object.entries(SCRIPTS).find(([, mode]) => mode === (node.attrs?.scriptMode ?? 'karaoke'))?.[0];
    if (said) return { after: `; script: ${said}`, done: ['scriptMode'] };
  },
  read: (it, node, r) => {
    if (follows(type, kind) && it.set.has('scriptMode')) node.attrs!.scriptAuto = false;
    if (n !== 'recording' || !some(it) || it.kept) return;
    const names: string[] = [], lines = linesOf({ ...it, main: '' }).map((l) => { const m = /^\**([^:{}]{1,40}?)\**:\**\s+(.*)$/.exec(l), role = m ? field(m[1]) : names[0] ?? 'Narrator'; if (!names.includes(role)) names.push(role); return { role, say: field(m ? m[2] : l) }; });
    return briefNode(briefOf({ kind: 'recording', title: node.attrs!.title ?? '', lines, voices: names.map((role) => ({ role })) }), r.id()) as Node;
  },
});
const brief = (kind: string) => (a: Attrs) => a.brief?.kind === kind;
const B = (n: string, key: string, t: Setting['t'], also?: string[]): Setting => ({ n, also, p: 'brief.' + key, t });
const STYLE: Setting = { n: 'style', p: '__style', t: 'text', read: (t) => IMAGE_STYLES.find((s) => s.key === styleKey(field(t)) || s.key === nameKey(t))?.name, write: (v) => styleKey(v) };
const pictureBrief = (a: Attrs, r: Reader): Node => briefNode(briefOf({ kind: 'image', alt: a.alt ?? '', scene: a.__scene ?? a.alt ?? '', style: a.__style ?? '', size: a.__shape ?? '4:3', use: 'screen' }), r.id()) as Node;

const SCOPE = { 'whole class': 'class', 'pairs or groups': 'group', 'each learner': 'solo' };
const scope = (usual: string): Setting => ({ n: 'for', also: ['shared by'], p: 'scope', t: SCOPE, bare: true, always: undefined, write: (v) => (v === usual ? null : Object.entries(SCOPE).find(([, x]) => x === v)?.[0] ?? null) });
const level = (n: number): Form => ({ n: n === 1 ? 'large heading' : 'medium heading', also: n === 1 ? ['heading 1'] : ['heading 2'], type: 'heading', is: (a) => a.level === n, base: () => ({ type: 'heading', attrs: { level: n } }), read: (it, node, r) => { node.content = r.inline(it.main); if (!node.content.length) delete node.content; }, write: (node, w) => ({ main: w.inline(node.content) }), eg: n === 1 ? '{large heading: Unit 4}' : '{medium heading: Part 1}' });
/** The bars in a table’s cell that aren’t the table’s own. */
const cellText = (text: string) => { let depth = 0; return text.replace(/\\.|[{}|]/g, (c) => { if (c === '{') depth++; else if (c === '}') depth--; return c === '|' && !depth ? '\\|' : c; }); };
export const tableLines = (node: Node, w: Writer): string[] => {
  const rows = node.content ?? [], out = rows.map((r) => `| ${(r.content ?? []).map((c) => cellText((c.content ?? []).every((p) => p.type === 'paragraph' && !p.content?.length) ? '' : w.line(c.content))).join(' | ')} |`);
  if (rows[0]?.content?.length && rows[0].content.every((c) => c.type === 'tableHeader')) out.splice(1, 0, `|${rows[0].content.map(() => ' --- |').join('')}`);
  return out;
};
const listForm = (type: string, n: string, also: string[]): Form => ({
  n, also, type, rich: true, base: () => ({ type, attrs: {}, content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }), settings: type === 'orderedList' ? [{ n: 'letters', p: 'listType', t: { yes: 'a', capitals: 'A', no: '1' } }, { n: 'starts at', p: 'start', t: 'number' }] : [],
  read: (it, node, r) => {
    const rows = (some(it) ? it.body! : split(it.main, /\s*\|\s*/)).filter((l) => l.trim());
    if (!rows.length || !rows[0]) return;
    const made = r.blocks(rows.map((l) => (/^\s*(?:[-*•]|\d{1,3}[.)])\s/.test(l) ? l : /^\s/.test(l) ? l : `- ${l}`))), items = made.flatMap((b) => (b.type === 'bulletList' || b.type === 'orderedList' ? b.content ?? [] : [{ type: 'listItem', content: [b] }]));
    if (made.length === 1 && made[0].type === type && made[0].attrs?.start && node.attrs!.start === undefined) node.attrs!.start = made[0].attrs.start;
    node.content = items;
  },
  write: (node, w) => ({ lines: w.blocks([{ ...node, attrs: {} }]).split('\n') }), eg: type === 'orderedList' ? '{numbered list; letters\n1. first\n2. second\n}' : '{bulleted list:\n- first\n- second\n}',
});

export const shownForms: Form[] = [
  {
    n: 'picture', also: ['image', 'photo', 'illustration'], type: 'picture', inline: true, base: () => ({ type: 'picture', attrs: { alt: '' } }), main: { n: 'description', also: ['alt text', 'alt'], p: 'alt', t: 'text' },
    settings: [{ n: 'scene', also: ['shows', 'brief'], p: '__scene', t: 'text' }, STYLE, { n: 'shape', also: ['size'], p: '__shape', t: 'text', read: (t) => IMAGE_SIZES.find((x) => x === signs(t).trim()) }, { n: 'description', also: ['alt text', 'alt'], p: 'alt', t: 'text' }, { n: 'caption', p: '__caption', t: 'text', read: (t) => t }, { n: 'credit', p: 'credit', t: 'text' }],
    // A picture already in the lesson comes back by its code. Any other is one to make or add.
    read: (it, node, r) => { const a = node.attrs!, caption = a.__caption as string | undefined; if (!it.kept) return pictureBrief(a, r); if (caption) node.content = r.inline(caption); for (const k of ['__scene', '__style', '__shape', '__caption']) delete a[k]; },
    write: (node, w) => ({ main: w.field(node.attrs?.alt), after: node.content?.length ? `; caption: ${w.inline(node.content)}` : '' }),
    eg: '{picture: a busy street market; scene: People buy fruit at a street market in the morning.; style: photo}', tell: 'what is in the picture. The teacher makes it or adds one',
  },
  {
    n: 'picture', type: 'mediaBrief', inline: true, is: brief('image'), base: () => pictureBrief({}, { id: () => '' } as Reader), eg: '{picture: a red bus}',
    write: (node, w) => { const b = node.attrs?.brief ?? {}; return { main: w.field(b.alt), after: `${b.scene && b.scene !== b.alt ? `; scene: ${w.field(b.scene)}` : ''}${styleKey(b.style) ? `; style: ${styleKey(b.style)}` : ''}${b.size !== '4:3' ? `; shape: ${b.size}` : ''}` }; },
  },
  player('media', 'audio', 'recording', ['sound or video', 'audio', 'listening', 'sound recording', 'track'], '{recording: At the station\nAna: Excuse me, is this the train to York?\nBen: No, it leaves from platform two.\n}'),
  player('media', 'video', 'video', ['video clip', 'film'], '{video: A day at the market}'),
  player('inlineMedia', 'audio', 'recording in the line', ['sound in the line', 'small recording'], '{recording in the line: ship}'),
  player('inlineMedia', 'video', 'video in the line', ['small video'], '{video in the line: ship}'),
  {
    n: 'recording', type: 'mediaBrief', is: brief('recording'), base: () => ({ type: 'mediaBrief', attrs: { brief: briefOf({ kind: 'recording' }) } }), eg: '{recording: At the station\nAna: Hello.\n}',
    write: (node, w) => { const b = node.attrs?.brief ?? {}; return { main: w.field(b.title), lines: (b.lines ?? []).map((l: Attrs) => `${w.field(l.role)}: ${w.field(l.say)}`) }; },
  },
  {
    n: 'song', type: 'mediaBrief', is: brief('song'), base: () => ({ type: 'mediaBrief', attrs: { brief: briefOf({ kind: 'song' }) } }), main: { n: 'title', p: 'brief.title', t: 'text' },
    settings: [B('kind of music', 'genre', 'text', ['genre', 'style']), B('speed', 'tempo', 'text', ['tempo']), B('voice', 'vocals', 'text', ['vocals']), B('level', 'level', 'text'), B('for', 'audience', { 'young learners': 'Young learners', teenagers: 'Teenagers', adults: 'Adults' }), B('seconds', 'seconds', 'number'), B('words to keep', 'keep', 'list'), B('notes', 'notes', 'text')],
    read: (it, node, r) => { const b = node.attrs!.brief, lyrics: { part: string; lines: string[] }[] = []; for (const l of it.body ?? []) { const m = /^\s*(?:#{2,6}\s+(.*)|\[(.*)\])\s*$/.exec(l); if (m) lyrics.push({ part: field(m[1] ?? m[2]), lines: [] }); else if (l.trim()) { if (!lyrics.length) lyrics.push({ part: 'Verse', lines: [] }); lyrics[lyrics.length - 1].lines.push(field(l)); } } return briefNode(briefOf({ ...b, kind: 'song', ...(lyrics.length ? { lyrics } : {}) }), r.id()) as Node; },
    write: (node, w) => ({ lines: node.attrs?.brief?.lyrics?.length ? node.attrs.brief.lyrics.flatMap((p: Attrs) => [`### ${w.field(p.part)}`, ...p.lines.map(w.field)]) : undefined }),
    eg: '{song: Every single morning; kind of music: pop; level: A2\n### Verse\nI wake up early every day\n### Chorus\nEvery single morning, I sing\n}', tell: 'the parts after ###, then their lines',
  },
  {
    n: 'sound effect', also: ['sound', 'noise'], type: 'mediaBrief', inline: true, is: brief('sound'), base: () => ({ type: 'mediaBrief', attrs: { brief: briefOf({ kind: 'sound' }) } }), main: { n: 'sound', p: 'brief.sound', t: 'text' }, settings: [B('seconds', 'seconds', 'number'), B('when', 'plays', 'text')],
    read: (it, node, r) => { const s = String(node.attrs!.brief.sound ?? ''); if (s && !sfxKey(s)) r.note(it.line, `We can’t make the sound “${s}”. We can make: ${SFX_KEYS.join(', ')}.`); return { ...node, attrs: { ...node.attrs, id: r.id() } }; }, eg: '{sound effect: doorbell}',
  },
  { n: 'PDF', also: ['pdf page', 'pdf file'], type: 'pdfBlock', base: () => ({ type: 'pdfBlock', attrs: {} }), main: { n: 'title', p: 'title', t: 'text' }, read: (it, _node, r) => { if (it.kept) return; r.note(it.line, 'A PDF can’t come with the text. Add it here from My Files.'); return {}; }, eg: '{PDF: Unit 4}' },
  { n: 'web link', also: ['link', 'link card', 'website link', 'url'], type: 'linkCard', base: () => ({ type: 'linkCard', attrs: { url: '' } }), main: { n: 'address', p: 'url', t: 'text' }, settings: [{ n: 'title', p: 'title', t: 'text' }, { n: 'note', p: 'note', t: 'text' }], eg: '{web link: https://www.example.com; title: The weather today}' },
  {
    n: 'chart', also: ['graph', 'bar chart', 'line graph', 'pie chart', 'figure'], type: 'chart', base: () => ({ type: 'chart', attrs: { figure: chartOf('bars', 'How we get to school', ['Bus', 'Bike', 'On foot'], [['Class A', [12, 5, 8]], ['Class B', [9, 7, 10]]]) } }),
    settings: [
      { n: 'kind', also: ['type'], p: 'figure.chart', t: { bars: 'bars', lines: 'lines', pie: 'pie', table: 'table' }, bare: true, always: true }, { n: 'series', also: ['colours', 'legend'], p: '__series', t: 'list', read: (t) => optionsOf(t).map(field) },
      F('unit', 'unit', 'text'), F('along the bottom', 'xLabel', 'text', ['x axis']), F('up the side', 'yLabel', 'text', ['y axis']), F('lying down', 'horizontal', 'flag', ['horizontal']), F('numbers shown', 'showValues', 'flag', ['show the numbers']), F('lowest', 'min', 'number'), F('highest', 'max', 'number'), F('steps', 'step', 'number'), F('small print', 'footnote', 'text', ['source']), { n: 'caption', p: 'caption', t: 'text' },
    ],
    read: (it, node, r) => {
      const f = node.attrs!.figure, names = node.attrs!.__series as string[] | undefined; delete node.attrs!.__series;
      const rows = linesOf({ ...it, main: '' }).map(halvesOf).filter(([a, b]) => { if (b === null) r.note(it.line, `“${field(a)}” in this chart has no numbers. Write each line like this: Monday = 10 / 14.`); return b !== null; });
      if (rows.length) { const values = rows.map(([, b]) => optionsOf(b!).map((x) => num(/-?[\d.,]+/.exec(signs(x).replace(/,(?=\d{3}\b)/g, ''))?.[0] ?? '0'))), wide = Math.max(...values.map((v) => v.length)); node.attrs!.figure = { ...f, ...chartOf(f.chart, '', rows.map(([a]) => field(a)), Array.from({ length: wide }, (_, i) => [names?.[i] ?? (wide > 1 ? `Series ${i + 1}` : ''), values.map((v) => v[i] ?? 0)])) }; }
      else if (names) f.series.forEach((s: Attrs, i: number) => { s.name = names[i] ?? s.name; });
      if (it.main) node.attrs!.figure.title = field(it.main);
    },
    write: (node, w) => { const f = node.attrs?.figure; if (!f) return {}; const s = (f.series ?? []) as Attrs[]; return { main: `${w.field(f.title)}${s.some((x) => x.name) ? `; series: ${w.list(s.map((x) => x.name ?? ''))}` : ''}`, lines: (f.categories ?? []).map((c: string, i: number) => `${w.field(c)} = ${s.map((x) => x.values?.[i] ?? 0).join(' / ')}`) }; },
    eg: '{chart: Free time in hours; bars; series: Men / Women\nSport = 6 / 5\nReading = 3 / 4\nTelevision = 14 / 12\n}', tell: 'bars, lines, pie or table, then the numbers for each group',
  },
  {
    n: 'map', also: ['plan', 'town map', 'floor plan'], type: 'map', base: () => ({ type: 'map', attrs: { figure: { kind: 'map', title: 'New map', items: [{ id: 'm1', kind: 'compass', x: 0.92, y: 0.14, w: 0.06, h: 0.08, label: '' }], showBorder: true } } }),
    settings: [{ n: 'before and after', p: '__pair', t: 'flag' }, { n: 'caption', p: 'caption', t: 'text' }], tell: 'a place on each line: how far from the left and from the top, from 0 to 100, then its name',
    read: (it, node, r) => {
      const f = node.attrs!.figure, pair = node.attrs!.__pair; delete node.attrs!.__pair;
      const items = linesOf({ ...it, main: '' }).map((l) => {
        const own: Attrs = {}, item = mapItem(r.id(), r.settings(l, MAP, own));
        if (!item) { r.note(it.line, `We couldn’t read “${field(l)}” in this map. Write each line like this: building at 20, 30 = Bank.`); return null; }
        const { __size, ...more } = own;
        const [w, h] = __size ?? (item.points ? [] : sizeOf(item.kind));
        return { ...item, ...(w === undefined ? {} : { w, h }), ...more };
      }).filter(Boolean);
      if (items.length) f.items = items;
      if (it.main) f.title = field(it.main); else if (items.length) f.title = '';
      if (pair) f.panels = [{ title: 'Before' }, { title: 'After' }];
    },
    write: (node, w) => {
      const f = node.attrs?.figure; if (!f) return {};
      return { main: `${w.field(f.title)}${f.panels ? '; before and after' : ''}`, lines: (f.items ?? []).map((i: Attrs) => `${i.kind} ${i.points ? `from ${i.points.map((p: Attrs) => `${pct(p.x)}, ${pct(p.y)}`).join(' to ')}` : `at ${pct(i.x)}, ${pct(i.y)}`}${i.label ? ` = ${w.field(i.label)}` : ''}${i.w === undefined || (!i.points && i.w === sizeOf(i.kind)[0] && i.h === sizeOf(i.kind)[1]) ? '' : `; size: ${pct(i.w)} × ${pct(i.h)}`}${w.settings(i, {}, MAP.slice(1))}`) };
    },
    eg: '{map: Our town\nroad from 0, 50 to 100, 50 = High Street\nbuilding at 20, 30 = Bank\nbuilding at 60, 70 = Library\ntree at 80, 20\n}',
  },
  {
    n: 'timeline', also: ['time line', 'tense timeline'], type: 'timeline', base: () => ({ type: 'timeline', attrs: { items: [] } }), main: { n: 'title', p: 'title', t: 'text' }, tell: 'event, point, in progress, period, repeated, arrow or not sure, from 0 (past) to 100 (future). Now is at 60',
    settings: [{ n: 'sentence', also: ['example'], p: 'sentence', t: 'text' }, { n: 'now', p: '__now', t: 'text', read: (t) => (nameKey(t) === 'hidden' ? null : num(t)) }, { n: 'past and future', p: 'ends', t: 'flag' }],
    read: (it, node, r) => {
      const a = node.attrs!; if ('__now' in a) { if (a.__now === null) a.showNow = false; else a.now = Math.round(a.__now * 10); } delete a.__now;
      const kinds: Attrs = { event: 'event', point: 'point', moment: 'point', 'in progress': 'wave', progress: 'wave', period: 'period', repeated: 'repeat', repeat: 'repeat', arrow: 'arrow', 'not sure': 'question', question: 'question' };
      const items = linesOf({ ...it, main: '' }).map((l) => {
        const own: Attrs = {}, main = r.settings(l, TIME, own), [place, label] = halvesOf(main), m = new RegExp(`^(.+?)\\s*(?:at|from|:)?\\s*(${N})(?:\\s*(?:to|–|-)\\s*(${N}))?$`, 'i').exec(signs(place)), kind = m && kinds[nameKey(m[1])];
        if (!m || !kind) { r.note(it.line, `We couldn’t read “${field(l)}” in this timeline. Write each line like this: event at 30 = I met Ana.`); return null; }
        return { id: r.id(), kind, x: Math.round(num(m[2]) * 10), ...(m[3] ? { x2: Math.round(num(m[3]) * 10) } : kind === 'wave' || kind === 'period' || kind === 'repeat' || kind === 'arrow' ? { x2: Math.min(1000, Math.round(num(m[2]) * 10) + 200) } : {}), ...(label === null ? {} : { label: field(label) }), ...own };
      }).filter(Boolean);
      if (items.length) a.items = items;
    },
    write: (node, w) => {
      const a = node.attrs ?? {}, names: Attrs = { event: 'event', point: 'point', wave: 'in progress', period: 'period', repeat: 'repeated', arrow: 'arrow', question: 'not sure' };
      return { after: a.showNow === false ? '; now: hidden' : a.now !== undefined && a.now !== 600 ? `; now: ${a.now / 10}` : '', lines: a.items?.length ? a.items.map((i: Attrs) => `${names[i.kind]} ${i.x2 === undefined ? 'at' : 'from'} ${i.x / 10}${i.x2 === undefined ? '' : ` to ${i.x2 / 10}`}${i.label ? ` = ${w.field(i.label)}` : ''}${w.settings(i, {}, TIME)}`) : undefined };
    },
    eg: '{timeline: Past continuous; sentence: I was cooking when the phone rang.\nin progress from 22 to 45 = was cooking\nevent at 36 = the phone rang; below\n}',
  },
  ...(['calendar', 'find a time together'] as const).map((n): Form => ({
    n, also: n === 'calendar' ? ['diary', 'schedule', 'calendar question', 'timetable'] : ['find a time', 'calendars for two'], type: 'calendar', is: (a) => !!a.pair === (n !== 'calendar'), main: { n: 'title', p: 'title', t: 'text' },
    base: () => ({ type: 'calendar', attrs: n === 'calendar' ? {} : { title: 'Find a time together', from: 14, to: 18, mode: 'slots', pair: { free: { A: ['0@14:00', '0@17:00', '1@15:00', '2@16:00', '3@14:00', '3@17:00', '4@15:00'], B: ['0@15:00', '1@14:00', '1@17:00', '2@14:00', '2@16:00', '3@15:00', '4@16:00'] } } } }),
    settings: [...(n === 'calendar' ? [{ n: 'shows', also: ['view'], p: 'view', t: { 'a day': 'day', 'a week': 'week', 'a month': 'month', day: 'day', week: 'week', month: 'month' }, bare: true } as Setting, only('learners fill it in', 'mode', 'slots', ['question']), only('learners add events', 'mode', 'create'), only('learners read it', 'mode', 'read'), { n: 'starts on', p: 'start', t: 'text' } as Setting, { n: 'learners share it', p: 'shared', t: 'flag' } as Setting] : []), ...SPAN],
    read: (it, node, r) => {
      const a = node.attrs!, rows = linesOf({ ...it, main: '' });
      if (n !== 'calendar') { const free: Record<string, string[]> = {}; for (const l of rows) { const m = /^\s*(?:learner\s*)?([ab])\s*(?::|=|is free)?\s*[:=]?\s+(.*)$/i.exec(l); if (m) free[m[1].toUpperCase()] = optionsOf(m[2]).map(when).filter((x): x is { day: number; time: string } => !!x?.time).map((x) => `${x.day}@${x.time}`); } if (Object.keys(free).length) a.pair = { free: { ...a.pair.free, ...free } }; return; }
      const slots = rows.map((l) => {
        const own: Attrs = {}, main = r.settings(l, SLOT, own), [place, text] = halvesOf(main), at = when(place);
        if (!at) { r.note(it.line, `We couldn’t read “${field(l)}” in this calendar. Write each line like this: Monday 9:00 = English class.`); return null; }
        const blank = own.answers || own.options || /^_{2,}$/.test((text ?? '').trim());
        return { id: r.id(), ...at, text: blank ? '' : field(text ?? ''), ...(blank ? { blank: true, answers: own.answers ?? [] } : {}), ...own };
      }).filter(Boolean) as Attrs[];
      if (!slots.length) return;
      a.slots = slots;
      for (const [k, v] of Object.entries(fitTo(slots, a.view))) if (!it.set.has(k)) a[k] = v;
    },
    write: (node, w) => {
      const a = node.attrs ?? {};
      if (n !== 'calendar') return { lines: (['A', 'B'] as const).map((x) => `${x} = ${((a.pair?.free?.[x] ?? []) as string[]).map((s) => { const [d, t] = s.split('@'); return `${dayName(Number(d))} ${t}`; }).join(' / ')}`) };
      const fit = fitTo(a.slots ?? [], a.view), usual: Attrs = { mode: 'read', from: 9, to: 17, step: 60, days: 5 };
      // What the times say by themselves isn’t written, and neither is what they don’t change.
      const own = Object.keys(usual).filter((k) => (a[k] ?? usual[k]) !== (fit[k] ?? usual[k]));
      return { done: Object.keys(usual), after: own.length ? CAL(own, a) : '', lines: a.slots?.length ? a.slots.map((s: Attrs) => `${dayName(s.day, a.view === 'month' ? 42 : 7)}${s.time ? ` ${shortTime(s.time)}${s.end ? `–${shortTime(s.end)}` : ''}` : ''} = ${s.blank ? '___' : w.field(s.text)}${w.settings(s, {}, SLOT)}`) : undefined };
    },
    eg: n === 'calendar' ? '{calendar: Ben’s week\nMonday 9:00 = English class\nTuesday 14:30 = ___; answer: dentist\nFriday 18:00 = cinema with Ana\n}' : '{find a time together:\nA = Monday 14:00 / Tuesday 15:00 / Wednesday 16:00\nB = Monday 15:00 / Wednesday 16:00 / Thursday 15:00\n}', tell: n === 'calendar' ? 'a day and time on each line, then what happens. ___ and an answer make a gap' : 'when each learner is free, with one time that is the same',
  })),
  {
    n: 'clock', also: ['show a time', 'time'], type: 'clock', is: (a) => a.mode === 'show', base: () => ({ type: 'clock', attrs: { mode: 'show', time: '7:30' } }), main: { n: 'time', p: 'time', t: 'text', always: true },
    settings: [{ n: 'digital', p: 'digital', t: 'flag' }, { n: 'numbers', p: 'numbers', t: 'flag' }, { n: 'words', also: ['prompt'], p: 'prompt', t: 'text' }], eg: '{clock: 7:30}',
  },
  {
    n: 'set the time', also: ['clock question', 'set the clock'], type: 'clock', base: () => ({ type: 'clock', attrs: { mode: 'set' } }), main: { n: 'words', also: ['prompt'], p: 'prompt', t: 'text' },
    settings: [{ n: 'answer', also: ['correct'], p: 'answer', t: 'text' }, { n: 'starts at', p: 'time', t: 'text' }, { n: 'steps', p: 'step', t: 'number' }, { n: 'digital', p: 'digital', t: 'flag' }, { n: 'numbers', p: 'numbers', t: 'flag' }, { n: 'hint', p: 'hint', t: 'text' }, { n: 'feedback', p: 'feedback', t: 'text' }], eg: '{set the time: half past eight; answer: 8:30}',
  },
  {
    n: 'message board', also: ['board', 'class board', 'discussion board', 'forum'], type: 'board', is: (a) => (a.mode ?? 'board') === 'board', base: () => ({ type: 'board', attrs: { mode: 'board' } }), main: { n: 'prompt', p: 'prompt', t: 'text' }, settings: boardSettings(), eg: '{message board: What did you do last weekend?}',
  },
  { n: 'wall of sticky notes', also: ['sticky notes', 'post it wall', 'post its', 'sticky notes wall', 'notes wall'], type: 'board', base: () => ({ type: 'board', attrs: { mode: 'postits' } }), main: { n: 'prompt', p: 'prompt', t: 'text' }, settings: boardSettings(), eg: '{wall of sticky notes: One new word you learned today}' },
  { n: 'drawing board', also: ['whiteboard', 'draw', 'drawing'], type: 'drawBoard', base: () => ({ type: 'drawBoard', attrs: { scope: 'class' } }), main: { n: 'prompt', p: 'prompt', t: 'text' }, settings: [scope('class')], eg: '{drawing board: Draw your ideal room.; each learner}', tell: 'for the whole class, pairs or groups, or each learner' },
  {
    n: 'shared document', also: ['write together', 'collaborative document', 'group document'], type: 'collab', rich: true, base: () => ({ type: 'collab', attrs: { kind: 'doc', scope: 'group', textSize: 10.5 } }), settings: [scope('group')],
    read: (it, node, r) => { if (it.main) node.attrs!.title = field(it.main); if (some(it)) node.attrs!.start = { type: 'doc', content: r.blocks(it.body!) }; },
    write: (node, w) => ({ main: w.field(node.attrs?.title), lines: node.attrs?.start?.content?.length ? w.blocks(node.attrs.start.content).split('\n') : undefined }), eg: '{shared document: A guide to our town; pairs or groups\nWrite about three places. Say why you like them.\n}', tell: 'its title, then the text it starts with',
  },
  { n: 'file upload', also: ['upload', 'hand in a file', 'upload a file'], type: 'upload', base: () => ({ type: 'upload', attrs: {} }), main: { n: 'note', p: 'note', t: 'text' }, settings: [{ n: 'kinds', also: ['files', 'types'], p: 'kinds', t: 'list', read: (t) => { const all = optionsOf(t).map((x) => ({ documents: 'documents', pictures: 'pictures', photos: 'pictures', sound: 'sound', audio: 'sound', recordings: 'sound', video: 'video', videos: 'video', 'any file': 'any', any: 'any' } as Attrs)[nameKey(x)]).filter(Boolean); return all.length ? all : undefined; }, write: (v: string[]) => v.map((k) => (k === 'any' ? 'any file' : k)).join(' / ') }, { n: 'how many', also: ['files at most'], p: 'maxFiles', t: 'number' }, { n: 'largest size', p: 'maxMB', t: 'number', write: (v) => `${v} MB` }], eg: '{file upload: Send a photo of your poster.; kinds: pictures}' },
  {
    n: 'pronunciation', also: ['pronunciation practice', 'say it'], type: 'pronunciation', main: { n: 'title', p: 'title', t: 'text' },
    base: () => sayNode({ ...newSay(), title: 'Pronunciation' }, ''),
    settings: [{ n: 'learners record', also: ['sentence', 'record', 'text'], p: 'text', t: 'text' }, { n: 'the word that matters', also: ['main word', 'strongest word'], p: 'main', t: 'text' }, { n: 'then talk about', also: ['talk about', 'talk'], p: 'talk', t: 'text' }, { n: 'questions', p: 'questions', t: 'list' }, { n: 'first language', also: ['language'], p: 'language', t: 'text' }, { n: 'level', p: 'level', t: 'text' },
      feedbackSetting],
    read: (it, node) => { if (some(it)) node.attrs!.pairs = it.body!.map((l) => { const [a, b] = split(unbullet(l), /\//); return { a: field(a ?? ''), b: field(b ?? '') }; }).filter((p) => p.a); },
    write: (node, w) => ({ lines: node.attrs?.pairs?.length ? node.attrs.pairs.map((p: Attrs) => `${w.field(p.a)} / ${w.field(p.b)}`) : undefined }),
    eg: '{pronunciation: Live or leave?; learners record: They live near the station, but they leave early.; the word that matters: leave; then talk about: Tell your partner about your week; questions: When do you leave home? / Where do you live?\nlive / leave\nfill / feel\n}', tell: 'words to tell apart on each line, then learners record the sentence',
  },
  {
    n: 'AI conversation', also: ['conversation with ai', 'ai speaking', 'talk to ai', 'speaking practice'], type: 'speakingPractice', main: { n: 'title', p: 'title', t: 'text' },
    base: () => ({ type: 'speakingPractice', attrs: { contextSeeded: true, title: 'AI conversation', scenario: '', focus: 'Achieve the communicative goal in the activity. Respond to your partner and clarify meaning when needed.', learnerRole: 'The learner taking part in this activity', partnerRole: 'The other person in this activity', feedback: { kind: 'general', areas: [], guide: null } } }),
    settings: [{ n: 'situation', also: ['scenario'], p: 'scenario', t: 'text' }, { n: 'the learner is', also: ['learner', 'learner role'], p: 'learnerRole', t: 'text' }, { n: 'the partner is', also: ['partner', 'ai', 'partner role'], p: 'partnerRole', t: 'text' }, { n: 'goal', also: ['focus', 'aim'], p: 'focus', t: 'text' }, { n: 'level', p: 'level', t: 'text' }, minutes('seconds'), { n: 'speech bubbles', also: ['bubbles', 'show speech bubbles'], p: 'bubbles', t: 'flag' }, { n: 'partner’s face and voice', also: ['partner face', 'ai partner’s face and voice'], p: 'partner', t: Object.fromEntries(PARTNERS.map((x) => [x.name.toLowerCase(), x.id])) }, feedbackSetting],
    eg: '{AI conversation: At the hotel; situation: You arrive late and your room isn’t ready.; the learner is: A tired guest; the partner is: The receptionist; level: B1; feedback: asking politely / past simple}',
  },
  {
    n: 'survey from Surveys', also: ['my survey', 'survey app'], type: 'askSurvey', base: () => ({ type: 'askSurvey', attrs: { survey: '', owner: '', title: '', by: '', anonymous: false, form: null, when: {} } }), main: { n: 'title', p: 'title', t: 'text' },
    read: (it, node, r) => { if (it.kept || !node.attrs!.title) return; node.attrs!.title = ''; r.note(it.line, 'A survey from Surveys can’t come in as text. Choose it in its settings.'); },
    eg: '{survey from Surveys}', tell: 'the teacher chooses which survey in its settings',
  },
  {
    n: 'survey', also: ['questionnaire', 'poll', 'opinion poll'], type: 'survey', is: (a) => a.mode !== 'scored', base: () => ({ type: 'survey', attrs: { anonymous: true, questions: [] } }), main: { n: 'title', p: 'title', t: 'text' }, settings: [{ n: 'anonymous', p: 'anonymous', t: 'flag' }, only('with names', 'anonymous', false)],
    read: (it, node, r) => { if (some(it)) node.attrs!.questions = it.body!.map(unbullet).filter(Boolean).map((l) => askOf(l, r, 'survey')); },
    write: (node, w) => ({ lines: node.attrs?.questions?.length ? node.attrs.questions.map((q: Attrs) => askLine(q, w, 'survey')) : undefined }),
    eg: '{survey: How was today’s lesson?\nHow useful was it?; scale 1–5\nHow do you feel now?; faces\nWhich part did you like most? = Reading / Speaking / The game\nWhat would you like to practise more?\n}', tell: 'a question on each line. “; scale 1–5”, “; faces” or “; thumbs” after it, or = and its choices (“; choose several”, “; put in order”). With nothing after it, learners write',
  },
  {
    n: 'scored questionnaire', also: ['scored survey', 'personality questionnaire', 'questionnaire with scores'], type: 'survey', base: () => ({ type: 'survey', attrs: { mode: 'scored', anonymous: true, questions: [], profiles: [] } }), main: { n: 'title', p: 'title', t: 'text' }, settings: [{ n: 'anonymous', p: 'anonymous', t: 'flag' }, only('with names', 'anonymous', false)],
    read: (it, node, r) => {
      if (!some(it)) return;
      const a = node.attrs!, questions: Attrs[] = [], profiles: Attrs[] = [];
      for (const l of it.body!.map(unbullet).filter(Boolean)) {
        const [first, rest] = halvesOf(l), m = rest === null ? null : RANGE.exec(signs(first));
        if (!m) { const q = askOf(l, r, 'survey'); if (q.options && !q.points) q.points = q.options.map((_: string, i: number) => (q.type === 'multi' ? 1 : i + 1)); questions.push(q); continue; }
        const own: Attrs = {}, name = r.settings(rest!, [{ n: 'text', also: ['description', 'means'], p: 'text', t: 'text' }], own);
        profiles.push({ id: r.id(), from: Number(m[1]), to: Number(m[2]), name: field(name), text: own.text ?? '' });
      }
      a.questions = questions; a.profiles = profiles;
    },
    write: (node, w) => ({ lines: [...(node.attrs?.questions ?? []).map((q: Attrs) => askLine(q, w, 'survey')), ...(node.attrs?.profiles ?? []).map((p: Attrs) => `Score ${p.from}–${p.to} = ${w.field(p.name)}${p.text ? `; text: ${w.field(p.text)}` : ''}`)] }),
    eg: '{scored questionnaire: What kind of traveller are you?\nWhen do you pack? = The week before / The night before / In the taxi; points: 1 / 2 / 3\nWhat do you do first? = Check in / Look around / Find some food; points: 1 / 2 / 3\nScore 2–3 = The planner; text: You like to know what comes next.\nScore 4–6 = The free spirit; text: You decide on the day.\n}', tell: 'questions with points for each choice, then what each score means',
  },
  reflect('self', 'can-do checklist', ['can do', 'can do statements', 'i can'], '{can-do checklist: How well can you do these now?\nI can talk about experiences.\nI can ask follow-up questions.\n}', true),
  reflect('self', 'self-reflection', ['reflection', 'self assessment', 'reflect'], '{self-reflection: How did it go?\nHow well did you do in this activity?; stars\nHow do you feel about this topic now?; faces\nI can… = use the new words / ask questions; tick\nOne thing I want to practise more\n}'),
  reflect('peer', 'peer feedback', ['peer assessment', 'feedback for a classmate'], '{peer feedback:\nHow clearly did {name} speak?; stars\nOne thing {name} did really well\n}'),
  ...([['analysis', 'language analysis', [], 'model'], ['plan', 'lesson plan', [], 'model'], ['observe', 'observation form', ['observation'], 'complete'], ['loop', 'loop input', ['step back', 'loop input step back'], 'model'], ['rehearsal', 'microteaching rehearsal', ['microteaching'], 'complete'], ['exam', 'exam practice debrief', ['exam debrief'], 'complete'], ['reflection', 'reflective inquiry', [], 'complete']] as [TTKind, string, string[], string][]).map((x) => training(...x)),
  {
    n: 'form for your organisation', also: ['your organisations forms', 'training form', 'custom form'], type: 'tt', is: (a) => a.kind === 'custom', base: () => ({ type: 'tt', attrs: { kind: 'custom', mode: 'complete', data: {}, def: { id: 'form', name: '', fields: [] } } }), main: { n: 'title', p: 'title', t: 'text' }, settings: [only('a model to read', 'mode', 'model')],
    write: (node, w) => { const { def, data = {} } = node.attrs ?? {}; return { lines: def?.fields?.length ? def.fields.map((q: Attrs) => ({ ...q, trainer: !!node.attrs?.trainer?.includes(q.id) })).map((f: Attrs) => `${w.field(f.label)}${typeof data[f.id] === 'string' && data[f.id] ? ` = ${w.field(data[f.id])}` : ''}${w.settings(f, { kind: 'short', trainer: false }, F2)}`) : undefined }; },
    read: (it, node, r) => {
      const a = node.attrs!;
      a.def = { id: 'form', name: a.title ?? '', fields: linesOf({ ...it, main: '' }).map((l, i) => { const own: Attrs = {}, [label, value] = halvesOf(r.settings(l, F2, own)); if (value) a.data[`field_${i}`] = field(value); if (own.trainer) a.trainer = [...(a.trainer ?? []), `field_${i}`]; return { id: `field_${i}`, label: field(label), kind: own.kind ?? 'short', hint: own.hint ?? '' }; }) };
    },
    eg: '{form for your organisation: Observation notes\nStrengths; long answer\nTiming; rating\n}',
  },
  {
    n: 'definition card', also: ['definition', 'dictionary entry', 'dictionary card', 'word card'], type: 'dictCut', base: () => ({ type: 'dictCut', attrs: { word: '', data: {} } }), main: { n: 'word', p: 'word', t: 'text' }, settings: DEF('data.'),
    eg: '{definition card: reluctant; kind: adjective; meaning: not wanting to do something; example: She was reluctant to leave.}',
  },
  { n: 'next column', also: ['column break', 'new column'], type: 'columnBreak', base: () => ({ type: 'columnBreak' }), eg: '{next column}', tell: 'what follows goes in the next column' },
  { n: 'page break', also: ['new page', 'next page'], type: 'docPageBreak', base: () => ({ type: 'docPageBreak' }), eg: '{page break}' },
  {
    n: 'table', type: 'table', base: () => ({ type: 'table', attrs: { fit: 'page', look: 'simple' }, content: Array.from({ length: 3 }, (_, n) => ({ type: 'tableRow', content: Array.from({ length: 3 }, () => ({ type: n ? 'tableCell' : 'tableHeader', content: [{ type: 'paragraph' }] })) })) }), rich: true, tell: 'write tables in Markdown',
    settings: [{ n: 'stripes', p: 'striped', t: 'flag' }, { n: 'lines', p: 'lines', t: 'text' }],
    read: (it, node, r) => { const made = some(it) ? r.blocks(it.body!).find((b) => b.type === 'table') : undefined; if (made) node.content = made.content; else if (it.kept) node.content = undefined; },
    write: (node, w) => ({ lines: tableLines(node, w) }), eg: '{table; stripes\n| go | went |\n| see | saw |\n}',
  },
  listForm('bulletList', 'bulleted list', ['list', 'bullets', 'bullet points']), listForm('orderedList', 'numbered list', []),
  level(1), level(2),
];

const F2: Setting[] = [only('the trainer fills in this part', 'trainer', true), only('long answer', 'kind', 'long'), only('rating', 'kind', 'rating'), only('tick box', 'kind', 'check'), { n: 'hint', p: 'hint', t: 'text' }];
function boardSettings(): Setting[] { return [{ n: 'replies', p: 'replies', t: 'flag' }, { n: 'reactions', p: 'reactions', t: 'flag' }, { n: 'anonymous', p: 'anonymous', t: 'flag' }, { n: 'names in messages', p: 'tagging', t: 'flag' }]; }
const TIME: Setting[] = [only('below', 'side', 'below'), only('above', 'side', 'above'), { n: 'colour', p: 'color', t: { black: '#2b2a28', blue: '#3d6fb6', purple: '#7a5cb8', orange: '#c7772f' }, bare: true }, { n: 'times', p: 'count', t: 'number', bare: true, read: (t) => { const m = /^\s*(\d+)\s*(?:times|×|x)?\s*$/.exec(signs(t)); return m ? Number(m[1]) : undefined; }, write: (v) => `${v} times` }];
export function DEF(at: string): Setting[] {
  return ([['kind', 'pos', ['part of speech', 'pos', 'type']], ['meaning', 'meaning', ['definition', 'means']], ['example', 'example', ['example sentence']], ['word family', 'family', ['family']], ['forms', 'forms'], ['countable', 'countable'], ['patterns', 'patterns', ['pattern']], ['sounds', 'ipa', ['ipa', 'phonemic script', 'transcription', 'pronunciation']], ['stress', 'stress'], ['register', 'register'], ['feeling', 'connotation', ['connotation']], ['goes with', 'collocations', ['collocations', 'collocation']], ['same meaning', 'synonyms', ['synonyms', 'synonym']], ['opposite', 'antonyms', ['antonyms', 'antonym', 'opposites']], ['common mistakes', 'mistakes', ['mistakes', 'common mistake']], ['level', 'cefr', ['cefr']], ['translation', 'translation']] as [string, string, string[]?][])
    .map(([n, key, also]) => ({ n, also, p: at + key, t: 'text' as const }));
}
