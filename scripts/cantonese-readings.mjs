// Makes functions/cantonese/readings.js: how each character is read in Cantonese, in Jyutping.
// From Rime Cantonese's list of characters (https://github.com/rime/rime-cantonese, jyut6ping3.chars.dict.yaml),
// made by CanCLID and shared under CC BY 4.0. Run: node scripts/cantonese-readings.mjs <that file>
import { readFileSync, writeFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').split('\n...\n')[1].split('\n').map(l => l.split('\t')).filter(r => r.length > 1 && /^[㐀-鿿]$/u.test(r[0]) && /^[a-z]+[1-6]$/.test(r[1]));
// A reading with a share is one a character has less often; one of 0% is hardly used and is left out.
const main = new Map(), more = new Map();
for (const [char, syllable, share] of rows) {
  if (share === '0%') continue;
  const to = share ? more : main;
  to.set(syllable, (to.get(syllable) ?? '') + char);
}
const pack = m => [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([s, c]) => s + c).join(' ');
writeFileSync(new URL('../functions/cantonese/readings.js', import.meta.url), `// How characters are read in Cantonese, in Jyutping: each syllable and the characters read that way. MORE are readings a
// character has less often. Made by scripts/cantonese-readings.mjs from Rime Cantonese (https://github.com/rime/rime-cantonese)
// by CanCLID, CC BY 4.0. Changed: only the characters and syllables, without the rarest readings.
const MAIN = '${pack(main)}';
const MORE = '${pack(more)}';
// Ours, for everyday speech: how these are really read in Hong Kong, which the list doesn't have. The first ones come first.
const FIRST = 'aa3呀 aa1呀 aa6呀 lo1囖 wan2揾', ALSO = 'gam2咁';
let all;
function read() {
  all = new Map();
  for (const part of [FIRST, MAIN, MORE, ALSO]) for (const group of part.split(' ')) {
    const [, syllable, chars] = /^([a-z]+[1-6])(.+)$/u.exec(group);
    for (const c of chars) { const was = all.get(c); if (was) was.push(syllable); else all.set(c, [syllable]); }
  }
}
/** Every way a character is read, the commonest first. Empty for one we don't know. */
export function readingsOf(char) { if (!all) read(); return all.get(char) ?? []; }
`);
