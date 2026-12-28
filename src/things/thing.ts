// Something made in ELT Suite that can be copied now and pasted later: a minigame, a recording, a map, a whole task…
// The clipboard holds only its name and where it is, never what is in it. It is read when it is pasted, by the person who
// pastes it, so nobody gets more than they can open. A link to it, pasted, is read the same way (thingInLink).
// No app or database here, so it can be tested alone.

export type ThingKind = 'minigame' | 'flash' | 'map' | 'chart' | 'talk' | 'write' | 'say' | 'recording' | 'video' | 'activity' | 'task';
export type ThingAt =
  | { at: 'file'; id: string }
  | { at: 'media'; id: string }
  | { at: 'hub'; id: string; /** The tasks chosen. None: all of them. */ parts?: string[] }
  | { at: 'task'; classId: string; itemId: string; taskId: string }
  | { at: 'share'; id: string }
  | { at: 'game'; code: string };
export type Thing = { kind: ThingKind; name: string; from: ThingAt; /** A map or chart: what learners do with it (Way in tools/nodes.ts). */ way?: 'look' | 'questions' | 'write' };

// ------------------------------------------------------------------ words

/** One of them, several of them, and one of them inside a sentence. */
const WORDS: Record<ThingKind, [string, string, string]> = {
  minigame: ['Minigame', 'Minigames', 'minigame'], flash: ['Flashcards', 'Flashcards', 'flashcards'], map: ['Map', 'Maps', 'map'], chart: ['Chart', 'Charts', 'chart'],
  talk: ['AI conversation', 'AI conversations', 'AI conversation'], write: ['Writing task', 'Writing tasks', 'writing task'], say: ['Pronunciation practice', 'Pronunciation practices', 'pronunciation practice'],
  recording: ['Recording', 'Recordings', 'recording'], video: ['Video', 'Videos', 'video'], activity: ['Activity', 'Activities', 'activity'], task: ['Task', 'Tasks', 'task'],
};
export const oneOf = (k: ThingKind) => WORDS[k][0], manyOf = (k: ThingKind) => WORDS[k][1], inSentence = (k: ThingKind) => WORDS[k][2];
/** Whole tasks: they go into a lesson, not into one of its tasks. */
export const isWhole = (k: ThingKind) => k === 'task' || k === 'activity';
/** A task has no link of its own to copy. */
export const linkTip = (k: ThingKind) => (k === 'task' ? '' : `You can also paste the ${inSentence(k)}${inSentence(k).endsWith('s') ? '’' : '’s'} link into a task.`);
export const copiedNotice = (k: ThingKind) => `${oneOf(k)} copied. Paste into any ${isWhole(k) ? 'lesson' : 'task'}.`;

// ------------------------------------------------------------------ on the clipboard

const MARK = 'data-elt-thing';
const enc = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))), dec = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Only what is written here goes out: another program shows the name and nothing else. */
export function thingHtml({ kind, name, from, way }: Thing) {
  return `<p ${MARK}="${enc(JSON.stringify({ v: 1, kind, name, from, ...(way ? { way } : {}) }))}">${esc(name)}</p>`;
}
const isId = (x: unknown): x is string => typeof x === 'string' && /^[\w:.~-]{1,200}$/.test(x);
function sound(f: unknown): ThingAt | null {
  const x = f as Record<string, unknown> | null;
  if (!x) return null;
  if (x.at === 'task') return isId(x.classId) && isId(x.itemId) && isId(x.taskId) ? { at: 'task', classId: x.classId, itemId: x.itemId, taskId: x.taskId } : null;
  if (x.at === 'game') return isId(x.code) ? { at: 'game', code: x.code } : null;
  if (x.at === 'hub') return isId(x.id) ? { at: 'hub', id: x.id, ...(Array.isArray(x.parts) ? { parts: x.parts.filter((p): p is string => typeof p === 'string') } : {}) } : null;
  return (x.at === 'file' || x.at === 'media' || x.at === 'share') && isId(x.id) ? { at: x.at, id: x.id } : null;
}
export function readThing(html?: string | null): Thing | null {
  const m = html?.match(new RegExp(`${MARK}="([^"]+)"`));
  if (!m) return null;
  try {
    const t = JSON.parse(dec(m[1])) as Thing & { v: number }, from = sound(t.from);
    return t.v === 1 && from && t.kind in WORDS ? { kind: t.kind, name: String(t.name ?? ''), from, ...(['look', 'questions', 'write'].includes(t.way ?? '') ? { way: t.way } : {}) } : null;
  } catch { return null; }
}

// ------------------------------------------------------------------ links

/** Where a pasted link leads, when the link is all that was pasted, it is one of ours, and it leads to something of this kind. */
export function thingInLink(text: string, origins: string[]): ThingAt | null {
  const t = text.trim();
  if (!t || /\s/.test(t) || t.length > 2000) return null;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  if (!origins.includes(u.origin)) return null;
  const p = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } }), task = u.searchParams.get('task');
  const ok = (a: unknown) => sound(a);
  if (p[0] === 'doc' && p.length === 2) return task ? ok({ at: 'task', classId: `file:${p[1]}`, itemId: p[1], taskId: task }) : ok({ at: 'file', id: p[1] });
  if (p[0] === 'class' && p[2] === 'lesson' && p.length === 4) return task ? ok({ at: 'task', classId: p[1], itemId: p[3], taskId: task }) : null;
  if (p[0] === 'media' && (p[1] === 'recording' || p[1] === 'video') && p.length === 3 && p[2] !== 'new') return ok({ at: 'media', id: p[2].replace(/^file-/, '') });
  if (p[0] === 'resource-hub' && u.searchParams.get('activity')) return ok({ at: 'hub', id: u.searchParams.get('activity') });
  if (p[0] === 's' && p.length === 2) return ok({ at: 'share', id: p[1] });
  if (p[0] === 'g' && p.length === 2) return ok({ at: 'game', code: p[1] });
  return null;
}
