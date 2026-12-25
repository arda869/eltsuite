// Comments, one design for every place that has them: a Collab document, a PDF, a learner's writing. A place says what
// its comments are, where their words are on the screen and how a change is kept; the pages here draw them.
// Which of the three ways of showing them is on: ?comments=beside | words | notes, remembered on this device.
// With none chosen, comments stay as they are today.

/** Each person's note paper: always the same for the same person. */
const PAPER = ['#d0624a', '#6f86d6', '#c9568f', '#a56a3c', '#9068cf', '#3f8ed0', '#cf9a12', '#4a9d8e', '#2f93a8', '#6c9a3e'];
export const paperOf = (uid: string) => { let h = 7; for (const c of uid) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return PAPER[h % PAPER.length]; };

export type Way = 'beside' | 'words' | 'notes';
export type Who = { id: string; name: string };
export type Said = Who & { key: string; text: string; at: number; edited?: boolean; mine: boolean; from?: string; /** One reaction a person. */ re?: Record<string, string> };
export type Note = {
  id: string; colour: string; said: Said[]; quote?: string;
  /** A suggested change of words: it is accepted or rejected, not answered. */
  change?: { out: string; put: string };
};
export type Box = { left: number; top: number; right: number; bottom: number };
export type Ground = {
  /** The sheet the words are on, and the words' own column, on the screen. */
  sheet: Box; text: Box;
  /** The furthest right a note can go. */
  limit: number;
  /** How far it can show beside the sheet before it reaches something else's controls. */
  free: number;
};
export type Place = {
  me: Who; notes: Note[]; people: Who[];
  /** The words being written about, before the comment is sent. */
  draft: { quote: string } | null; text: string; setText: (t: string) => void; send: (text: string) => void; cancel: () => void;
  /** Words are chosen and nothing is being written: the button to comment on them is shown beside this place. */
  chosen: Box | null; begin: () => void;
  open: string | null; setOpen: (id: string | null) => void;
  /** Each line of its words on the screen; 'draft' for the ones being written about. */
  linesOf: (id: string) => Box[]; ground: () => Ground;
  typing: Record<string, Who[]>; setTyping: (id: string | null) => void;
  reply: (id: string, text: string) => Promise<boolean>; react?: (id: string, key: string, emoji: string | null) => void;
  edit?: (id: string, key: string, text: string) => Promise<boolean>; remove?: (id: string, key: string) => void;
  done?: (id: string) => void; accept?: (id: string, yes: boolean) => void;
  canReply: boolean;
  /** Marks a teacher can give the chosen words instead of a comment (correction codes). */
  /** The place has no marks of its own on the words: they are lit from here. */ light?: boolean;
  codes?: { code: string; meaning: string; give: () => void }[];
  /** Back to the words when a comment is closed or sent. */
  back: () => void;
};

const KEY = 'cm.way';
export function commentWay(): Way | null {
  try {
    const asked = new URLSearchParams(location.search).get('comments');
    if (asked) { if (['beside', 'words', 'notes'].includes(asked)) localStorage.setItem(KEY, asked); else localStorage.removeItem(KEY); }
    return localStorage.getItem(KEY) as Way | null;
  } catch { return null; }
}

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

/** Where each card goes so that none lie over another: the open one level with its words, the rest making room. */
export function level(items: { id: string; want: number; h: number; /** Where its words are, when it doesn't stand level with them: they keep the order of the page. */ top?: number }[], first: string | null, gap: number): Record<string, number> {
  const list = [...items].sort((a, b) => (a.top ?? a.want) - (b.top ?? b.want)), out: Record<string, number> = {};
  if (!list.length) return out;
  const at = Math.max(0, list.findIndex((x) => x.id === first));
  out[list[at].id] = list[at].want;
  for (let i = at + 1; i < list.length; i++) out[list[i].id] = Math.max(list[i].want, out[list[i - 1].id] + list[i - 1].h + gap);
  for (let i = at - 1; i >= 0; i--) out[list[i].id] = Math.min(list[i].want, out[list[i + 1].id] - gap - list[i].h);
  return out;
}
