import type { FixData } from './fixEngine';

// Reads the files the typo fixer works from: a spelling dictionary (public/spelling, the one the underlines use) and
// public/typos/en.txt, which scripts/typo-data.mjs makes. Used by the worker, the tests and that script alike.

type Rule = { cut: string; add: string; when: RegExp };
type Rules = { cross: boolean; front: boolean; rules: Rule[] };

/** Every form of every word in a dictionary. */
export function formsOf(aff: string, dic: string): { real: Set<string>; names: Set<string> } {
  const flags = new Map<string, Rules>();
  for (const line of aff.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] !== 'PFX' && p[0] !== 'SFX') continue;
    const front = p[0] === 'PFX', had = flags.get(p[1]);
    if (!had) { flags.set(p[1], { cross: p[2] === 'Y', front, rules: [] }); continue; }
    const when = p[4] && p[4] !== '.' ? p[4] : '';
    had.rules.push({ cut: p[2] === '0' ? '' : p[2], add: p[3] === '0' ? '' : p[3], when: new RegExp(front ? '^' + when : when + '$') });
  }
  const real = new Set<string>(), names = new Set<string>(), put = (w: string) => { (/[A-Z]/.test(w) ? names : real).add(w); };
  const apply = (w: string, r: Rules) => r.rules.filter((x) => x.when.test(w)).map((x) => (r.front ? x.add + w.slice(x.cut.length) : w.slice(0, w.length - x.cut.length) + x.add));
  const lines = dic.split('\n');
  for (let i = 1; i < lines.length; i++) {
    const [w, f = ''] = lines[i].trim().split('/');
    if (!w || !/^[A-Za-z'.]+$/.test(w)) continue;
    put(w);
    const have = [...f].map((x) => flags.get(x)).filter((x): x is Rules => !!x), ends = have.filter((x) => !x.front);
    for (const r of ends) for (const x of apply(w, r)) put(x);
    for (const p of have) if (p.front) for (const x of apply(w, p)) { put(x); if (p.cross) for (const r of ends) if (r.cross) for (const y of apply(x, r)) put(y); }
  }
  return { real, names };
}

/** en.txt: a line of common words, one of known words, one of hashes, then a line for each word that pairs. */
export function fixData(aff: string, dic: string, text: string): FixData {
  const lines = text.split('\n').filter((l) => !l.startsWith('#')), common = lines[0].split(' ');
  const pairs = new Map<string, string[]>();
  for (const line of lines.slice(3)) { const at = line.indexOf(' '); if (at > 0) pairs.set(common[parseInt(line.slice(0, at), 36)], line.slice(at + 1).split(' ').map((x) => common[parseInt(x, 36)])); }
  return { ...formsOf(aff, dic), common, known: new Set(lines[1].split(' ')), never: new Set(lines[2].split(' ').filter(Boolean).map((x) => parseInt(x, 36))), pairs };
}
