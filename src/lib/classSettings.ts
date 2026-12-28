import { deleteField } from 'firebase/firestore';

// Two teachers can have the class settings open at once, so only what was changed here is saved.

type Fields = Record<string, unknown>;
const isMap = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Settings that hold several, saved one by one. The rest (a meeting’s link, its number and its passcode) go together. */
const SEVERAL = ['dates', 'teaching', 'messaging', 'discussion', 'profile', 'nicknames', 'accounts', 'learnerTools', 'printing', 'notebook'];
/** The same, once the class has them all: a class without them gets the whole set. */
const ONCE_SAVED = ['learningProfile', 'trainingProfile', 'spelling', 'terms'];

/** What to save: the settings that differ between `before` (the window as it opened) and `after`. */
export function changedSettings(before: Fields, after: Fields, saved: Fields = {}): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(after)) {
    const was = before[k];
    if (same(was, v)) continue;
    if (!isMap(was) || !isMap(v) || !(SEVERAL.includes(k) || (ONCE_SAVED.includes(k) && isMap(saved[k])))) { out[k] = v; continue; }
    for (const f of new Set([...Object.keys(was), ...Object.keys(v)])) if (!same(was[f], v[f])) out[`${k}.${f}`] = v[f] === undefined ? deleteField() : v[f];
  }
  return out;
}
