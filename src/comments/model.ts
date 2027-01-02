import type { ShortcutId } from '../lib/shortcuts';
import { namedWhole } from '../lib/tagPicks';
import type { ReactNode } from 'react';
import type { Box } from './placing';

// Comments, one design for every place that has them: a Collab document, a PDF, a lesson, a learner's writing, a video.
// A place says what its comments are, where their words are on the screen and how a change is kept (Place); OnPage.tsx
// and List.tsx draw them, and Talk.tsx is the conversation itself.

export type { Box } from './placing';
/** Each person's colour round their face: always the same for the same person. */
const PAPER = ['#d0624a', '#6f86d6', '#c9568f', '#a56a3c', '#9068cf', '#3f8ed0', '#cf9a12', '#4a9d8e', '#2f93a8', '#6c9a3e'];
export const paperOf = (uid: string) => { let h = 7; for (const c of uid) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return PAPER[h % PAPER.length]; };

export type Who = { id: string; name: string; /** In a class: who a notice goes to, a learner's id or 'teacher'. */ to?: string; learner?: boolean };
export type Said = Who & { key: string; text: string; at: number; edited?: boolean; /** What this person can do with it. */ mayEdit?: boolean; mayDelete?: boolean; from?: string; /** One reaction a person. */ re?: Record<string, string> };
export type Note = {
  id: string; colour: string; said: Said[]; quote?: string; done?: boolean;
  /** In the list: where it is, when it has no words (“On page 3”). */
  where?: string;
  /** A suggested change of words: it is accepted or rejected, not answered. */
  change?: { out: string; put: string };
};
export type Ground = {
  /** The sheet the words are on, and the words' own column, on the screen. */
  sheet: Box; text: Box;
  /** The furthest right a face can go. */
  limit: number;
  /** The part of the window the open conversation may use. */
  view?: Partial<Box>;
};
export type Place = {
  /** Which place this is: unsent words are kept for it. */
  key: string;
  me: Who; notes: Note[]; people: Who[];
  /** The words being written about, before the comment is sent. `n` is new for each. */
  draft: { n: number; quote: string } | null; text: string; setText: (t: string) => void; send: (text: string) => void; cancel: () => void;
  /** Words are chosen and nothing is being written: the button to comment on them is shown beside this place. */
  chosen: Box | null; begin: () => void; /** The key that does it here, for its tip. */ beginKey?: ShortcutId;
  open: string | null; setOpen: (id: string | null) => void;
  /** Each line of its words on the screen; 'draft' for the ones being written about. */
  linesOf: (id: string) => Box[]; ground: () => Ground;
  typing: Record<string, Who[]>; setTyping: (id: string | null) => void;
  reply: (id: string, text: string) => Promise<boolean>; react?: (id: string, key: string, emoji: string | null) => void;
  edit?: (id: string, key: string, text: string) => Promise<boolean>; remove?: (id: string, key: string) => void;
  done?: (id: string) => void; reopen?: (id: string) => void; accept?: (id: string, yes: boolean) => void;
  /** An address that opens this comment. */
  link?: (id: string) => string;
  canReply: boolean;
  /** The place has no marks of its own on the words: they are lit from here. */
  light?: boolean;
  /** Marks a teacher can give the chosen words instead of a comment (correction codes). */
  codes?: { code: string; meaning: string; give: () => void }[];
  /** More to choose for the comment being written, or for an open one: who sees it. */
  extra?: (id: string) => ReactNode;
  /** Puts the comment being written away for now (OnPage). */
  shut?: () => void;
  /** Back to the words when a comment is closed or sent. */
  back: () => void;
};

// Words not sent yet, for as long as the page is open: closing a conversation never loses them.
const unsent = new Map<string, string>();
export const unsentIn = (place: Pick<Place, 'key'>, id: string) => unsent.get(place.key + '/' + id) ?? '';
export const keepUnsent = (place: Pick<Place, 'key'>, id: string, text: string) => { if (text.trim()) unsent.set(place.key + '/' + id, text); else unsent.delete(place.key + '/' + id); };

/** One list of people from several, the first saying who somebody is. */
export const mergePeople = (...lists: Who[][]): Who[] => lists.flat().reduce<Who[]>((out, p) => (p.name && !out.some((x) => x.id === p.id || x.name === p.name) ? [...out, p] : out), []);
/** The people named with @ in a comment, not counting its writer. */
export const namedIn = (text: string, people: Who[], me: string) => namedWhole(text, people.filter((p) => p.id !== me), (p) => p.id);

/** The comment an address asks for (?comment=), and an address that asks for one. */
export const askedComment = () => { try { return new URLSearchParams(location.search).get('comment'); } catch { return null; } };
export const commentLink = (id: string, more: Record<string, string | undefined> = {}) => { const u = new URL(location.href); u.hash = ''; ['share', 'comment'].forEach((k) => u.searchParams.delete(k)); Object.entries(more).forEach(([k, v]) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k))); u.searchParams.set('comment', id); return u.href; };

// The comments this person writes often, on this device: offered as they type the same words again.
const often = (uid: string) => `cm.often.${uid}`;
export function readOften(uid: string): Record<string, number> { try { return JSON.parse(localStorage.getItem(often(uid)) ?? '{}'); } catch { return {}; } }
export function wrote(uid: string, text: string) {
  const t = text.trim();
  if (t.length < 8 || t.length > 160 || t.includes('@')) return;
  const all = { ...readOften(uid) }; all[t] = (all[t] ?? 0) + 1;
  // The two hundred used most are kept.
  try { localStorage.setItem(often(uid), JSON.stringify(Object.fromEntries(Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 200)))); } catch { /* it is a convenience */ }
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function oftenLike(uid: string, typed: string): string[] {
  const words = plain(typed).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length || plain(typed).trim().length < 2) return [];
  return Object.entries(readOften(uid)).filter(([t, n]) => { const has = plain(t).split(/[^\p{L}\p{N}]+/u); return n > 1 && plain(t) !== plain(typed).trim() && words.every((w) => has.some((h) => h.startsWith(w))); })
    .sort((a, b) => Number(plain(b[0]).startsWith(words[0])) - Number(plain(a[0]).startsWith(words[0])) || b[1] - a[1]).slice(0, 3).map(([t]) => t);
}

/** Where each face goes so that none lie over another: the open one level with its words, the rest making room. */
export function level(items: { id: string; want: number; h: number }[], first: string | null, gap: number): Record<string, number> {
  const list = [...items].sort((a, b) => a.want - b.want), out: Record<string, number> = {};
  if (!list.length) return out;
  const at = Math.max(0, list.findIndex((x) => x.id === first));
  out[list[at].id] = list[at].want;
  for (let i = at + 1; i < list.length; i++) out[list[i].id] = Math.max(list[i].want, out[list[i - 1].id] + list[i - 1].h + gap);
  for (let i = at - 1; i >= 0; i--) out[list[i].id] = Math.min(list[i].want, out[list[i + 1].id] - gap - list[i].h);
  return out;
}
/** The pieces of a line are one box. */
export const joinLines = (all: Iterable<DOMRect | Box>): Box[] => [...all].filter((b) => b.right - b.left > 1 && b.bottom - b.top > 1).reduce<Box[]>((out, b) => { const l = out.at(-1); if (l && b.top < l.bottom - 4 && b.bottom > l.top + 4) { l.left = Math.min(l.left, b.left); l.right = Math.max(l.right, b.right); l.bottom = Math.max(l.bottom, b.bottom); l.top = Math.min(l.top, b.top); } else out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }); return out; }, []);
/** What the page scrolls inside. */
export const scrollerOf = (el: HTMLElement | null) => { let e = el; while (e && !(/auto|scroll/.test(getComputedStyle(e).overflowY) && e !== document.body)) e = e.parentElement; return e ?? document.documentElement; };

type Shared = { owner: string; ownerName?: string; members?: Record<string, { role: string; name: string; kind?: string }> };
/** Everyone a comment in a file can name: those who can read it. Somebody who can only view the file doesn’t see its comments. */
export const peopleOf = (d: Shared): Who[] => [{ id: d.owner, name: d.ownerName ?? '' }, ...Object.entries(d.members ?? {}).filter(([, m]) => m.role !== 'view').map(([id, m]) => ({ id, name: m.name, learner: m.kind === 'learner' }))].filter((p) => p.name);
/** Those, and whoever has written there, unless they can only view it now. */
export const namesFor = (known: Who[], list: { by: string; name: string }[], members: Shared['members'], me: Who): Who[] =>
  [...known, ...list.filter((c) => !known.some((k) => k.id === c.by) && members?.[c.by]?.role !== 'view').map((c) => ({ id: c.by, name: c.name })), me].filter((p, i, all) => p.name && all.findIndex((x) => x.id === p.id) === i);
