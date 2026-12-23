import { bucketOf } from './bucket.js';
import { basesOf, inForm, type Form, type Pos } from './forms';

// Synonyms grouped by meaning, from our own files (public/thesaurus): each look-up fetches one small file or two.
type Row = [pos: Pos, gloss: string, same: string[], near?: string[], opposite?: string[]];
export type Meaning = { pos: Pos; gloss: string; same: string[]; near: string[]; opposite: string[]; base: string; form: Form };
const files = new Map<string, Promise<Record<string, Row[]>>>();
const file = (word: string) => {
  const k = bucketOf(word);
  let f = files.get(k);
  if (!f) {
    f = fetch(`/thesaurus/${k}.json`).then((r) => { if (!r.ok) throw Error('no thesaurus'); return r.json() as Promise<Record<string, Row[]>>; });
    files.set(k, f);
    f.catch(() => files.delete(k));
  }
  return f;
};
export async function meaningsOf(word: string): Promise<Meaning[]> {
  const bases = basesOf(word.trim().replace(/’/g, "'").replace(/\s+/g, ' ')).slice(0, 6), out: Meaning[] = [];
  const found = await Promise.all(bases.map(async (b) => { const f = await file(b.base); return Object.hasOwn(f, b.base) ? f[b.base] : []; }));
  // A form of a word comes before the word itself where both are there: “said” is say before it is “the said book”.
  const list = bases.map((b, i) => ({ ...b, rows: found[i] })).sort((a, b) => Number(!a.form) - Number(!b.form) || 0);
  for (const b of list) for (const [pos, gloss, same, near = [], opposite = []] of b.rows) {
    if (!b.pos.includes(pos) || (b.form === 's' && pos !== 'n' && pos !== 'v')) continue;
    // Bigger is no synonym of big: the -er and -est of a word already there are left out.
    const plain = new Set([b.base, ...same, ...near]), put = (l: string[]) => [...new Set(l.filter((w) => pos !== 'a' || !basesOf(w).some((x) => (x.form === 'er' || x.form === 'est') && plain.has(x.base))).map((w) => inForm(w, b.form, pos)).filter((w): w is string => !!w && w.toLowerCase() !== word.toLowerCase()))].map((w) => w.replace(/'/g, '’'));
    const m = { pos, gloss, same: put(same), near: put(near), opposite: put(opposite), base: b.base, form: b.form };
    if (m.same.length || m.near.length || m.opposite.length) out.push(m);
  }
  return out;
}
