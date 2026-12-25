import { READING, firstWords, isReading, type ReadingStyle } from '../../editor/readingLooks';
import { field, halvesOf, nameKey, unbullet } from './syntax';
import { linesOf } from './formsQuestions';
import type { Attrs, Form, Item, Node, Reader, Setting, Writer } from './types';

// Boxes, texts and diagrams: what they hold is ordinary text, so it can have lists, gaps and other elements in it.

const LINE = (as: string, content: Node[]): Node => ({ type: 'boxLine', attrs: { as }, ...(content.length ? { content } : {}) });
const wordsOf = (blocks: Node[]): Node[] => blocks.flatMap((b, i) => [...(i ? [{ type: 'text', text: ' ' }] : []), ...(b.content ?? [])]);
/** What a box holds: the lines under its name, or, on one line, the words after the colon. */
const inside = (it: Item, r: Reader): Node[] | null => (it.body ? r.blocks(it.body) : it.main ? r.line(it.main) : null);
const filled = (content: Node[] | null): Node[] => (content?.length ? content : [{ type: 'paragraph' }]);
const wordsIn = (nodes: Node[] = []): boolean => nodes.some((n) => !!n.text?.trim() || (n.type !== 'textBoxPart' && n.type !== 'boxLine' && n.type !== 'paragraph' && !n.text) || wordsIn(n.content));
const isEmpty = (nodes: Node[] = []) => nodes.every((n) => n.type === 'paragraph' && !n.content?.length);

// ---- Boxes and reading texts
const TONES = { grey: 'grey', 'light grey': 'mist', sand: 'sand', green: 'sage', sage: 'sage', blue: 'sky', sky: 'sky', pink: 'rose', rose: 'rose' };
type Look = { style: string; n: string; also?: string[]; title?: string[]; meta?: string; more?: [string, string, string[]?][]; eg: string; tell?: string };
const looks: Look[] = [
  { style: 'paper', n: 'reading text', also: ['text', 'article', 'story', 'reading'], eg: '{reading text: A morning by the sea\nIt was still dark when Nadia opened the window.\n}', tell: 'a title, then the text' },
  { style: 'box', n: 'plain box', also: ['box', 'text box', 'textbox'], eg: '{plain box: Before you start\nBring a photo of your home town.\n}' },
  { style: 'exam', n: 'exam box', eg: '{exam box: Write about a trip\nSay where you went and what you did there.\n}' },
  { style: 'notebook', n: 'notebook', eg: '{notebook: My week\nMonday: call the bank.\n}' },
  { style: 'sticky', n: 'sticky note', eg: '{sticky note:\nDon’t forget the keys.\n}' },
  { style: 'email', n: 'email', also: ['e mail', 'letter'], title: ['subject'], meta: 'from', more: [['to and time', 'extra', ['to', 'time']]], eg: '{email: Greetings from Lisbon; from: Sara\nHi Tom,\nThe weather is great and the food is even better.\n}', tell: 'the subject, who it is from, then the text' },
  { style: 'browser', n: 'web page', also: ['website', 'webpage', 'blog', 'browser'], meta: 'address', eg: '{web page: Our new school garden; address: www.example.com\nThis term we planted forty trees.\n}' },
  { style: 'message', n: 'text message', also: ['message', 'chat message', 'phone message', 'sms'], title: ['from', 'name'], meta: 'time', eg: '{text message: Mum; time: 19:42\nWhere are you? Dinner is ready.\n}' },
  { style: 'feature', n: 'magazine feature', also: ['magazine article', 'feature'], title: ['headline'], meta: 'section', eg: '{magazine feature: A week without phones; section: Life; introduction: One small town put its phones in a drawer.\nOn Monday morning the high street was very quiet.\n}' },
  { style: 'cutting', n: 'newspaper cutting', also: ['newspaper', 'newspaper article', 'news story', 'news'], title: ['headline'], meta: 'date', eg: '{newspaper cutting: Girl, 12, finds 200-year-old coin; newspaper: The Harbour News; date: Tuesday 14 March\nA schoolgirl has found a silver coin on the beach.\n}' },
  { style: 'interview', n: 'interview', title: ['headline'], meta: 'section', eg: '{interview: “I learned to cook at forty”\n### What changed?\nI moved out, and I was hungry.\n### Do you cook every day?\nAlmost. Never on Sundays.\n}', tell: 'each question after ###, then its answer' },
  { style: 'profiles', n: 'people profiles', also: ['profiles', 'people'], meta: 'first word', eg: '{people profiles: the night workers\n### Joe\n~ 52, bus driver\nAt 3 a.m., people tell you their whole life story.\n### Amina\n~ 29, nurse\nThe hospital is quieter at night.\n}', tell: 'each name after ###, a small line after ~' },
  { style: 'quiz', n: 'magazine quiz', also: ['personality quiz', 'quiz'], meta: 'first part', eg: '{magazine quiz: good listener?; first part: Are you a\n### A friend is telling you a long story. You…\n- listen to every word\n- look at your phone\n- tell your own story\nresult: Mostly a. People love talking to you.\nresult: Mostly b. Put the phone away.\n}', tell: 'each question after ###, its answers after -, and the results' },
  { style: 'review', n: 'review', also: ['film review', 'book review'], meta: 'kind', more: [['verdict', 'verdict']], eg: '{review: The Last Train; kind: Film; stars: 4; verdict: Go and see it.\nThis is a quiet film about a loud family.\n}' },
  { style: 'guide', n: 'city guide', also: ['travel guide', 'guide'], title: ['place'], meta: 'small line', eg: '{city guide: Porto\n### Cross the bridge\nThe view from the top is the best in the city.\n~ Go before nine.\n}', tell: 'each place after ###, a tip after ~' },
  { style: 'postcard', n: 'postcard', title: ['place'], meta: 'small line', more: [['to', 'address']], eg: '{postcard: Crete; small line: Greetings from\nDear Sam,\nWe swim every morning. See you soon!\n}' },
  { style: 'ads', n: 'small ads', also: ['adverts', 'ads', 'notices', 'classified ads', 'small ad'], eg: '{small ads:\n### Bike for sale\nRed, five years old, good brakes.\n~ Call Mark on Saturday.\n### Room to rent\nQuiet house near the park.\n~ No pets.\n}', tell: 'each ad after ###, how to answer after ~' },
  { style: 'menu', n: 'café menu', also: ['menu', 'restaurant menu', 'cafe menu'], title: ['name'], meta: 'small line', eg: '{café menu: The Blue Door\n### Breakfast\n- Porridge = 3.50 = with honey and nuts\n- Eggs on toast = 4.80\n}', tell: 'each part after ###, then - dish = price = description' },
  { style: 'speech', n: 'speech', also: ['speech bubble'], title: ['name'], eg: '{speech: Sam\nHave you ever been to Japan?\n}' },
  { style: 'info', n: 'information box', also: ['info box', 'info', 'grammar box', 'note', 'grammar'], eg: '{information box: Grammar\nWe use the present perfect for experiences.\n}', tell: 'its label, then the text' },
];
// Ready-made information boxes, by the name on them.
const presets: [string, string[], string, string, string, string, string][] = [
  // name, also, style, colour, label, symbol, example
  ['lesson aims', ['aims', 'in this lesson'], 'info', 'sky', 'In this lesson you will', '→', '- talk about experiences\n- ask follow-up questions'],
  ['useful language', ['useful phrases', 'phrase bank'], 'info', 'sage', 'Useful language', '✎', '**Agreeing**\n- That’s a good point.\n- I couldn’t agree more.'],
  ['remember', ['rule', 'grammar rule'], 'info', 'sand', 'Remember', '!', '**have / has + past participle**\nI have finished. She has never seen it.'],
  ['notice', ['look at the language'], 'info', 'grey', 'Notice', '?', 'Which sentence talks about a finished time?\n1. I have been to Rome.\n2. I went to Rome in 2019.'],
  ['tip', ['exam tip', 'study tip', 'advice'], 'info', 'sage', 'Exam tip', '★', 'Read all the options before you choose.'],
  ['watch out', ['common mistake', 'careful', 'warning'], 'info', 'rose', 'Watch out', '≠', '~~I have seen him yesterday.~~ → **I saw him yesterday.**'],
  ['did you know', ['fact', 'fun fact'], 'info', 'sky', 'Did you know?', 'i', 'Most people use about 20,000 words.'],
  ['pronunciation box', ['pronunciation'], 'info', 'sky', 'Pronunciation', '♪', 'Listen and repeat: {word stress: PHO-to-graph}'],
  ['talk about it', ['discussion questions', 'discussion', 'discuss'], 'info', 'sand', 'Talk about it', '✎', '1. What is the best trip you have ever taken?\n2. Where would you like to go next?'],
  ['word box', ['words box', 'box of words', 'vocabulary'], 'box', 'grey', 'Word box', '', 'journey · luggage · passport · ticket'],
  ['glossary', ['word meanings'], 'box', 'grey', 'Glossary', '', '**reluctant** not wanting to do something\n**remote** far away from towns'],
  ['note paper', ['shopping list'], 'sticky', 'sand', '', '', '- milk\n- eggs\n- bread'],
];
const PART = /^\s*(?:#{2,6}\s+(.*?)\s*#*|(?:result|results)\s*:\s*(.*))\s*$/i;
function readParts(style: string, lines: string[], r: Reader): Node[] {
  const parts: Node[] = [];
  let rows: string[] = [], head: Node | null = null, now: Node | null = null;
  const flush = () => { if (now) { const rest = rows.length ? r.blocks(rows) : []; now.content!.push(...rest); if (!now.content!.length) now.content = [{ type: 'paragraph' }]; } rows = []; };
  const start = (kind: string) => { flush(); now = { type: 'textBoxPart', attrs: { kind }, content: [] }; parts.push(now); head = null; };
  const line = (node: Node) => { if (rows.some((x) => x.trim())) now!.content!.push(...r.blocks(rows)); rows = []; now!.content!.push(node); };
  for (const l of lines) {
    const m = PART.exec(l);
    if (m && m[2] !== undefined && style === 'quiz') { start('result'); rows.push(m[2]); continue; }
    if (m && m[1] !== undefined) { start('item'); head = LINE('title', wordsOf(r.line(m[1]))); (now as unknown as Node).content!.push(head); continue; }
    if (!now) { if (!l.trim()) continue; start('item'); }
    const note = /^\s*~(?!~)\s*(.*)$/.exec(l), bullet = /^\s*(?:[-•*]|[a-hA-H][.)])\s+(.*)$/.exec(l);
    if (note && style !== 'interview') { line(LINE('note', wordsOf(r.line(note[1])))); continue; }
    if (bullet && style === 'quiz') { line(LINE('option', wordsOf(r.line(bullet[1])))); continue; }
    if (style === 'menu' && l.trim()) {
      const [dish, rest] = halvesOf(unbullet(l)), [price, desc] = halvesOf(rest ?? '');
      line(LINE('dish', wordsOf(r.line(dish)))); if (rest !== null) line(LINE('price', wordsOf(r.line(price)))); if (desc) line(LINE('desc', wordsOf(r.line(desc))));
      continue;
    }
    rows.push(l);
  }
  // Blank lines between two parts are only there to make them easy to read.
  for (const p of parts) while (p.content!.length > 1 && p.content![p.content!.length - 1].type === 'paragraph' && !p.content![p.content!.length - 1].content?.length) p.content!.pop();
  flush();
  return parts;
}
function writeParts(parts: Node[], w: Writer): string[] {
  const out: string[] = [];
  for (const p of parts) {
    if (p.type !== 'textBoxPart') { out.push(w.blocks([p])); continue; }
    const result = p.attrs?.kind === 'result', rest: Node[] = [];
    let started = false;
    const flush = () => { if (rest.length) out.push(...w.blocks(rest).split('\n')); rest.length = 0; };
    if (out.length) out.push('');
    if (result) { const all = w.blocks(p.content).split('\n'); out.pop(); out.push(`result: ${all[0]}`, ...all.slice(1)); continue; }
    const content = p.content ?? [];
    for (let i = 0; i < content.length; i++) {
      const n = content[i], as = n.attrs?.as ?? 'title', text = n.type === 'boxLine' ? w.inline(n.content).trim() : '';
      if (n.type !== 'boxLine') { if (!(i === content.length - 1 && !n.content?.length && n.type === 'paragraph' && content.length > 1)) rest.push(n); continue; }
      flush();
      if (as === 'title') { out.push(started ? text : `### ${text}`.trimEnd()); started = true; continue; }
      if (!started) { out.push('###'); started = true; }
      if (as === 'dish') { const next = (k: string) => (content[i + 1]?.attrs?.as === k ? w.inline(content[++i].content).trim() : null), price = next('price'), desc = next('desc'); out.push(`- ${text}${price !== null || desc !== null ? ` = ${price ?? ''}` : ''}${desc ? ` = ${desc}` : ''}`); continue; }
      out.push(`${as === 'note' ? '~' : '-'} ${text}`.trimEnd());
    }
    flush();
  }
  return out;
}
const boxSettings = (x: Look): Setting[] => [
  { n: x.title?.[0] ?? 'title', also: ['title', 'label', 'heading', ...(x.title ?? [])], p: 'label', t: 'text' },
  ...(x.meta ? [{ n: x.meta, p: 'meta', t: 'text' as const }] : [{ n: 'small line', p: 'meta', t: 'text' as const }]),
  ...(x.more ?? []).map(([n, p, also]) => ({ n, also, p: `more.${p}`, t: 'text' as const })),
  ...(isReading(x.style) ? ([['introduction', 'intro', ['intro']], ['by', 'byline', ['author']], ['newspaper', 'paper', ['paper']], ['section', 'extra', ['details', 'opening hours']], ['price', 'price'], ['photo credit', 'credit'], ['caption', 'caption']] as [string, string, string[]?][]).filter(([n]) => n !== x.meta && !x.more?.some((m) => m[0] === n)).map(([n, p, also]) => ({ n, also, p: `more.${p}`, t: 'text' as const })) : []),
  ...(x.style === 'review' ? [{ n: 'stars', also: ['rating'], p: 'more.rating', t: 'number' as const }] : []),
  ...(x.style === 'email' ? [{ n: 'simple look', p: 'more.look', t: 'flag' as const, read: () => 'simple', write: (v: unknown) => (v === 'simple' ? '' : null) }] : []),
  { n: 'colour', also: ['color'], p: 'tone', t: TONES }, { n: 'symbol', p: 'symbol', t: 'text', read: (t) => (nameKey(t) === 'none' ? '' : field(t)), write: (v) => v || 'none' },
  ...(x.style === 'info' ? [{ n: 'look', p: 'more.look', t: { label: 'label', ribbon: 'ribbon', notepad: 'notepad', owl: 'owl' } }] : []),
  { n: 'numbers', also: ['numbered'], p: 'numbering', t: { lines: 'lines', paragraphs: 'paras', none: 'none' } },
  { n: 'as wide as its text', p: 'width', t: 'flag', read: () => 'fit', write: (v) => (v === 'fit' ? '' : null) },
  { n: 'on the right', p: 'side', t: 'flag', read: () => 'right', write: (v) => (v === 'right' ? '' : null) },
];
const partStyle = (style: string) => isReading(style) && !!READING[style as ReadingStyle].part;
const box = (x: Look, own: Attrs = {}): Form => ({
  n: x.n, also: x.also, type: 'textBox', rich: true, eg: x.eg, tell: x.tell,
  is: (a) => (a.style ?? 'box') === x.style && Object.entries(own).every(([k, v]) => (a[k] ?? (k === 'symbol' ? '!' : k === 'tone' ? 'grey' : '')) === v),
  base: () => ({ type: 'textBox', attrs: { style: x.style, tone: isReading(x.style) ? READING[x.style as ReadingStyle].tone : 'grey', label: '', meta: firstWords(x.style), symbol: '!', ...(x.style === 'email' ? { more: { look: 'window' } } : {}), ...own }, content: partStyle(x.style) ? newParts(x.style) : [{ type: 'paragraph' }] }),
  settings: boxSettings(x),
  read: (it, node, r) => {
    const a = node.attrs!;
    if (it.body && it.main) a.label = field(it.main);
    if (it.body === null && !it.main) return;
    node.content = filled(partStyle(x.style) && it.body ? readParts(x.style, it.body, r) : inside(it, r));
  },
  write: (node, w, base) => {
    const label = String(node.attrs?.label ?? ''), was = String(base.attrs?.label ?? ''), content = node.content ?? [], parts = content.some((n) => n.type === 'textBoxPart');
    if (label === was && (isEmpty(content) || (parts && content.length === newParts(x.style).length && !wordsIn(content)))) return {};
    return { main: label !== was ? w.field(label) : '', done: label ? ['label'] : [], after: x.style === 'email' && node.attrs?.more?.look === undefined ? '; simple look' : '', lines: parts ? writeParts(content, w) : isEmpty(content) && content.length < 2 ? [] : w.blocks(content).split('\n') };
  },
});
const newParts = (style: string): Node[] => {
  const p = (content: Node[], kind = 'item'): Node => ({ type: 'textBoxPart', attrs: { kind }, content }), t = (as: string) => LINE(as, []), e: Node = { type: 'paragraph' };
  switch (style) {
    case 'quiz': return [p([t('title'), t('option'), t('option'), t('option')]), p([e], 'result'), p([e], 'result'), p([e], 'result')];
    case 'menu': return [p([t('title'), t('dish'), t('price'), t('desc')])];
    case 'interview': return [p([t('title'), e])];
    case 'profiles': return [p([t('title'), t('note'), e]), p([t('title'), t('note'), e])];
    case 'ads': return [p([t('title'), e, t('note')]), p([t('title'), e, t('note')])];
    default: return [p([t('title'), e, t('note')])];
  }
};

// ---- Diagrams
type Dg = { kind: string; n: string; also?: string[]; labels?: string[]; also2?: string[][]; tree?: true; named?: true; eg: string; tell?: string };
const cell = (r: Reader, line: string, named: boolean, parent: string | null = null): Node => {
  const [a, b] = named ? halvesOf(line) : [line, null], content = r.line(b ?? a);
  return { type: 'diagramCell', attrs: { id: r.id(), label: b === null ? '' : field(a), ...(parent ? { parent } : {}) }, content: content.length ? content : [{ type: 'paragraph' }] };
};
const cellLine = (c: Node, w: Writer) => { const text = isEmpty(c.content) ? '' : w.line(c.content); return c.attrs?.label ? `${w.field(c.attrs.label)} = ${text}`.trimEnd() : text; };
const diagram = (x: Dg): Form => ({
  n: x.n, also: x.also, type: 'diagram', is: (a) => (a.kind ?? 'mind') === x.kind, eg: x.eg, tell: x.tell,
  base: () => ({ type: 'diagram', attrs: { kind: x.kind }, content: Array.from({ length: x.kind === 'quad' ? 4 : x.kind === 'compare' ? 2 : 3 }, () => ({ type: 'diagramCell', attrs: {}, content: [{ type: 'paragraph' }] })) }),
  settings: [{ n: 'title', p: 'title', t: 'text' }, ...(x.labels ?? []).map((n, i): Setting => ({ n, also: x.also2?.[i], p: `labels.${i}`, t: 'text' }))],
  read: (it, node, r) => {
    const a = node.attrs!, all = it.body?.some((l) => l.trim()) ? it.body.filter((l) => l.trim()) : null;
    if (a.labels) a.labels = Array.from({ length: x.labels!.length }, (_, i) => a.labels[i] ?? '');
    if (all && it.main) a.title = field(it.main);
    const rows = all ?? linesOf(it);
    if (!rows.length) return;
    if (!x.tree || !all) { node.content = rows.map((l) => cell(r, unbullet(l), !x.tree)); return; }
    // The first line is the middle (or the top). What stands further in belongs to the line above it.
    const deep = (l: string) => /^\s*/.exec(l.replace(/\t/g, '  '))![0].length, first = Math.min(...rows.slice(1).map(deep));
    const above: { deep: number; id: string }[] = [];
    node.content = rows.map((l, i) => {
      if (!i) return cell(r, unbullet(l), false);
      const d = deep(l);
      while (above.length && above[above.length - 1].deep >= d) above.pop();
      const c = cell(r, unbullet(l), false, d > first ? above[above.length - 1]?.id ?? null : null);
      above.push({ deep: d, id: c.attrs!.id });
      return c;
    });
  },
  write: (node, w) => {
    const cells = node.content ?? [];
    if (cells.every((c) => isEmpty(c.content) && !c.attrs?.label)) return {};
    if (!x.tree) return { lines: cells.map((c) => cellLine(c, w)) };
    const level = (c: Node): number => { const p = c.attrs?.parent && cells.find((y) => y.attrs?.id === c.attrs?.parent); return p && p !== cells[0] ? 1 + level(p) : 0; };
    const under = (id: string | null): Node[] => cells.slice(1).filter((c) => (c.attrs?.parent && cells.some((y, i) => i > 0 && y.attrs?.id === c.attrs?.parent) ? c.attrs.parent : null) === id).flatMap((c) => [c, ...(c.attrs?.id ? under(c.attrs.id) : [])]);
    return { lines: [cellLine(cells[0], w), ...under(null).map((c) => `${'  '.repeat(level(c))}- ${cellLine(c, w)}`)] };
  },
});

export const boxForms: Form[] = [
  // The ready-made ones first: they are information boxes too.
  ...presets.map(([n, also, style, tone, label, symbol, eg]) => box({ style, n, also, eg: `{${n}:\n${eg}\n}` }, { tone, label, symbol })),
  ...looks.map((x) => box(x)),
  {
    n: 'reveal', also: ['reveal box', 'hidden answer', 'show the answer', 'spoiler'], type: 'reveal', rich: true, base: () => ({ type: 'reveal', attrs: {}, content: [{ type: 'paragraph' }] }),
    settings: [{ n: 'button', also: ['label'], p: 'label', t: 'text' }],
    read: (it, node, r) => { if (it.body && it.main) node.attrs!.label = field(it.main); const c = inside(it, r); if (c) node.content = filled(c); },
    write: (node, w) => ({ main: node.attrs?.label && node.attrs.label !== 'Show the answer' ? w.field(node.attrs.label) : '', lines: isEmpty(node.content) ? undefined : w.blocks(node.content).split('\n') }),
    eg: '{reveal: Show the answer\nSentence 2 talks about a finished time.\n}', tell: 'the button, then what it opens',
  },
  {
    n: 'sub-task', also: ['subtask', 'sub task', 'part'], type: 'subTask', rich: true, base: () => ({ type: 'subTask', attrs: {}, content: [{ type: 'paragraph' }] }),
    settings: [{ n: 'instruction', p: 'instr', t: 'text' }],
    read: (it, node, r) => { if (it.main) node.attrs!.instr = field(it.main); if (it.body) node.content = filled(r.blocks(it.body)); },
    write: (node, w) => ({ main: w.field(node.attrs?.instr), done: ['instr'], lines: isEmpty(node.content) ? undefined : w.blocks(node.content).split('\n') }),
    eg: '{sub-task: Complete the sentences.\nI {gap: am} from Italy.\n}', tell: 'its instruction, then what it holds. They become a, b, c',
  },
  {
    n: 'dialogue', also: ['conversation', 'dialog', 'model dialogue'], type: 'dialogue', base: () => ({ type: 'dialogue', attrs: {}, content: [{ type: 'dialogueLine', attrs: { who: 0 } }] }),
    settings: [{ n: 'speakers', p: 'speakers', t: 'list' }, { n: 'side by side', p: 'layout', t: 'flag', read: () => 'side', write: (v) => (v === 'side' ? '' : null) }],
    read: (it, node, r) => {
      const rows = linesOf(it), a = node.attrs!, names: string[] = it.set.has('speakers') ? [...a.speakers] : [];
      if (!rows.length) return;
      const said = rows.map((l) => /^([^:{}\ue000\ue001]{1,40}):(?:\s+(.*)|\s*)$/.exec(l.replace(/\*\*/g, '')) ? /^\**([^:{}\ue000\ue001]{1,42}?)\**:\**(?:\s+(.*)|\s*)$/.exec(l) : null);
      let last = 0;
      node.content = rows.map((l, i) => {
        const m = said[i], name = m && field(m[1]);
        if (name) { last = names.findIndex((x) => nameKey(x) === nameKey(name)); if (last < 0) last = names.push(name) - 1; } else if (!said.some(Boolean)) last = i % 2;
        const content = wordsOf(r.line(m ? m[2] ?? '' : l));
        return { type: 'dialogueLine', attrs: { who: last }, ...(content.length ? { content } : {}) };
      });
      if (names.length && !(names.length === 1 && names[0] === 'A')) a.speakers = names.length === 1 ? [names[0], 'B'] : names;
    },
    write: (node, w) => {
      const all = (node.attrs?.speakers ?? ['A', 'B']) as string[], rows = node.content ?? [];
      if (rows.length === 1 && !rows[0].content?.length && all.join() === 'A,B') return {};
      const seen = [...new Set(rows.map((l) => all[l.attrs?.who ?? 0] ?? ''))], same = seen.length === all.length ? seen.every((x, i) => x === all[i]) : seen.length === 1 && all.length === 2 && seen[0] === all[0] && all[1] === 'B';
      return { done: same ? ['speakers'] : [], lines: rows.map((l) => `${w.field(all[l.attrs?.who ?? 0] ?? '')}: ${w.inline(l.content)}`.trimEnd()) };
    },
    eg: '{dialogue:\nAna: Hi, could I have a coffee, please?\nBen: Of course. Anything else?\nAna: No, thanks.\n}', tell: 'a name and a colon before each line',
  },
  ...(['panels', 'bubbles'] as const).map((look): Form => ({
    n: look === 'panels' ? 'picture panels' : 'speech bubbles', also: look === 'panels' ? ['panels', 'picture story', 'comic'] : ['pictures with speech bubbles'], type: 'picturePanels', is: (a) => (a.look ?? 'panels') === look,
    base: () => ({ type: 'picturePanels', attrs: { look }, content: Array.from({ length: 3 }, () => ({ type: 'picturePanel', attrs: look === 'bubbles' ? { reply: true } : {}, content: [{ type: 'paragraph' }] })) }),
    settings: [{ n: 'across', also: ['columns', 'in a row'], p: 'cols', t: 'number' }],
    read: (it, node, r) => {
      const rows = linesOf(it);
      if (rows.length) node.content = rows.map((l) => {
        const attrs: Attrs = look === 'bubbles' ? { reply: true } : {};
        const main = r.settings(l, [{ n: 'speech bubble', also: ['bubble'], p: 'bubble', t: 'text' }, { n: 'time', p: 'badge', t: 'text' }, { n: 'no reply', p: 'reply', t: 'flag', read: () => false }, { n: 'learners reply', p: 'reply', t: 'flag' }], attrs);
        const [a, b] = halvesOf(main), alone = look === 'bubbles' ? 'bubble' : null;
        if (b !== null) attrs[look === 'bubbles' ? 'bubble' : 'badge'] = field(a); else if (alone) attrs[alone] = field(a);
        return { type: 'picturePanel', attrs, content: filled(b !== null ? r.line(b) : alone ? null : r.line(a)) };
      });
    },
    write: (node, w) => ({ lines: (node.content ?? []).some((p) => p.attrs?.badge || p.attrs?.bubble || !isEmpty(p.content)) ? (node.content ?? []).map((p) => {
      const { badge = '', bubble = '', reply = false } = p.attrs ?? {}, words = isEmpty(p.content) ? '' : w.line(p.content), first = look === 'bubbles' ? bubble : badge;
      return `${first ? w.field(first) + (words ? ' = ' : look === 'panels' ? ' =' : '') : words && look === 'bubbles' ? '= ' : ''}${words}${look === 'bubbles' ? (badge ? `; time: ${w.field(badge)}` : '') + (reply ? '' : '; no reply') : (bubble ? `; speech bubble: ${w.field(bubble)}` : '') + (reply ? '; learners reply' : '')}`;
    }) : undefined }),
    eg: look === 'panels' ? '{picture panels:\n7:30 = Sam gets up and makes tea.\n12:00 = He has lunch with a friend.\n}' : '{speech bubbles:\nGood morning!\nWould you like some tea?\n}', tell: 'a panel on each line. The teacher adds the pictures',
  })),
  diagram({ kind: 'mind', n: 'mind map', also: ['mindmap', 'spider diagram', 'word web'], tree: true, eg: '{mind map:\nHolidays\n- places to stay\n  - hotel\n  - campsite\n- transport\n- food\n}', tell: 'the middle, then an idea on each line. Two spaces more make a smaller branch' }),
  diagram({ kind: 'tree', n: 'tree', also: ['tree diagram', 'family tree', 'word family'], tree: true, eg: '{tree:\nact\n- action\n- actor\n- active\n}' }),
  diagram({ kind: 'venn', n: 'Venn diagram', also: ['venn'], eg: '{Venn diagram:\nDogs = bark, need walks\nBoth = pets, four legs\nCats = purr, climb\n}', tell: 'first circle, both, second circle' }),
  diagram({ kind: 'compare', n: 'T-chart', also: ['t chart', 'pros and cons', 'compare', 'columns', 'comparison'], eg: '{T-chart:\nFormal = Could you…? // I would like…\nInformal = Can you…? // I want…\n}', tell: 'a column on each line: its title, then what is in it' }),
  diagram({ kind: 'cline', n: 'cline', also: ['scale'], labels: ['from', 'to'], also2: [['at one end'], ['at the other end']], eg: '{cline; from: 100%; to: 0%\nalways\nusually\nsometimes\nnever\n}' }),
  diagram({ kind: 'quad', n: 'four squares', also: ['quadrant', 'quadrants'], labels: ['top', 'bottom', 'left', 'right'], eg: '{four squares; top: Formal; bottom: Informal; left: Spoken; right: Written\nGood morning, everyone.\nDear Sir or Madam,\nHow’s it going?\nHey, see you later\n}' }),
  diagram({ kind: 'flow', n: 'flow chart', also: ['flowchart', 'process'], eg: '{flow chart:\nWake up\nHave breakfast\nGo to school\n}' }),
  diagram({ kind: 'steps', n: 'flow chart down the page', also: ['steps', 'flow chart down'], eg: '{flow chart down the page:\nChoose a topic you know well.\nMake a plan.\nWrite your first draft.\n}' }),
  diagram({ kind: 'cycle', n: 'cycle', also: ['life cycle'], eg: '{cycle:\negg\ncaterpillar\nchrysalis\nbutterfly\n}' }),
  diagram({ kind: 'pyramid', n: 'pyramid', eg: '{pyramid:\nword\nphrase\nsentence\nparagraph\n}' }),
  {
    n: 'exam cue cards', also: ['long turn cards', 'topic cards', 'exam cards'], type: 'cueCards', base: () => ({ type: 'cueCards', attrs: { cards: [] } }), rich: true,
    settings: [{ n: 'one at a time', also: ['deck'], p: 'layout', t: 'flag', read: () => 'deck', write: (v) => (v === 'deck' ? '' : null) }, { n: 'cut-out cards', p: 'print', t: 'flag', read: () => 'cutout', write: (v) => (v === 'cutout' ? '' : null) }],
    read: (it, node, r) => {
      type Card = { id: string; kicker: string; title: string; text: string; points: string[]; close: string; note: string };
      const cards: Card[] = [];
      let c: Card | null = null;
      for (const l of it.body ?? []) {
        if (!l.trim()) continue;
        const head = /^\s*#{2,6}\s+(.*)$/.exec(l), point = /^\s*[-•*]\s+(.*)$/.exec(l), note = /^\s*~\s*(.*)$/.exec(l);
        if (head) { const [a, b] = halvesOf(head[1]); cards.push(c = { id: r.id(), kicker: b === null ? '' : field(a), title: field(b ?? a), text: '', points: [], close: '', note: '' }); continue; }
        if (!c) cards.push(c = { id: r.id(), kicker: '', title: '', text: '', points: [], close: '', note: '' });
        if (note) c.note += (c.note ? '\n' : '') + field(note[1]); else if (point) c.points.push(field(point[1]));
        else if (c.points.length) c.close += (c.close ? '\n' : '') + field(l); else c.text += (c.text ? '\n' : '') + field(l);
      }
      if (cards.length) node.attrs!.cards = cards;
    },
    write: (node, w) => {
      const cards = (node.attrs?.cards ?? []) as Attrs[], many = (t: string) => String(t ?? '').split('\n').filter((x) => x.trim()).map(w.field);
      return { lines: cards.length ? cards.flatMap((c, i) => [...(i ? [''] : []), `### ${c.kicker ? `${w.field(c.kicker)} = ` : ''}${w.field(c.title)}`, ...many(c.text), ...(c.points ?? []).map((p: string) => `- ${w.field(p)}`), ...many(c.close), ...many(c.note).map((x) => `~ ${x}`)]) : undefined };
    },
    eg: '{exam cue cards:\n### Card A = A place you love\nDescribe a place you love to visit.\nYou should say:\n- where it is\n- how often you go there\nand explain why you love it.\n~ You have one minute to think.\n}', tell: 'a card after each ###, its points after -, a note after ~',
  },
];
