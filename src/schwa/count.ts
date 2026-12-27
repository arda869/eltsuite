import type { TipId } from './tips';

// What Schwa counts, on this device only: how many times something was pressed, moved or opened, never a word
// that was typed. `count` takes one thing that happened and says whether a tip fits, or is no longer needed.
// Nothing here looks at the page, so test/schwa.test.mjs can run every moment.

export type Heard =
  | ['moved', { n: number; to: string }] | ['several']
  | ['task-copied', { from: string; to: string; tasks: number }] | ['lesson-copied']
  | ['word-pasted'] | ['card-added'] | ['list-pasted']
  | ['learners-added', { cls: string; n: number; had: number }]
  | ['session-made', { cls: string; start: number; repeats: boolean }]
  | ['task-stepped', { id: string; mouse: boolean }] | ['task-dragged']
  | ['word-box', { gaps: number; empty: boolean }] | ['gap-words']
  | ['search-closed', { none: number; opened: boolean }]
  | ['look-refused'] | ['look-copied']
  | ['learner-press'] | ['learner-left']
  | ['viewing-key'] | ['viewing-left']
  | ['print-key', { canPrint: boolean; canSend: boolean }]
  | ['lesson-left', { words: number }] | ['lesson-cards']
  | ['cards-made', { set: string }] | ['cards-used']
  | ['printed', { pages: number; dense: boolean; plain: boolean }] | ['dense']
  | ['lesson-ended'] | ['recap'];

export type Counts = {
  moves?: { to: string; at: number[] }; copies?: { key: string; n: number }; pasted?: boolean; pastes?: number;
  names?: { cls: string; at: number[] }; sessions?: Record<string, number[]>; repeats?: string[];
  steps?: { id: string; n: number }; none?: number; refused?: number; presses?: number; keys?: number; sets?: string[];
};
export type Told = { tip?: TipId; used?: TipId };
const MIN = 60_000;
const lately = (at: number[] | undefined, now: number, within: number) => [...(at ?? []).filter((t) => now - t < within), now];

export function count(c: Counts, [what, d]: Heard, now: number): Told {
  switch (what) {
    case 'moved': {
      if (d.n > 1) return { used: 'several' };
      const at = lately(c.moves?.to === d.to ? c.moves.at : [], now, 5 * MIN);
      c.moves = { to: d.to, at };
      return at.length >= 3 ? ((c.moves = undefined), { tip: 'several' }) : {};
    }
    case 'several': return { used: 'several' };
    case 'task-copied': {
      const key = `${d.from}>${d.to}`, n = c.copies?.key === key ? c.copies.n + 1 : 1;
      c.copies = { key, n };
      return n === 3 && d.tasks <= n * 2 ? { tip: 'whole-lesson' } : {};
    }
    case 'lesson-copied': return { used: 'whole-lesson' };
    // Pasted, then added: a word that was typed starts the count again.
    case 'word-pasted': c.pasted = true; return {};
    case 'card-added': {
      c.pastes = c.pasted ? (c.pastes ?? 0) + 1 : 0;
      c.pasted = false;
      return c.pastes === 4 ? { tip: 'word-list' } : {};
    }
    case 'list-pasted': return { used: 'word-list' };
    case 'learners-added': {
      if (d.n > 1) return { used: 'all-learners' };
      const going = c.names?.cls === d.cls && now - c.names.at[c.names.at.length - 1] < 10 * MIN;
      if (!going && d.had) return (c.names = undefined), {}; // the class already had learners
      c.names = { cls: d.cls, at: lately(going ? c.names!.at : [], now, 10 * MIN) };
      return c.names.at.length === 3 ? { tip: 'all-learners' } : {};
    }
    case 'session-made': {
      if (d.repeats) return (c.repeats = [...new Set([...(c.repeats ?? []), d.cls])].slice(-60)), { used: 'every-week' };
      const day = new Date(d.start), key = `${d.cls}|${day.getDay()}|${day.getHours()}:${day.getMinutes()}`;
      const all = c.sessions ?? {}, mine = [...new Set([...(all[key] ?? []), d.start])];
      c.sessions = Object.fromEntries([...Object.entries(all).filter(([k]) => k !== key).slice(-40), [key, mine.slice(-5)]]);
      return mine.length === 3 && !c.repeats?.includes(d.cls) ? { tip: 'every-week' } : {};
    }
    case 'task-stepped': {
      if (!d.mouse) return (c.steps = undefined), {};
      c.steps = { id: d.id, n: c.steps?.id === d.id ? c.steps.n + 1 : 1 };
      return c.steps.n === 4 ? { tip: 'drag-task' } : {};
    }
    case 'task-dragged': return { used: 'drag-task' };
    case 'word-box': return d.gaps >= 3 && d.empty ? { tip: 'gap-words' } : {};
    case 'gap-words': return { used: 'gap-words' };
    case 'search-closed': {
      if (d.opened) return (c.none = 0), {};
      c.none = d.none ? (c.none ?? 0) + d.none : 0;
      return c.none >= 2 ? ((c.none = 0), { tip: 'ask' }) : {};
    }
    case 'look-refused': return (c.refused = (c.refused ?? 0) + 1) === 2 ? ((c.refused = 0), { tip: 'copy-look' }) : {};
    case 'look-copied': return { used: 'copy-look' };
    case 'learner-press': return (c.presses = (c.presses ?? 0) + 1) === 3 ? { tip: 'as-learner' } : {};
    case 'learner-left': c.presses = 0; return {};
    case 'viewing-key': return (c.keys = (c.keys ?? 0) + 1) === 5 ? { tip: 'viewing' } : {};
    case 'viewing-left': c.keys = 0; return {};
    case 'print-key': return !d.canPrint && d.canSend ? { tip: 'pdf' } : {};
    case 'lesson-left': return d.words >= 5 ? { tip: 'lesson-cards' } : {};
    case 'lesson-cards': return { used: 'lesson-cards' };
    case 'cards-made': {
      if (c.sets?.includes(d.set)) return {};
      c.sets = [...(c.sets ?? []), d.set].slice(-10);
      return c.sets.length === 2 ? { tip: 'cards-class' } : {};
    }
    case 'cards-used': return { used: 'cards-class' };
    case 'printed': return d.dense ? { used: 'dense' } : d.pages >= 5 && d.plain ? { tip: 'dense' } : {};
    case 'dense': return { used: 'dense' };
    case 'lesson-ended': return { tip: 'recap' }; // said on the next visit to the class, if three learners answered (watch.ts)
    case 'recap': return { used: 'recap' };
  }
}
