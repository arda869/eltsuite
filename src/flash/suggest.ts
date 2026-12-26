import { useEffect, useState } from 'react';

// What the app can say about a word as soon as it is typed: how it sounds (British, as in a learner's
// dictionary) and its word class. Both come from our own files in public/words, so nothing is sent
// anywhere and nothing is spent. A word that isn't there gets no suggestion.

export type Note = { ipa?: string; kind?: string };
export const CLASSES: { label: string; short: string }[] = [
  { label: 'noun', short: 'N' },
  { label: 'verb', short: 'V' },
  { label: 'adjective', short: 'Adj' },
  { label: 'adverb', short: 'Adv' },
  { label: 'phrasal verb', short: 'PV' },
  { label: 'preposition', short: 'Prep' },
  { label: 'pronoun', short: 'Pron' },
  { label: 'conjunction', short: 'Conj' },
  { label: 'determiner', short: 'Det' },
  { label: 'phrase', short: 'Phr' },
];
export const shortClass = (label: string) => CLASSES.find((c) => c.label === label.trim().toLowerCase())?.short ?? label.trim();
const LETTER: Record<string, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb', i: 'preposition', c: 'conjunction', p: 'pronoun', d: 'determiner' };
const PARTICLES = new Set('up down in out on off over away back through around along by for after into to across apart together about forward without'.split(' '));

const files = new Map<string, Promise<Record<string, string>>>();
const fileFor = (letter: string) => {
  let f = files.get(letter);
  if (!f) {
    f = fetch(`/words/${letter}.json`).then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}), () => ({}));
    files.set(letter, f);
    // A file that didn't arrive is asked for again next time.
    void f.then((x) => { if (!Object.keys(x).length) files.delete(letter); });
  }
  return f;
};

/** From the word files' own entries; apart from the fetch, so it can be tested. */
export function noteFrom(text: string, find: (w: string) => string | undefined): Note {
  const words = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\([^)]*\)/g, ' ').replace(/^(a|an|the|to)\s+(?=\S)/, '').split(/\s+/).map((w) => w.replace(/^[^a-z]+|[^a-z]+$/g, '')).filter(Boolean);
  if (!words.length || words.length > 5) return {};
  const got = words.map((w) => { const [ipa, kinds = ''] = (find(w) ?? '').split(' '); return { ipa, kinds }; });
  const out: Note = {};
  const verbs = words.length > 1 && got[0].kinds.includes('v') && words.slice(1).every((w) => PARTICLES.has(w));
  if (got.every((g) => g.ipa)) {
    if (verbs && words.length === 2) {
      // “Take off”: the second word is the strong one.
      const plain = got[0].ipa.replace(/ˈ/, 'ˌ'), strong = got[1].ipa;
      out.ipa = `${/ˌ/.test(plain) ? plain : 'ˌ' + plain} ${/ˈ/.test(strong) ? strong : 'ˈ' + strong}`;
    } else out.ipa = got.map((g) => g.ipa).join(' ');
  }
  if (words.length === 1) out.kind = LETTER[got[0].kinds[0]];
  else if (verbs) out.kind = 'phrasal verb';
  // “Boarding pass”, “aisle seat”: a noun at the end, and no verb in front.
  else if (got.at(-1)!.kinds.includes('n') && got.slice(0, -1).every((g) => g.kinds && /^[na]/.test(g.kinds))) out.kind = 'noun';
  // Two nouns together are said with the strong beat on the first: “hand luggage”.
  if (out.kind === 'noun' && words.length === 2 && got[0].kinds[0] === 'n' && got.every((g) => g.ipa)) out.ipa = `${/ˈ/.test(got[0].ipa) ? got[0].ipa : 'ˈ' + got[0].ipa} ${got[1].ipa.replace('ˌ', '').replace('ˈ', 'ˌ')}`;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as Note;
}

export async function noteFor(text: string): Promise<Note> {
  const letters = [...new Set((text.toLowerCase().match(/[a-z']+/g) ?? []).map((w) => w.replace(/^'+/, '')[0]).filter(Boolean))].slice(0, 6);
  if (!letters.length) return {};
  const got = Object.fromEntries(await Promise.all(letters.map(async (l) => [l, await fileFor(l)] as const)));
  return noteFrom(text, (w) => (Object.hasOwn(got[w[0]] ?? {}, w) ? got[w[0]][w] : undefined));
}

/** How each word is said, for the ones we know. */
export async function ipaFor(words: string[]): Promise<Record<string, string>> {
  const want = [...new Set(words.map((w) => w.toLowerCase().replace(/[’‘]/g, "'")))].filter((w) => /^[a-z]/.test(w));
  const got = Object.fromEntries(await Promise.all([...new Set(want.map((w) => w[0]))].map(async (l) => [l, await fileFor(l)] as const)));
  return Object.fromEntries(want.flatMap((w) => { const ipa = Object.hasOwn(got[w[0]] ?? {}, w) ? got[w[0]][w].split(' ')[0] : ''; return ipa ? [[w, ipa]] : []; }));
}

/** The note for the word being typed, a moment after the typing stops. */
export function useNote(text: string, on = true): Note {
  const [note, setNote] = useState<{ text: string; note: Note }>({ text: '', note: {} });
  useEffect(() => {
    if (!on || !text.trim()) return;
    let stop = false;
    const t = window.setTimeout(() => void noteFor(text).then((n) => { if (!stop) setNote({ text, note: n }); }), 160);
    return () => { stop = true; window.clearTimeout(t); };
  }, [text, on]);
  return on && note.text === text ? note.note : {};
}
