// Whether what was heard in a new recording is what it was asked to say. The listener is another machine: it writes
// numbers as figures, spells one way or the other, and can't tell “read” from “red”. None of that is a mistake.
import { distance, waysToSay } from './say-text.js';

// Words that sound the same: a listener may write any of them.
const SAME = `a uh ah|air heir|aisle isle ill|allowed aloud|are r our|ate eight|b be bee|bare bear|base bass|bean been|berry bury|blew blue|board bored|brake break|bread bred|buy by bye bi|c sea see|cell sell|cent scent sent|cereal serial|check cheque|chews choose|coarse course|cue queue q|days daze|dear deer|dew due do|die dye|draft draught|eye i aye|fair fare|feat feet|fir fur|flea flee|flew flu flue|flour flower|for four fore|g gee|gait gate|grate great|groan grown|guessed guest|hair hare|hall haul|heal heel he'll|hear here|heard herd|hi high|him hymn|higher hire|hole whole|hour our|idle idol|in inn|jeans genes|k okay ok|key quay|knead need|knew new nu|knight night nite|knot not|know no|knows nose|l el ell|lead led|leak leek|lessen lesson|loan lone|made maid|mail male|main mane|maize maze|meat meet mete|medal meddle|missed mist|moan mown|morning mourning|muscle mussel|none nun|o oh owe|one won|or oar ore|p pea pee|pail pale|pain pane|pair pear pare|passed past|patience patients|pause paws pours|peace piece|peak peek pique|pedal peddle|peer pier|plain plane|pole poll|pray prey|principal principle|profit prophet|rain reign rein|raise rays|rap wrap|read reed|read red|real reel|right write rite wright|ring wring|road rode rowed|role roll|root route|rose rows|sail sale|sauce source|saw sore soar|scene seen|seam seem|sew so sow|shake sheik|side sighed|sight site cite|slay sleigh|sole soul|some sum|son sun|stair stare|stake steak|stationary stationery|steal steel|storey story|straight strait|suite sweet|t tea tee|tail tale|their there they're|threw through|throne thrown|tide tied|to two too|toe tow|u you ewe|urn earn|vain vein vane|vary very|wail whale|waist waste|wait weight|war wore|ware wear where|warn worn|watt what|way weigh whey|weak week|weather whether|we'd weed|we'll wheel|which witch|whine wine|who's whose|wood would|y why|yoke yolk|your you're yore|yule you'll|weir we're|mum mom|clothes close|caught court|father farther|aunt ant|psst pst|hmm hm mm mmm|um umm erm|er uh`
  .split('|').map(l => l.split(' '));
const SOUND = new Map();
for (const list of SAME) { const at = new Set(list.flatMap(w => [w, ...(SOUND.get(w) ?? [])])); for (const w of at) SOUND.set(w, new Set([...(SOUND.get(w) ?? []), ...at])); }
const alike = (a, b) => a === b || !!SOUND.get(a)?.has(b);

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const under = n => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '') : ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + under(n % 100) : ''));
function inWords(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return String(n).split('').map(d => ONES[d] ?? d).join(' ');
  if (n < 1000) return under(n);
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= size) return `${inWords(Math.floor(n / size))} ${name}${n % size ? ' ' + inWords(n % size) : ''}`;
}
const year = n => (n >= 1100 && n < 2100 && n % 1000 >= 10 ? under(Math.floor(n / 100)) + (n % 100 === 0 ? ' hundred' : n % 100 < 10 ? ' oh ' + ONES[n % 100] : ' ' + under(n % 100)) : '');
const ORDER = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const ordinal = n => inWords(n).replace(/\w+$/, w => ORDER[w] ?? (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
const MONEY = { '£': 'pounds', $: 'dollars', '€': 'euros' };
/** Figures as they are said. `as`: 0 a plain number, 1 a year. */
function numbers(s, as) {
  const whole = d => { const n = Number(d.replace(/,/g, '')); return (as === 1 && /^\d{4}$/.test(d) && year(n)) || inWords(n); };
  return s.replace(/([£$€])\s?(\d[\d,]*)(?:\.(\d\d))?/g, (_, c, n, p) => `${n}${p && +p ? ` ${n === '1' ? MONEY[c].slice(0, -1) : MONEY[c]} ${+p}` : ` ${n === '1' ? MONEY[c].slice(0, -1) : MONEY[c]}`} `)
    .replace(/\b(\d{1,2})[:.](\d\d)(?!\d)\s*(?=[ap]\.?m\b|o’clock|\b)/g, (_, h, m) => (m === '00' ? h : +m < 10 ? `${h} oh ${+m}` : `${h} ${+m}`))
    .replace(/(\d+)(?:st|nd|rd|th)\b/g, (_, n) => ` ${ordinal(Number(n))} `).replace(/(\d)\.(\d+)/g, (_, a, b) => `${a} point ${b.split('').map(d => ONES[d]).join(' ')}`)
    .replace(/%/g, ' percent ').replace(/\d[\d,]*\d|\d/g, d => ` ${whole(d)} `);
}
const SHORT = [[/\bwon't\b/g, 'will not'], [/\bcan't\b|\bcannot\b/g, 'can not'], [/\bshan't\b/g, 'shall not'], [/n't\b/g, ' not'], [/\b(i)'m\b/g, '$1 am'], [/'re\b/g, ' are'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have'], [/\b(it|that|what|who|where|when|how|there|here|he|she|let)'s\b/g, '$1 s'], [/\b(it|that|what|who|where|when|how|there|here|he|she) (?:is|has)\b/g, '$1 s'], [/\blet us\b/g, 'let s'], [/\b(\w+)'d\b/g, '$1 d'], [/\b(i|you|he|she|it|we|they) (?:would|had)\b/g, '$1 d'], [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\bgotta\b/g, 'got to'], [/\bper cent\b/g, 'percent'], [/\bpercent\b/g, 'percent'], [/\bmr\b/g, 'mister'], [/\bmrs\b/g, 'missus'], [/\bdr\b/g, 'doctor'], [/\betc\b/g, 'et cetera'], [/\bok\b/g, 'okay'], [/\ball right\b/g, 'alright']];
// British and American spellings made one.
const spell = w => w.replace(/^(gr)a(y\w*)$/, '$1e$2').replace(/(\w{2})our(s|ed|ing|ite|ful|able|less)?$/, '$1or$2').replace(/is(e|ed|es|ing|ation|ations|er|ers)$/, 'iz$1').replace(/ys(e|ed|es|ing)$/, 'yz$1').replace(/^(cent|theat|met|lit|fib|\w+met|\w+lit)re(s?)$/, '$1er$2').replace(/ll(ed|ing|er|ers)$/, 'l$1').replace(/ogue(s?)$/, 'og$1').replace(/^programme(s?)$/, 'program$1').replace(/^tyre(s?)$/, 'tire$1').replace(/^kerb/, 'curb').replace(/^(defen|offen|licen|practi)[cs]e/, '$1se').replace(/^pyjama/, 'pajama').replace(/^alumin(?:i)?um$/, 'aluminum').replace(/^jewell?ery$/, 'jewelry').replace(/^dialed$/, 'dialed');
function tokens(text, as) {
  let s = text.normalize('NFKC').toLowerCase().replace(/[‘’`´]/g, "'").replace(/&/g, ' and ');
  s = numbers(s, as);
  for (const [from, to] of SHORT) s = s.replace(from, to);
  return (s.normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? []).map(spell);
}
const NUMBER = new Set([...ONES, ...TENS.filter(Boolean), 'hundred', 'thousand', 'million']);
/** “two hundred and five” is “two hundred five”. */
const noAnd = list => list.filter((w, i) => w !== 'and' || !(NUMBER.has(list[i - 1]) && NUMBER.has(list[i + 1])));
// One long word may be a letter or two out: names and rare words have no agreed spelling. A short one may not: “ship”.
const near = (a, b) => alike(a, b) || (a.length >= 7 && b.length >= 6 && distance(a, b) <= (a.length >= 10 ? 2 : 1));
/** The same words, however they are divided: “ice cream”, “icecream”; “every day”, “everyday”. */
function match(want, got) {
  if (!want.length || !got.length) return false;
  if (want.length === got.length && want.every((w, i) => near(w, got[i]))) return true;
  if (want.join('') === got.join('')) return true;
  const go = (i, j) => { // word by word, where one side may write two words as one
    for (; i < want.length && j < got.length && near(want[i], got[j]); i++, j++);
    if (i === want.length && j === got.length) return true;
    for (const [a, b] of [[2, 1], [1, 2], [3, 1], [1, 3], [2, 2]]) if (i + a <= want.length && j + b <= got.length && want.slice(i, i + a).join('') === got.slice(j, j + b).join('') && go(i + a, j + b)) return true;
    return false;
  };
  return go(0, 0);
}

/** heard: what a listener wrote. item: what was asked for (say-text.js). */
export function heardRight(item, heard) {
  if (typeof heard !== 'string' || !heard.trim()) return false;
  const said = heard.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
  // The other half of a pair is never the right word, however near it is.
  if (item.against?.some(w => w === said && !alike(w, item.text.toLowerCase()))) return false;
  const ways = item.way !== undefined ? waysToSay(item.text) : null;
  if (ways) {
    if (ways[item.way].heard?.includes(said)) return true;
    if (ways.some((w, i) => i !== item.way && w.heard?.includes(said))) return false;
  }
  const lists = [0, 1].flatMap(as => [tokens(heard, as)]).map(noAnd);
  return [0, 1].some(as => { const want = noAnd(tokens(item.text, as)); return lists.some(got => match(want, got)); });
}
