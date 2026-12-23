// The @ menu of every SuiteScript code box: what you can type after @, the starters it inserts and the
// list it shows. The field editor and the whole task and lesson editors use this one menu.
import { useRef, type KeyboardEvent } from 'react';
import { useHeldHeight } from '../components/heldHeight';
import starterCatalogJson from './suiteScriptStarterCatalog.json';
import questionCatalogJson from './suiteScriptQuestionCatalog.json';

export type Starter = { key: string; label: string; section: string; body?: string };
export type QuestionStarter = { key: string; label: string; group: string; body: string };
export const starterCatalog = starterCatalogJson as Starter[];
export const questionCatalog = questionCatalogJson as QuestionStarter[];
export const starterIds = new Set([...starterCatalog, ...questionCatalog].flatMap(item => [...(item.body ?? '').matchAll(/"(?:id|activityItemId|docKey)":"([^"]+)"/g)].map(match => match[1])));

export const TIMELINE_STARTER = `@timeline(
  title: "Timeline",
  sentence: "We met, worked together, and finished the project.",
  now: 600,
  showNow: true,
  ends: true,
  marks: [
    {kind: "event", x: 180, label: "We met", side: "above"},
    {kind: "period", x: 300, x2: 520, label: "Working together", side: "below"},
    {kind: "event", x: 760, label: "Project complete", side: "above"}
  ]
)`;
export const CHART_STARTER = `@chart(
  type: "bars",
  title: "How we travel to school",
  categories: ["Walk", "Bus", "Car", "Bike"],
  series: [
    { name: "Our class", values: [12, 8, 5, 3] }
  ],
  unit: "learners",
  caption: "Source: a class survey"
)`;
export const MAP_STARTER = `@map(
  title: "Our town centre",
  items: [
    { kind: "road", points: [{ x: 0.05, y: 0.5 }, { x: 0.95, y: 0.5 }], label: "High Street" },
    { kind: "building", x: 0.25, y: 0.3, w: 0.16, h: 0.14, label: "Library" },
    { kind: "building", x: 0.7, y: 0.72, w: 0.16, h: 0.14, label: "Station" },
    { kind: "marker", x: 0.5, y: 0.68, label: "A" },
    { kind: "compass", x: 0.92, y: 0.14 }
  ]
)`;
export const CALENDAR_STARTER = `@calendar(
  title: "My week",
  view: "week",
  start: "",
  days: 5,
  from: "09:00",
  to: "17:00",
  step: 60,
  mode: "slots",
  slots: [
    { day: "Tuesday", time: "10:00", text: "Free" },
    { day: "Thursday", time: "14:00", blank: true, teacherOnly: { answers: ["Rehearsal"] } }
  ]
)`;

export const SUITE_BASIC = [
  { key: 'heading', label: '@heading', body: '@heading("‹Heading›")' },
  { key: 'bold', label: '@bold', body: '@bold("‹Text›")' },
  { key: 'italic', label: '@italic', body: '@italic("‹Text›")' },
  { key: 'underline', label: '@underline', body: '@underline("‹Text›")' },
  { key: 'strike', label: '@strike', body: '@strike("‹Text›")' },
  { key: 'audio', label: '@audio', body: '@audio("‹Choose a recording›")' },
  { key: 'image', label: '@image', body: '@image("‹Choose an image›", alt: "‹Describe the image›")' },
  { key: 'video', label: '@video', body: '@video("‹Choose a video›")' },
  { key: 'pdf', label: '@pdf', body: '@pdf("‹Type a PDF reference›")' },
  { key: 'question', label: '@question', body: '@question(type: "‹Question type›")' },
  { key: 'timeline', label: '@timeline', body: TIMELINE_STARTER },
  { key: 'chart', label: '@chart', body: CHART_STARTER },
  { key: 'map', label: '@map', body: MAP_STARTER },
  { key: 'calendar', label: '@calendar', body: CALENDAR_STARTER },
];

export type Suggestion = { key: string; label: string; body?: string; kind: 'command' | 'question' | 'file' | 'dynamic'; fileAction?: 'browse' | 'type' };
export type SuggestionState = { mode: 'command' | 'question' | 'file'; items: Suggestion[]; start: number; end: number; top: number; left: number };

export function freshen(body: string): string {
  const replacements = new Map<string, string>();
  for (const match of body.matchAll(/"(?:id|activityItemId|docKey)":"([^"]+)"/g)) if (!replacements.has(match[1])) replacements.set(match[1], crypto.randomUUID().replace(/-/g, '').slice(0, 12));
  // Map exact string values, including any internal references to those IDs.
  return body.replace(/"(?:\\.|[^"\\])*"/g, literal => {
    try { const old = JSON.parse(literal) as string; return replacements.has(old) ? JSON.stringify(replacements.get(old)) : literal; }
    catch { return literal; }
  });
}

export function starterFor(item: Starter): string | undefined {
  if (item.key === 'timeline') return TIMELINE_STARTER;
  if (item.key === 'chart') return CHART_STARTER;
  if (item.key === 'map') return MAP_STARTER;
  if (item.key === 'calendar' || item.key === 'calendar-q') return CALENDAR_STARTER;
  if (item.key === 'image') return '@image("‹Choose an image›", alt: "‹Describe the image›")';
  if (item.key === 'pdf') return '@pdf("‹Type a PDF reference›")';
  return item.body ? formatNativeStarter(freshen(item.body)) : undefined;
}
export function formatNativeStarter(body: string): string {
  if (body.length < 90) return body;
  const match = body.match(/^(.*?\bdata:\s*)(\{[\s\S]*\})(\s*\))$/);
  if (!match) return body;
  try {
    const data = JSON.parse(match[2]) as Record<string, unknown>;
    const printed = JSON.stringify(data, null, 2);
    return `${match[1]}${printed}${match[3]}`;
  } catch { return body; }
}

export type SuggestionInput = {
  value: string;
  caret: number;
  /** Starters this box offers after @ (beyond the basic commands). */
  available: { key: string; label: string; body?: string }[];
  /** Structure commands, such as @task or @instructions, for the whole task and lesson editors. */
  extra?: Suggestion[];
  textOnly?: boolean;
  /** Offer “Browse files” after @audio(" and the like. Off where files can't be chosen. */
  files?: boolean;
  node: HTMLTextAreaElement | null;
  fontSize: number;
};

/** What the @ menu shows at the caret, or null when it has nothing to offer. */
export function findSuiteScriptSuggestion({ value, caret, available, extra = [], textOnly = false, files = true, node, fontSize }: SuggestionInput): SuggestionState | null {
  const before = value.slice(0, caret);
  const current = before.split('\n').at(-1) ?? '';
  const q = before.match(/@question\([^\n]*type:\s*"([^"\n]*)$/);
  const media = before.match(/@(audio|image|video|pdf)\("([^"\n]*)$/);
  let items: Suggestion[] = [], mode: SuggestionState['mode'] = 'command', start = caret;
  const end = caret;
  if (q) {
    mode = 'question'; start = caret - q[1].length;
    items = questionCatalog.filter(item => item.label.toLowerCase().includes(q[1].toLowerCase())).map(item => ({ key: item.key, label: item.label, body: item.body, kind: 'question' }));
  } else if (media && media[2].length === 0) {
    if (!files) return null;
    mode = 'file';
    items.push({ key: 'browse', label: 'Browse files', kind: 'file', fileAction: 'browse' });
    items.push({ key: 'type', label: 'Type a reference', kind: 'file', fileAction: 'type' });
  } else {
    const cmd = current.match(/@([A-Za-z0-9-]*)$/);
    if (!cmd) return null;
    start = caret - cmd[0].length;
    const query = cmd[1].toLowerCase().replace(/-/g, ' ');
    const core = SUITE_BASIC.filter(item => !textOnly || ['bold', 'italic', 'underline', 'strike', 'audio', 'video'].includes(item.key));
    const all = [...extra, ...core.map(item => ({ ...item, kind: 'command' as const })), ...available.map(item => ({ key: item.key, label: item.label, kind: (item.key === 'tt-org' ? 'dynamic' : 'command') as Suggestion['kind'] }))];
    const matches = query ? all.filter(item => item.key.toLowerCase().replace(/-/g, ' ').includes(query) || item.label.toLowerCase().includes(query)) : all;
    const seen = new Set<string>();
    items = matches.filter(item => { if (seen.has(item.key)) return false; seen.add(item.key); return true; });
  }
  if (!items.length) return null;
  const line = before.split('\n').length - 1;
  // By the start of the command, with room for a whole list, so it stays put while you type the rest.
  const col = Math.max(0, current.length - (caret - start));
  const width = node?.clientWidth ?? 600, height = node?.clientHeight ?? 420;
  const rows = mode === 'file' ? 2 : 8;
  return { mode, items, start, end, top: Math.max(8, Math.min(16 + line * 24 - (node?.scrollTop ?? 0) + 25, height - 32 - rows * 26)), left: Math.max(10, Math.min(16 + col * fontSize * 0.62 - (node?.scrollLeft ?? 0), width - 320)) };
}

/** Arrow keys move through the list, Enter or Tab chooses, Escape closes. True when the key was used. */
export function suggestionKey(event: KeyboardEvent<HTMLTextAreaElement>, state: SuggestionState | null, index: number, setIndex: (i: number) => void, choose: (item: Suggestion) => void, close: () => void): boolean {
  if (!state) return false;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + state.items.length) % state.items.length); return true; }
  if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); choose(state.items[index]); return true; }
  if (event.key === 'Escape') { event.preventDefault(); close(); return true; }
  return false;
}

export function SuiteScriptSuggestionList({ state, index, onChoose }: { state: SuggestionState; index: number; onChoose: (item: Suggestion) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useHeldHeight(box, `${state.mode}${state.start}`);
  return (
    <div ref={box} className="ss-source__suggestions" role="listbox" aria-label={state.mode === 'question' ? 'Question types' : state.mode === 'file' ? 'File source' : 'SuiteScript commands'} style={{ top: state.top, left: state.left }}>
      <div className="ss-source__suggest-head">{state.mode === 'question' ? 'QUESTION TYPE' : state.mode === 'file' ? 'ADD FILE' : 'SUGGESTED COMMANDS'} <span>↑ ↓ &nbsp; Enter</span></div>
      <div className="ss-source__suggest-list">{state.items.map((item, i) => <button key={`${item.key}-${i}`} type="button" role="option" aria-selected={i === index} className={i === index ? 'on' : ''} onMouseDown={event => event.preventDefault()} onClick={() => onChoose(item)}>{item.label}</button>)}</div>
    </div>
  );
}
