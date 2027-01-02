import { wayOf } from '../../communicative/way';
import type { Attrs, Node } from './types';

// Whether two pieces of a task are the same to a teacher. Ids, and settings that are written out in one and left
// out in the other, make no difference. The writer uses it to check that what it wrote reads back the same.

// What an attribute is when it is left out, where that isn’t simply empty (test/plain-form.mjs checks them against the editor).
const DEFAULTS: Record<string, Attrs> = {
  heading: { level: 3 }, orderedList: { start: 1, listType: '1' }, dialogueLine: { who: 0 }, boxLine: { as: 'title' },
  table: { lines: 'all', repeatHeader: true }, tableCell: { colspan: 1, rowspan: 1 }, tableHeader: { colspan: 1, rowspan: 1 },
  picture: { size: 'm', grid: 3, coverBy: 'teacher' }, choice: { options: ['', '', ''], correct: -1, display: 'letters' }, mcq: { options: ['', '', ''], correct: -1 },
  match: { pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }] }, writing: { points: 5, rubric: 'none' }, pq: { kind: 'fix' },
  survey: { mode: 'survey' }, reflect: { about: 'self', pairing: 'learners' }, textBox: { style: 'box', tone: 'grey', side: 'left', symbol: '!', numbering: 'none', width: 'full', more: { look: 'simple' } }, textBoxPart: { kind: 'item' },
  randomPick: { mode: 'cards', play: 'own', whoDraws: 'teacher', look: 'graphite', motif: 'lattice', symbol: '✦' }, pickCard: { cardType: 'character', move: 2, fieldKind: 'short', required: true },
  communicativeActivity: { kind: 'cue' }, icon: { name: 'smile', tone: 'ink' }, sym: { text: '+', shape: 'box', tone: 'ink' }, board: { mode: 'board', replies: true, reactions: true, tagging: true },
  drawBoard: { scope: 'class', display: 'expand' }, timeline: { now: 600, showNow: true, ends: true }, calendar: { view: 'week', days: 5, weekday: 0, from: 9, to: 17, step: 60, mode: 'read' },
  clock: { mode: 'set', time: '12:00', step: 5, numbers: true }, cueCards: { layout: 'cards', print: 'inline' }, picturePanels: { look: 'panels', cols: 3 }, diagram: { kind: 'mind' },
  dialogue: { speakers: ['A', 'B'], layout: 'stacked' }, reveal: { label: 'Show the answer' }, media: { kind: 'audio', scriptMode: 'karaoke', plays: 0, size: 'm' }, inlineMedia: { kind: 'audio', scriptMode: 'karaoke', plays: 0, size: 'm' },
  speakingPractice: { feedbackMode: 'task', focusOptions: ['Asking for clarification', 'Using the target vocabulary'], title: 'Make a plan together', scenario: 'You and a friend are planning an afternoon out. Agree on where to go, when to meet, and what to bring.', focus: 'Ask for clarification and check that you have understood your partner.', learnerRole: 'A friend making plans', partnerRole: 'A friend with a few different ideas', level: 'B1', seconds: 120, bubbles: false, partner: '' },
  upload: { kinds: ['documents', 'pictures'], maxMB: 5, maxFiles: 1, shrink: true }, collab: { kind: 'doc', scope: 'group', modes: ['edit', 'suggest', 'comment'], display: 'expand', download: true },
  investigation: { schemaVersion: 1 }, gameBlock: { title: 'Game' }, stress: { stressed: 0, style: 'box' }, plink: { k: 'link', s: 'under' }, subst: { lines: 'both' }, phonChart: { accent: 'RP', part: 'all' }, phonCard: { accent: 'RP', kind: 'sound' },
  miniGame: { final: true }, tt: { kind: 'analysis', mode: 'model' }, ipa: { accent: 'RP', listen: 'off' }, activityRef: { kind: 'activity' }, storyboard: { cols: 2 }, bankLink: { bank: 'grammar' }, pdfBlock: { first: 0, begins: 0, rev: 0 },
};
const MARK_DEFAULTS: Record<string, Attrs> = {
  link: { target: '_blank', rel: 'noopener noreferrer' }, highlight: { color: 'yellow' }, textColor: { color: 'grey' }, inton: { t: 'fall', s: 'arrow' },
  glabel: { text: 'V', shape: 'circle', tone: 'accent', at: 'above' }, sstress: { l: 'strong', s: 'dot' }, speechSound: { k: 'drop', s: 'cross' }, lessonLink: { kind: 'task' },
};
const MINI = { settings: { time: 0, lives: 3, shuffle: true, sound: true } };
// What an activity or a game does when nothing says otherwise.
const PLAY: Attrs = { gridSize: 4, boardStyle: 'snake', seconds: 60, scoring: true, showNames: true, layout: 'list', timerDirection: 'down', timerSize: 'large', pinsVisible: 'reveal', colours: 'class', mover: 'die', memoryLayout: 'single', turnOrder: 'fixed',
  dominoPlay: 'chain', formColumns: 2, tileRows: 3, tileCols: 3, passLines: 6, counterCols: 4, counterLinks: 'touching', counterOccupied: 'block', counterWin: 'finish', counterCount: 1, counterAccept: 'most', snapPenalty: 'card', budget: 300, guesserChange: 'each',
  gridPattern: 'verbs', gridTense: 'present', gridForm: 'yes', printCards: null, winRule: 'line' };

/** The attributes an element has when nothing is said, for the writer. */
export const usualOf = (type: string): Attrs => ({ ...DEFAULTS[type], ...(type === 'communicativeActivity' ? { settings: PLAY } : type === 'miniGame' ? { mini: MINI } : {}) });
export const PLAIN_DEFAULTS = DEFAULTS;

const IDS = new Set(['id', 'activityItemId', 'docKey', 'sessionId', 'anchor', 'snap', 'fresh', 'missing', 'copiedAt', 'order', 'rev',
  'moved']); // where a box's words were in an earlier look (readingLooks.ts): the words themselves are in the text
const empty = (v: unknown): boolean => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) ? !v.length : typeof v === 'object' && !Object.keys(v as object).length);
export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// What is left out of a “kept” code: the element’s own ids, and nothing else.
const OWN = new Set(['id', 'activityItemId', 'fresh', 'missing']);
function bare(v: unknown, defaults?: unknown, skip = IDS): unknown {
  if (typeof v === 'string') return v.trim().replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n');
  if (Array.isArray(v)) return v.map((x) => { const y = bare(x, undefined, skip); return empty(y) ? null : y; });
  if (v && typeof v === 'object') {
    const out: Attrs = {};
    for (const key of Object.keys(v).sort()) {
      if (skip.has(key)) continue;
      const usual = (defaults as Attrs | undefined)?.[key], inside = usual && typeof usual === 'object' && !Array.isArray(usual), value = bare((v as Attrs)[key], inside ? usual : undefined, skip);
      if (usual !== undefined && !inside ? eq(value, bare(usual, undefined, skip)) || (v as Attrs)[key] === undefined : empty(value)) continue;
      out[key] = value;
    }
    return out;
  }
  return v;
}
const textOf = (nodes: Node[] = []): string => nodes.map((n) => n.text ?? (n.type === 'hardBreak' ? '\n' : textOf(n.content))).join('').trim();

/** An element with everything that makes no difference taken away, ready to compare. */
export function plainNode(n: Node, skip = IDS): unknown {
  const type = n.type ?? '', usual: Attrs = { ...DEFAULTS[type] };
  let attrs: Attrs = { ...n.attrs };
  if (type === 'communicativeActivity') {
    usual.settings = PLAY;
    // The settings name their cards by id: here, by their places.
    const place = new Map((n.content ?? []).map((c, i) => [c.attrs?.activityItemId, `#${i}`]));
    const named = (v: unknown): unknown => (typeof v === 'string' ? place.get(v) ?? v : Array.isArray(v) ? v.map(named) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, named(x)])) : v);
    const settings = named(attrs.settings ?? {}) as Attrs, kind = attrs.kind ?? 'cue';
    // How it is done is the task's choice. An older activity saved its own: it only counts when it isn't the usual one.
    if (wayOf(kind, undefined, settings.mode) === wayOf(kind, undefined)) delete settings.mode;
    attrs = { ...attrs, settings };
    // A card has its words as its title and its text. One saved with only its title shows the same words (a role card has two texts).
    if (kind !== 'cue' && n.content) n = { ...n, content: n.content.map((c) => (c.type === 'pickCard' && c.attrs?.title && c.content?.every((p) => p.type === 'paragraph' && !p.content?.length) ? { ...c, content: [{ type: 'paragraph', content: [{ type: 'text', text: c.attrs.title }] }] } : c)) };
  }
  if (type === 'miniGame') usual.mini = MINI;
  if (type === 'pickCard' && attrs.special !== 'back') delete attrs.move;
  const marks = (n.marks ?? []).map((m) => { const a = bare(m.attrs ?? {}, MARK_DEFAULTS[m.type], skip) as Attrs; return Object.keys(a).length ? { type: m.type, attrs: a } : { type: m.type }; }).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const shown = bare(attrs, usual, skip) as Attrs;
  // An empty line in a piece of a reading text is only there to be typed in.
  const content = plainNodes(type === 'textBoxPart' ? (n.content ?? []).filter((c) => c.content?.length || !['paragraph', 'boxLine'].includes(c.type ?? '')) : n.content, skip);
  return { type, ...(n.text !== undefined ? { text: n.text.replace(/\u00a0/g, ' ') } : {}), ...(Object.keys(shown).length ? { attrs: shown } : {}), ...(marks.length ? { marks } : {}), ...(content.length ? { content } : {}) };
}
const inline = new Set(['paragraph', 'heading', 'dialogueLine', 'boxLine', 'picture']);
function plainNodes(given: Node[] = [], skip = IDS): unknown[] {
  // Branches name the one they belong to by its id: here, by its place.
  const nodes = given.some((n) => n.type === 'diagramCell' && n.attrs?.parent) ? given.map((n) => { const i = given.findIndex((c) => c.attrs?.id === n.attrs?.parent); return { ...n, attrs: { ...n.attrs, parent: i > 0 ? `#${i}` : null } }; }) : given;
  return nodes.map((n) => (inline.has(n.type ?? '') && n.content ? { ...n, content: evened(n.content) } : n)).map((n) => plainNode(n, skip));
}
/** A line without the spaces at its ends, and with the spaces between its words outside the formatting. */
function evened(nodes: Node[]): Node[] {
  const out: Node[] = [];
  const add = (n: Node) => { const last = out[out.length - 1]; if (n.type === 'text' && last?.type === 'text' && eq(plainMarks(last), plainMarks(n))) out[out.length - 1] = { ...last, text: last.text! + n.text }; else out.push(n); };
  for (const n of nodes) {
    if (n.type !== 'text' || !n.marks?.length) { add(n); continue; }
    const [, a, b, c] = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.text ?? '')!;
    if (a) add({ type: 'text', text: a });
    if (b) add({ ...n, text: b });
    if (c) add({ type: 'text', text: c });
  }
  while (out[0]?.type === 'text' && !out[0].text!.trimStart()) out.shift();
  while (out.length && out[out.length - 1].type === 'text' && !out[out.length - 1].text!.trimEnd()) out.pop();
  if (out[0]?.type === 'text') out[0] = { ...out[0], text: out[0].text!.trimStart() };
  if (out[out.length - 1]?.type === 'text') out[out.length - 1] = { ...out[out.length - 1], text: out[out.length - 1].text!.trimEnd() };
  return out;
}
const plainMarks = (n: Node) => (n.marks ?? []).map((m) => JSON.stringify([m.type, bare(m.attrs ?? {}, MARK_DEFAULTS[m.type])])).sort();

/** Two pieces of content that are the same but for their ids. Empty lines at the very end don’t count. */
export function sameContent(a: Node[] | undefined, b: Node[] | undefined): boolean {
  const cut = (nodes: Node[] = []) => { const out = [...nodes]; while (out.length && out[out.length - 1].type === 'paragraph' && !out[out.length - 1].content?.length) out.pop(); while (out.length && out[0].type === 'paragraph' && !out[0].content?.length) out.shift(); return out; };
  return eq(plainNodes(cut(a)), plainNodes(cut(b)));
}
/** What a “kept” code is made from: everything about an element but its own ids. */
export const wholeNode = (n: Node): string => JSON.stringify(plainNode(n, OWN));
export const sameNode = (a: Node, b: Node) => eq(plainNodes([a]), plainNodes([b]));
