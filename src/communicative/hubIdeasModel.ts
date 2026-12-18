// Ideas from the Resource Hub, inside a communicative task (tracker 4.03, board 21 C): the pure part.
// Every published Hub activity is read once for the whole lesson, and each communicative activity in its
// learner tasks becomes an idea for the same kind of activity in the editor. “Use this” puts the Hub's items
// first and keeps the teacher's own items after them, in one step, so one undo takes it back. Where the
// items only work as a set (a board, a story in strips, a maze), the Hub's set takes the place of the
// teacher's, and the button says so.
import type { JSONContent } from '@tiptap/react';
import { HUB_ACTIVITIES, type HubActivity } from '../resourceHub/catalog';
import { levelsCovered } from '../resourceHub/hubSearch';
import { OTP002_FIND_SOMEONE, hubAdaptSections, otp002FindSomeoneNode, type HubAdaptSection } from '../../functions/ai/hub-adapt.js';
import type { ActivityKind } from './model';

export type HubIdea = {
  key: string;
  /** The Hub activity it comes from (otg-061, lesson-…, otp-002): used for the Hub's figures. */
  activityId: string;
  editionId?: string;
  /** The communicative activity's own id inside the Hub activity. Adapt for my class needs it. */
  nodeId: string;
  title: string;
  level: string;
  minutes: number;
  node: JSONContent;
  /** The activity alone, as the server reads it for Adapt for my class. */
  sections: HubAdaptSection[] | null;
};

const ADAPTABLE_ID = /^[\w-]{1,100}$/;

const textOf = (node: JSONContent | undefined): string => !node ? '' : [node.text ?? '', ...(node.content ?? []).map(textOf)].join(' ').replace(/\s+/g, ' ').trim();
/** What a card says, in the order a teacher would read it. */
export const cardWords = (card: JSONContent): string => String(card.attrs?.title ?? '').trim() || textOf(card);

/** Pictures saved in someone's own space can't be opened from another class; data and web pictures can. */
const portable = (src: unknown) => typeof src === 'string' && /^(data:image\/|https:\/\/|\/)/.test(src);
const privatePictures = (value: unknown): number => Array.isArray(value) ? value.reduce((n: number, item) => n + privatePictures(item), 0)
  : value && typeof value === 'object' ? Object.entries(value).reduce((n, [key, item]) => n + (key === 'src' && typeof item === 'string' && item && !portable(item) ? 1 : privatePictures(item)), 0) : 0;
/** Spot the difference is its two pictures: without them there is nothing to use. Every other kind works without its pictures. */
const usable = (node: JSONContent) => node.attrs?.kind !== 'spot' || privatePictures({ cards: (node.content ?? []).map(card => card.attrs), settings: node.attrs?.settings }) === 0;

function activitiesIn(node: JSONContent | undefined, kind: ActivityKind, out: JSONContent[] = []): JSONContent[] {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'communicativeActivity') { if (node.attrs?.kind === kind && node.content?.some(card => cardWords(card) || card.attrs?.picture?.src) && usable(node)) out.push(node); return out; }
  for (const child of node.content ?? []) activitiesIn(child, kind, out);
  return out;
}

/** The ideas for one kind of activity, from the Hub's ready activities and the built-in kit. */
export function hubIdeasFor(activities: HubActivity[], kind: ActivityKind): HubIdea[] {
  const out: HubIdea[] = [];
  const published = activities.filter(item => item.status === 'ready');
  const builtIn = HUB_ACTIVITIES.find(item => item.id === 'otp-002');
  if (kind === 'findSomeone' && builtIn && builtIn.status === 'ready' && !published.some(item => item.id === builtIn.id)) {
    const node = otp002FindSomeoneNode() as JSONContent;
    out.push({ key: `otp-002:${OTP002_FIND_SOMEONE}`, activityId: 'otp-002', nodeId: OTP002_FIND_SOMEONE, title: builtIn.title, level: builtIn.level, minutes: builtIn.minutes, node, sections: hubAdaptSections(null, { nodeId: OTP002_FIND_SOMEONE }) });
  }
  for (const activity of published) {
    if (!activity.editionId) continue;
    const sections = (activity.editorSections ?? []) as (HubAdaptSection & { content?: JSONContent; instrDoc?: JSONContent })[];
    const found = sections.filter(section => section.audience === 'learner').flatMap(section => [...activitiesIn(section.content, kind), ...activitiesIn(section.instrDoc, kind)].map(node => ({ node, section })));
    found.forEach(({ node, section }, n) => {
      const nodeId = String(node.attrs?.id ?? '');
      const adaptable = ADAPTABLE_ID.test(nodeId);
      out.push({
        key: `${activity.id}:${nodeId || n}`, activityId: activity.id, editionId: activity.editionId, nodeId,
        title: found.length > 1 ? `${activity.title} · ${section.title || `Task ${n + 1}`}` : activity.title,
        level: activity.level, minutes: activity.minutes, node,
        sections: adaptable ? hubAdaptSections({ sections }, { nodeId }) : null,
      });
    });
  }
  return out;
}

/** Whether an idea is at the class's level. Ideas without a level fit every class. */
export function ideaFitsLevel(idea: HubIdea, classLevel: string): boolean {
  const want = levelsCovered(classLevel);
  const have = levelsCovered(idea.level);
  return !want.length || !have.length || want.some(level => have.includes(level));
}

/** A short look at the items: “… has slept in a tent. … has lost a suitcase. +9 more”. */
export function ideaPreview(idea: HubIdea, shown = 3): string {
  const words = (idea.node.content ?? []).map(cardWords).filter(Boolean);
  const kind = idea.node.attrs?.kind;
  const first = words.slice(0, shown).map(word => kind === 'findSomeone' ? `… ${word.replace(/[.?!]$/, '')}.` : word);
  const more = words.length - first.length;
  return [kind === 'findSomeone' ? first.join(' ') : first.join(' · '), more > 0 ? `+${more} more` : ''].filter(Boolean).join(kind === 'findSomeone' ? ' ' : ' · ');
}

// Settings that hold another class's learners never travel with an idea.
const PRIVATE_SETTINGS = new Set(['turnOrderIds']);

/** Kinds whose items only work as a set: the Hub's set takes the place of the teacher's (Undo puts it back). */
export const REPLACE_KINDS: readonly ActivityKind[] = ['board', 'spot', 'languageMaze', 'logicGrid', 'strips', 'formFill'];
export const ideaReplaces = (kind: ActivityKind) => REPLACE_KINDS.includes(kind);

/** The teacher's own items with something in them. A board's Start and Finish come with every board, so they don't count. */
export function ownItems(node: JSONContent): JSONContent[] {
  return (node.content ?? []).filter(card => !['start', 'finish'].includes(String(card.attrs?.special ?? '')) && (cardWords(card) || card.attrs?.picture?.src || card.attrs?.match || card.attrs?.matchPicture?.src));
}

/** A copy without pictures that can't travel. Counts what it leaves behind. */
function withoutPrivatePictures<T>(value: T, left: { n: number }): T {
  if (Array.isArray(value)) return value.map(item => withoutPrivatePictures(item, left)) as T;
  if (!value || typeof value !== 'object') return value;
  const node = value as Record<string, unknown>;
  if (typeof node.src === 'string' && node.src && !portable(node.src)) { left.n++; return null as T; }
  return Object.fromEntries(Object.entries(node).filter(([key, item]) => !(key === 'bw' && typeof item === 'string' && item && !portable(item))).map(([key, item]) => [key, withoutPrivatePictures(item, left)])) as T;
}

/** A card's own text without pictures that can't travel. */
function portableContent(nodes: JSONContent[], left: { n: number }): JSONContent[] {
  return nodes.flatMap(node => {
    if (['picture', 'image'].includes(node.type ?? '') && node.attrs?.src && !portable(node.attrs.src)) { left.n++; return []; }
    return [node.content ? { ...node, content: portableContent(node.content, left) } : node];
  });
}

export type HubIdeaMerge = {
  node: JSONContent;
  /** How many of the Hub's items went in. */
  added: number;
  /** How many of the teacher's own items stay, after the Hub's. */
  kept: number;
  /** How many of the teacher's own items the Hub's set took the place of (kinds that work as a set). */
  replaced: number;
  /** Pictures that stay in the Resource Hub, because they are saved in another teacher's space. */
  pictures: number;
};

/**
 * The teacher's activity with an idea in it: the Hub's items first, with new ids, then the teacher's own
 * items that have something in them. An empty activity also takes the Hub's settings; one the teacher has
 * started keeps its own, and only gets the Hub's useful language and instruction if those are empty.
 * A kind whose items work as a set takes the Hub's items and settings whole.
 */
export function mergeHubIdea(current: JSONContent, idea: JSONContent, makeId: () => string): HubIdeaMerge {
  const whole = ideaReplaces(idea.attrs?.kind as ActivityKind);
  const mineItems = ownItems(current);
  const own = whole ? [] : mineItems;
  const ids = new Map<string, string>();
  const left = { n: 0 };
  const cards = (idea.content ?? []).map(card => {
    const id = makeId();
    if (card.attrs?.activityItemId) ids.set(String(card.attrs.activityItemId), id);
    const attrs: Record<string, unknown> = { ...withoutPrivatePictures(structuredClone(card.attrs ?? {}), left), activityItemId: id };
    const content = card.content?.length ? portableContent(structuredClone(card.content), left) : [];
    return { ...structuredClone(card), attrs, content: content.length ? content : [{ type: 'paragraph' }] };
  });
  const swapIds = (value: unknown): unknown => typeof value === 'string' ? ids.get(value) ?? value : Array.isArray(value) ? value.map(swapIds) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapIds(v)])) : value;
  const hubSettings = Object.fromEntries(Object.entries(withoutPrivatePictures(structuredClone(idea.attrs?.settings ?? {}), left) as Record<string, unknown>).filter(([key]) => !PRIVATE_SETTINGS.has(key)).map(([key, value]) => [key, swapIds(value)]));
  const mine = (current.attrs?.settings ?? {}) as Record<string, unknown>;
  // Who plays and the colours are the teacher's own choices for this lesson, so they stay.
  const settings = own.length ? { ...mine, ...(!String(mine.useful ?? '').trim() && hubSettings.useful ? { useful: hubSettings.useful } : {}) }
    : { ...mine, ...hubSettings, mode: mine.mode ?? hubSettings.mode ?? 'class', ...(mine.colours ? { colours: mine.colours } : {}) };
  const instruction = String(current.attrs?.instruction ?? '').trim() || String(idea.attrs?.instruction ?? '');
  return { node: { ...current, attrs: { ...current.attrs, instruction, settings }, content: [...cards, ...structuredClone(own)] }, added: cards.length, kept: own.length, replaced: whole ? mineItems.length : 0, pictures: left.n };
}
