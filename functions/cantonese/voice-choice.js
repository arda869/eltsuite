// Which voice answers. Plain code: the tests' stand-in server asks here too.
/** Somebody else, to answer the first voice: one that takes the Jyutping we give it, and a man when the first is a woman. */
export function otherVoice(voices, first) {
  const who = v => /^(Man|Woman)/.exec(v?.about ?? '')?.[0] ?? '', mine = who(voices.find(v => v.id === first)), left = voices.filter(v => v.id !== first);
  const worth = v => (/^(google|azure):/.test(v.id) ? 2 : 0) + (mine && who(v) && who(v) !== mine ? 1 : 0) - (/older/.test(v.about ?? '') ? 1 : 0);
  return left.map((v, i) => ({ v, i })).sort((a, b) => worth(b.v) - worth(a.v) || a.i - b.i)[0]?.v.id ?? null;
}
