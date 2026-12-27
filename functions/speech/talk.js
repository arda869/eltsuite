// Small facts about words in a conversation, for the turns, the voices and the messy script. Nothing here writes or mixes.

// ------------------------------------------------------------ listening noises
/** A small sound a listener makes while somebody else goes on talking. */
const NOISE = /^(?:(?:mm+|m+hm+|hm+|uh[- ]?huh|yeah|yes|yep|right|oh|ah|really|okay|ok|sure|no|wow|i see|true|exactly|nice)[\s,.!?…]*){1,3}$/i;
export const isNoise = text => NOISE.test(text.trim());
/** A line that stops before its end, because somebody cuts in. */
export const breaksOff = text => /(?:—|–|-|…|\.\.\.)["”’']?\s*$/.test(text);

// ------------------------------------------------------------ the facts learners listen for
export const wordsOf = text => [...text.matchAll(/[\p{L}\p{N}]+(?:[’':.,-][\p{L}\p{N}]+)*/gu)].map(m => ({ word: m[0], at: m.index, end: m.index + m[0].length }));
const low = word => word.toLowerCase().replace(/[’‘]/g, "'").replace(/'s$/, '');
const TEENS = 'two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen';
const NUMBER = new RegExp(`^(?:.*\\d.*|(?:${TEENS}|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|half|quarter)(?:[-].+)?)$`);
const NOT_NAMES = /^(?:I(?:['’].+)?|OK|Okay|TV|Mm+|Um+|Er+m?|Oh|Yeah|No|Yes)$/;
/** Which words of a line are facts: numbers, names, days, and the answers to questions about it (keep). */
export function factsIn(text, keep = []) {
  const words = wordsOf(text), found = new Map();
  words.forEach((w, i) => {
    const before = text.slice(0, w.at).trimEnd(), starts = !before || /[.?!…—–:“"‘(]$/.test(before);
    if (NUMBER.test(low(w.word)) || low(w.word) === 'one' && /^(?:o'clock|hundred|thousand|pound|euro|dollar)/.test(low(words[i + 1]?.word ?? ''))) found.set(i, 'number');
    else if (/^\p{Lu}/u.test(w.word) && !starts && !NOT_NAMES.test(w.word)) found.set(i, 'name');
    // “Breakfast is at eight.”: what a line starts by naming is a fact too.
    else if (starts && i === 0 && /^\p{Lu}/u.test(w.word) && /^(?:is|has|was|will|can|leaves|opens|starts|costs|closes)$/.test(low(words[1]?.word ?? '')) && !COMMON.test(w.word)) found.set(i, 'name');
  });
  for (const phrase of keep) for (const [from, to] of places(words, phrase)) for (let i = from; i < to; i++) found.set(i, 'answer');
  return [...found].sort((a, b) => a[0] - b[0]).map(([i, kind]) => ({ ...words[i], i, kind, key: low(words[i].word) }));
}
const COMMON = /^(?:the|a|an|it|that|this|there|here|he|she|they|we|you|who|what|which|when|where|how|why|everyone|everything|someone|nobody|nothing|one|mine|yours)$/i;
/** Where a phrase stands in a line, as [first word, one past the last]. */
export function places(words, phrase) {
  const want = wordsOf(phrase).map(w => low(w.word)), out = [];
  if (want.length) for (let i = 0; i + want.length <= words.length; i++) if (want.every((w, k) => low(words[i + k].word) === w)) out.push([i, i + want.length]);
  return out;
}

/** Whether a word or a phrase is said in a text. */
export const says = (text, phrase) => places(wordsOf(text), phrase).length > 0;

// ------------------------------------------------------------ when words are said, roughly
/** Seconds a line takes, before there is a recording of it. */
export const guessSeconds = text => 0.25 + wordsOf(text).length * 0.28;
const momentsOf = (text, seconds, keep) => factsIn(text, keep).map(f => [f.at / text.length * seconds, f.end / text.length * seconds]);
/** Whether a fact is said between two moments of a line. The words are only placed roughly, so there is room to spare. */
export const factBetween = (text, seconds, keep, from, to) => momentsOf(text, seconds, keep).some(([a, b]) => a < to + 0.15 && b > from - 0.15);
/** Where in a line somebody else's noise goes: between 40% and 75%, at a join if there is one, never over a fact. */
export function noiseSpot(text, seconds, noise, keep = [], after = 0) {
  let best = null;
  for (const w of wordsOf(text)) {
    const at = w.at / text.length * seconds, q = at / seconds;
    if (q < 0.4 || q > 0.75 || at < after || at + noise > seconds - 0.05 || factBetween(text, seconds, keep, at, at + noise)) continue;
    const joins = /[,;.?!…—–]\s*$/.test(text.slice(0, w.at)) || /^(?:and|but|so|because|then|when)$/i.test(w.word);
    const cost = Math.abs(q - 0.55) - (joins ? 0.3 : 0);
    if (!best || cost < best.cost) best = { at, cost };
  }
  return best ? Math.round(best.at * 1000) / 1000 : null;
}

// ------------------------------------------------------------ weak forms
// People read normal spelling; the voice gets what is said. Each row: the words in the script, what the voice is sent,
// and the spellings that count as the same when the recording is checked. Nothing else counts as the same.
const VERBS = 'be|have|do|get|go|see|take|make|come|call|say|tell|ask|need|want|try|look|find|stay|leave|meet|buy|pay|give|let|put|start|stop|help|move|bring|eat|cook|happen|think|wait|send|talk|rain|miss|love|use|keep|know|check|share|sleep|sit|live|cost|run|open|close|win|lose|like|become|write|read|sell|change|finish';
const OF = { kind: 'kinda', sort: 'sorta', lot: 'lotta', lots: 'lotsa', out: 'outta', couple: 'coupla', cup: 'cuppa', bit: '', loads: '', plenty: '' };
const WEAK = [
  { find: `going to(?= (?:${VERBS})\\b)`, say: 'gonna', same: ['going to', 'gonna'] },
  { find: `want to(?= (?:${VERBS})\\b)`, say: 'wanna', same: ['want to', 'wanna'] },
  { find: "don['’]t know", say: 'dunno', same: ["don't know", 'dunno'] },
  { find: 'because', say: '’cause', same: ['because', 'cause', 'cos', 'cuz', 'coz'] },
  { find: 'do you(?= \\p{L})', say: 'd’you', same: ['do you', "d'you"] },
  { find: '(?<=\\p{L} )them', say: '’em', same: ['them', 'em'] },
  { find: '(?<=\\p{L} )and(?= \\p{L})', say: '’n', same: ['and', 'n'] },
  ...Object.entries(OF).map(([word, joined]) => ({ find: `(?<=\\b${word} )of(?= \\p{L})`, say: 'a', head: word, joined, same: ['of', 'a'] })),
];
const rule = w => new RegExp(`(?<![\\p{L}\\p{N}’'])${w.find}(?![\\p{L}\\p{N}’'])`, 'giu');
const cased = (from, to) => /^\p{Lu}/u.test(from) ? to.replace(/\p{Ll}/u, c => c.toUpperCase()) : to;
/** What the voice is sent. Directions in brackets are left alone. */
export const weakForms = text => text.split(/(\([^()]*\)|\[[^[\]]*\])/).map((part, i) => i % 2 ? part : WEAK.reduce((out, w) => out.replace(rule(w), found => cased(found, w.say)), part)).join('');

/** One spelling for sounds a voice writes in its own way: “umm” is “um”, “mhm” is “mm”. */
export const sameFillers = text => text.replace(/\b(?:u+m+|u+h+m*|e+r+m*)\b/gi, 'um').replace(/\b(?:m{2,}|m+h+m+|h+m+)\b/gi, 'mm');
const heardAs = text => sameFillers(text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")).match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu)?.join(' ').replace(/\bmm(?: mm)+\b/g, 'mm') ?? '';
/** Whether a recording says its script. The weak forms above may be written either way; every other word must match. */
export function sameSpoken(script, heard) {
  // Each weak form becomes a mark while the rest is read word by word, then the spellings it may have.
  const marks = [], any = w => `(?:${w.same.join('|')})`;
  const put = (w) => { marks.push(w); return `zq${marks.length - 1}zq`; };
  let text = script.normalize('NFKC').replace(/[‘]/g, '’');
  for (const w of WEAK) text = w.head
    ? text.replace(new RegExp(`(?<![\\p{L}\\p{N}’'])(?:${w.head} of${w.joined ? `|${w.joined}` : ''})(?= \\p{L})`, 'giu'), () => put({ same: [`${w.head} of`, `${w.head} a`, ...(w.joined ? [w.joined] : [])] }))
    : text.replace(rule(w), () => put(w));
  // A script that is already written the way it is said.
  for (const w of WEAK) if (!w.head && w.say !== '’n') text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w.say.replace('’', "['’]")}(?![\\p{L}\\p{N}’'])`, 'giu'), () => put(w));
  const want = heardAs(text), said = heardAs(heard);
  if (!want || !said) return false;
  return new RegExp(`^${want.replace(/zq(\d+)zq/g, (_, i) => any(marks[i]))}$`, 'u').test(said);
}

// ------------------------------------------------------------ the sound of one line
/** A take with the silence at its ends taken off (16-bit, 24 kHz), so people really do speak over each other. */
export function trimTake(pcm) {
  const step = 240, n = Math.floor(pcm.length / 2 / step), loud = [];
  for (let k = 0; k < n; k++) { let sum = 0; for (let i = 0; i < step; i++) sum += pcm.readInt16LE((k * step + i) * 2) ** 2; loud.push(Math.sqrt(sum / step)); }
  const least = Math.max(60, Math.max(0, ...loud) * 0.02), first = loud.findIndex(v => v > least), last = loud.findLastIndex(v => v > least);
  if (first < 0) return pcm;
  const from = Math.max(0, first - 3) * step * 2, to = Math.min(pcm.length, (last + 7) * step * 2);
  return to - from < 4800 ? pcm : pcm.subarray(from, to);
}
