import { lastCaught } from '../lib/caughtChoice';
import type { JSONContent } from '@tiptap/react';
import type { ChartFigure, Figure, MapFigure } from '../figures/figures';
import { cloneFigure } from '../figures/figureTemplates';
import type { FeedbackChoice } from '../../functions/ai/feedback-choice.js';
import type { ArchiveItem } from '../lib/archive';
import type { MiniGame } from '../minigames/model';
import type { TalkContent, WriteContent } from './model';
import { partnerOf } from '../../functions/speaking/partners.js';

// What a file is inside a task: the items lessons already have, filled in. No app or database here, so it can be tested alone.

/** What learners do with a map or a chart. */
export type Way = 'look' | 'questions' | 'write';
type Made = JSONContent & { attrs: Record<string, unknown> & { id: string } };
const id = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const text = (t: string): JSONContent => ({ type: 'text', text: t });
const para = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content });
const numbered = (items: JSONContent[][]): JSONContent => ({ type: 'orderedList', attrs: { start: 1 }, content: items.map((content) => ({ type: 'listItem', content })) });

export const figureNode = (figure: Figure): Made => ({ type: figure.kind, attrs: { id: id(), figure: cloneFigure(figure), caption: '' } });
export const writingNode = (w: Pick<WriteContent, 'minWords'> & Partial<Pick<WriteContent, 'feedback'>>): Made => ({ type: 'writing', attrs: { id: id(), minWords: w.minWords ?? null, ...feedbackAttrs(w.feedback) } });
/** The choice of feedback, as the writing item keeps it. A guide's criteria are also the item's own marking scale. */
export function feedbackAttrs(f?: FeedbackChoice | null): Record<string, unknown> {
  if (!f) return {};
  return f.kind === 'mark' ? { getsBack: f, rubric: 'custom', criteria: (f.guide?.criteria ?? []).map((c) => ({ name: c.name, max: c.max })) } : { getsBack: f, rubric: 'none', criteria: [] };
}
/** What the partner makes room for while they talk. */
export const talkFocus = (f: FeedbackChoice) => (f.kind === 'areas' && f.areas.length ? f.areas.join(', ') : 'Take part in the conversation and say as much as you can.');
export const talkNode = (title: string, t: TalkContent): Made => ({ type: 'speakingPractice', attrs: {
  id: id(), title: title.slice(0, 120), scenario: t.scenario, learnerRole: t.learnerRole, partnerRole: t.partnerRole, level: t.level, seconds: t.seconds, bubbles: t.bubbles === true, partner: t.partner || partnerOf(null),
  feedbackMode: 'task', focus: talkFocus(t.feedback), feedback: t.feedback,
} });

/** A minigame, and a recording or a video, as the lesson editor makes them (MiniGameNode, MediaNode). */
export const gameNode = (game: MiniGame): Made => ({ type: 'miniGame', attrs: { id: 'm' + id(), mini: game, board: false } });
export const mediaNode = (item: Pick<ArchiveItem, 'id' | 'kind' | 'name'>, media: string): JSONContent => ({ type: 'media', attrs: { media, archiveId: item.id, kind: item.kind === 'video' ? 'video' : 'audio', title: item.name, scriptMode: 'karaoke', scriptAuto: true, plays: 0, ...(item.kind !== 'video' && lastCaught() ? { caught: true } : {}) } });

/** The letters on a map, in order: what learners can name. */
export const lettersOn = (f: MapFigure) => [...new Set(f.items.filter((i) => i.kind === 'marker' && /^[A-Z]$/.test((i.label ?? '').trim())).map((i) => i.label!.trim()))].sort();

const gap = (answers: string[]): JSONContent => ({ type: 'gap', attrs: { id: id(), answers } });
const choose = (prompt: string, options: string[], right: string): JSONContent => ({ type: 'mcq', attrs: { id: id(), prompt, options, correct: options.indexOf(right) } });
const said = (n: number, unit?: string) => (unit && /^[%°]/.test(unit) ? `${n}${unit}` : String(n));

/** Questions a chart can answer: the biggest, the smallest, a figure to find, and a difference to work out. */
export const chartQuestions = (f: ChartFigure): JSONContent[] => chartAsks(f).map((a) => a.node);
/** The same, each with what it asks, so that a question made earlier is found again when the chart changes (chartAnswers.ts). */
export type ChartAsk = { asks: 'most' | 'least' | 'one' | 'difference'; node: JSONContent };
export function chartAsks(f: ChartFigure): ChartAsk[] {
  const names = f.categories, sets = f.series.filter((s) => names.some((_, i) => Number.isFinite(s.values[i])));
  if (names.length < 2 || !sets.length) return [];
  const about = (s: ChartFigure['series'][number]) => (sets.length > 1 && s.name.trim() ? ` for ${s.name.trim()}` : '');
  const out: ChartAsk[] = [], options = names.length > 5 ? null : names;
  const extreme = (s: ChartFigure['series'][number], most: boolean) => {
    const v = names.map((_, i) => Number(s.values[i]) || 0), top = most ? Math.max(...v) : Math.min(...v), at = v.indexOf(top);
    if (v.filter((x) => x === top).length !== 1) return;
    // With many names, the choices are the answer and the ones beside it in size.
    const close = options ?? [...names.keys()].filter((i) => i !== at).sort((a, b) => Math.abs(v[a] - top) - Math.abs(v[b] - top)).slice(0, 3).concat(at).sort((a, b) => a - b).map((i) => names[i]);
    if (new Set(close).size === close.length) out.push({ asks: most ? 'most' : 'least', node: choose(`Which has the ${most ? 'highest' : 'lowest'} number${about(s)}?`, close, names[at]) });
  };
  extreme(sets[0], true);
  extreme(sets.at(-1)!, false);
  const s = sets[0], mid = Math.floor(names.length / 2), n = Number(s.values[mid]) || 0;
  out.push({ asks: 'one', node: para(text(`What is the number for ${names[mid]}${sets.length > 1 && s.name.trim() ? `, ${s.name.trim()}` : ''}? `), gap([...new Set([said(n, f.unit), String(n)])])) });
  const a = Number(s.values[0]) || 0, b = Number(s.values[names.length - 1]) || 0, gapSize = Number(Math.abs(a - b).toFixed(2));
  if (gapSize) out.push({ asks: 'difference', node: para(text(`What is the difference between ${names[0]} and ${names.at(-1)}${about(s)}? `), gap([...new Set([said(gapSize, f.unit), String(gapSize)])])) });
  return out;
}

/** What learners answer about a map or a chart: what is at each letter, or the chart's own questions. */
export const figureQuestions = (f: Figure): JSONContent[] => {
  if (f.kind === 'chart') return chartQuestions(f);
  const letters = lettersOn(f as MapFigure);
  // A question to choose from numbers itself; the others are lines of a numbered list.
  return letters.length ? [numbered(letters.map((l) => [para(text(`${l} `), gap([]))]))] : [];
};

/** A task with a map or a chart, for each thing learners can do with it. */
export function figureTask(f: ChartFigure | MapFigure, way: Way): { instructions: string; content: JSONContent[]; nodeId: string } {
  const node = figureNode(f), map = f.kind === 'map', it = map ? 'map' : f.chart === 'table' ? 'table' : 'chart';
  const pair = f.kind === 'map' && !!f.panels?.length;
  if (way === 'questions') {
    return { instructions: map ? 'Look at the map. What is at each letter?' : `Look at the ${it} and answer the questions.`, content: [node, ...figureQuestions(f)], nodeId: node.attrs.id };
  }
  if (way === 'write') return { instructions: pair ? 'Look at the two maps. Describe what changed, and what stayed the same.' : `Look at the ${it}. Describe the main points${map ? '' : ', and make comparisons'}.`, content: [node, writingNode({ minWords: 150 })], nodeId: node.attrs.id };
  return { instructions: `Look at the ${it}.`, content: [node], nodeId: node.attrs.id };
}
