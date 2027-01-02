// Numbers as people in Hong Kong say them: prices, times, quantities, phone numbers and buses. Each rule is ours and is
// checked against written-out cases (test/cantonese/numbers.test.mjs). Ways of saying them we aren't sure of are in TO_CHECK:
// they are never asked until somebody who speaks Cantonese has looked at them. No Firebase and no browser here.

const R = { 零: 'ling4', 一: 'jat1', 二: 'ji6', 三: 'saam1', 四: 'sei3', 五: 'ng5', 六: 'luk6', 七: 'cat1', 八: 'baat3', 九: 'gau2', 十: 'sap6', 百: 'baak3', 千: 'cin1', 廿: 'jaa6', 兩: 'loeng5', 半: 'bun3', 個: 'go3', 蚊: 'man1', 毫: 'hou4', 點: 'dim2', 字: 'zi6', 分: 'fan1', 鐘: 'zung1', 斤: 'gan1', 多: 'do1', 謝: 'ze6', 而: 'ji4', 家: 'gaa1' };
/** Words as pairs of a character and how it is read here, so that the two can never come apart. */
const say = (...parts) => parts.flatMap(p => (Array.isArray(p) ? p : [...p].map(c => [c, R[c] ?? ''])));
const D = '零一二三四五六七八九';
const made = pairs => ({ text: pairs.map(x => x[0]).join(''), jyutping: pairs.map(x => x[1]).filter(Boolean).join(' '), /** With the letters of a bus in it. */ shown: pairs.filter(x => x[1] || /[A-Z]/.test(x[0])).map(x => x[1] || x[0]).join(' ') });

/** A whole number in full, from 1 to 9999. 200 is 二百 and 2000 is 兩千. */
export function inFull(n) {
  if (n < 10) return say(D[n]);
  if (n < 20) return say('十', n % 10 ? D[n % 10] : '');
  if (n < 100) return say(D[Math.floor(n / 10)], '十', n % 10 ? D[n % 10] : '');
  const big = n >= 1000 ? 1000 : 100, top = Math.floor(n / big), rest = n % big, head = say(big === 1000 && top === 2 ? '兩' : D[top], big === 1000 ? '千' : '百');
  if (!rest) return head;
  // A place that is empty is said once as 零. 110 is 一百一十, with its 一.
  return [...head, ...(rest < big / 10 ? say('零') : []), ...(rest >= 10 && rest < 20 ? say('一') : []), ...inFull(rest)];
}
/** Before a measure word, 2 on its own is 兩. */
const many = n => (n === 2 ? say('兩') : inFull(n));
/** 21 to 29 with 廿, as most people say them. 20 is 廿 only before what is counted. */
const twenty = n => say('廿', n % 10 ? D[n % 10] : '');

/* ---- Ways to say each thing. Each gives { text, jyutping, shown, form }. ---- */
/** What is special about the way it is said, in the words of the figures. */
export const FORMS = {
  plain: 'numbers in full', two: '兩 for two', jaa: '廿 for twenty', half: '半 for a half', ten: '個 before ten cents', hou: '毫 for ten cents', zero: '零 in the middle', short: '百二, 千五: the end left out', zi: '個字 for five minutes', clock: '三點九: the number on the clock', min: 'minutes with 分', dou: 'figures one by one', letter: 'a letter at the end',
};
const way = (form, ...pairs) => ({ ...made(pairs.flat()), form });

/** cents: 2850 for $28.50. Only whole ten cents, which is what coins allow. */
export function priceWays(cents) {
  const n = Math.floor(cents / 100), t = (cents % 100) / 10, man = say('蚊');
  if (!n) return [way('hou', many(t), say('毫')), way('hou', many(t), say('毫', [['子', 'zi2']]))];
  if (t) {
    if (n >= 100) return [];
    const end = t === 5 ? say('個半') : say('個', D[t]), form = t === 5 ? 'half' : 'ten';
    return [...(n === 1 ? [] : [way(form, many(n), end)]), ...(n === 1 ? [way(form, end)] : []), ...(n > 20 && n < 30 ? [way('jaa', twenty(n), end)] : [])];
  }
  const zero = n > 100 && inFull(n).some(x => x[0] === '零'), out = [way(n === 2 ? 'two' : zero ? 'zero' : 'plain', many(n), man)];
  if (n >= 20 && n < 30) out.push(way('jaa', twenty(n), man));
  // 百二 is 120 and 千五 is 1500: the last word is left out, and so is the 一 in front.
  if (n > 100 && n < 200 && n % 10 === 0 && n > 110) out.push(way('short', say('百', D[(n - 100) / 10]), man));
  if (n > 1100 && n < 2000 && n % 100 === 0) out.push(way('short', say('千', D[(n - 1000) / 100]), man));
  return out;
}
/** h from 1 to 12, m from 0 to 59. */
export function timeWays(h, m) {
  const at = [...many(h), ...say('點')], k = m / 5;
  if (!m) return [way('plain', at), way('plain', at, say('鐘'))];
  if (m === 30) return [way('half', at, say('半'))];
  if (Number.isInteger(k)) return [way('zi', at, many(k), say('個字')), ...([3, 4, 7, 8, 9, 10, 11].includes(k) ? [way('clock', at, inFull(k))] : []), way('min', at, m < 10 ? say('零') : [], inFull(m), say('分'))];
  return [way('min', at, m < 10 ? say('零') : [], inFull(m), say('分'))];
}
/** Figures one by one, as in a phone number: 2 is always 二 here. A comma is a short stop. */
const oneByOne = digits => [...digits].map(c => (c === ' ' ? ['，', ''] : [D[c], R[D[c]]]));
export const phoneWays = digits => [way('dou', oneByOne(digits.length === 8 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits))];
/** One or two figures are a number, three are said one by one. */
export function busWays(route) {
  const [, digits, letter] = /^(\d{1,3})([A-Z]?)$/.exec(route), pairs = digits.length === 3 ? oneByOne(digits) : inFull(Number(digits));
  return [way(letter ? 'letter' : digits.length === 3 ? 'dou' : 'plain', pairs, letter ? [[letter, '']] : [])];
}
/** What is counted: its measure word and its name. */
export const THINGS = [
  { what: 'people', unit: [['位', 'wai2']] },
  { what: 'cups of milk tea', unit: [['杯', 'bui1'], ['奶', 'naai5'], ['茶', 'caa4']] },
  { what: 'bowls of rice', unit: [['碗', 'wun2'], ['飯', 'faan6']] },
  { what: 'tickets', unit: [['張', 'zoeng1'], ['飛', 'fei1']] },
  { what: 'buns', unit: [['個', 'go3'], ['包', 'baau1']] },
];
export const countWays = (n, unit) => [way(n === 2 ? 'two' : 'plain', many(n), unit), ...(n >= 20 && n < 30 ? [way('jaa', twenty(n), unit)] : [])];
/** Halves of an hour and of a catty: n is 0.5, 1, 1.5 and so on. */
export function hourWays(n) {
  const whole = Math.floor(n), half = n % 1;
  if (!whole) return [way('half', say('半個鐘'))];
  return [way(half ? 'half' : n === 2 ? 'two' : 'plain', whole === 1 && half ? [] : many(whole), half ? say('個半鐘') : say('個鐘'))];
}
export function weightWays(n) {
  const whole = Math.floor(n), half = n % 1;
  if (!whole) return [way('half', say('半斤'))];
  return [way(half ? 'half' : n === 2 ? 'two' : 'plain', whole === 1 && half ? [] : many(whole), say('斤'), half ? say('半') : [])];
}

/** Every character a number here can have. */
export const SAID = new Set([...Object.keys(R), '子', ...[...THINGS.map(t => t.unit)].flat().map(x => x[0])]);

/** Said too, we think, and never asked until a speaker of Cantonese has looked at them. */
export const TO_CHECK = [
  { means: '31', text: '卅一', jyutping: 'saa1 jat1', why: 'Many people say saa1 aa6 jat1. Which of the two is natural now?' },
  { means: '$21', text: '廿一蚊', jyutping: 'jaa6 aa6 jat1 man1', why: 'We say jaa6 jat1. Is the longer one more usual?' },
  { means: '$350', text: '三百五蚊', jyutping: 'saam1 baak3 ng5 man1', why: 'With 蚊 at the end, or only 三百五?' },
  { means: '$2,500', text: '兩千五蚊', jyutping: 'loeng5 cin1 ng5 man1', why: 'With 蚊 at the end, or only 兩千五?' },
  { means: '$200', text: '兩百蚊', jyutping: 'loeng5 baak3 man1', why: 'We say 二百蚊. Are both usual?' },
  { means: '$2,000', text: '二千蚊', jyutping: 'ji6 cin1 man1', why: 'We say 兩千蚊. Are both usual?' },
  { means: '$1,380', text: '千三八', jyutping: 'cin1 saam1 baat3', why: 'Does anybody say this for a price?' },
  { means: '$100.50', text: '一百個半', jyutping: 'jat1 baak3 go3 bun3', why: 'How is a price over $100 said with cents?' },
  { means: '3:10', text: '三點二', jyutping: 'saam1 dim2 ji6', why: 'We say 三點兩個字. Is the short one usual for 1, 2 and 5 too?' },
  { means: '3:15', text: '三點踏三', jyutping: 'saam1 dim2 daap6 saam1', why: '踏 daap6 or 搭 daap3?' },
  { means: '9188', text: '九一孖八', jyutping: 'gau2 jat1 maa1 baat3', why: 'Is 孖 for two the same still used in phone numbers?' },
  { means: '$1,500', text: '個半千', jyutping: 'go3 bun3 cin1', why: 'We say 千五蚊.' },
];

/* ---- A practice ------------------------------------------------------------------------------------------------- */
export const KINDS = ['price', 'time', 'count', 'phone', 'bus'];
export const KIND_WORDS = { price: 'Prices', time: 'Times', count: 'How many', phone: 'Phone numbers', bus: 'Buses' };
export const TOP = { price: 5, time: 4, count: 3, phone: 2, bus: 4 };
const whole = (random, from, to) => from + Math.floor(random() * (to - from + 1)), one = (random, list) => list[Math.floor(random() * list.length)];

/** One thing to hear: { kind, level, answer, unit?, text, jyutping, shown, form }. */
export function askOne(kind, level, random = Math.random) {
  const pick = (answer, ways, more = {}) => ({ kind, level, answer: String(answer), ...more, ...one(random, ways) });
  if (kind === 'price') {
    const cents = [() => whole(random, 1, 20) * 100, () => whole(random, 21, 99) * 100, () => (random() < 0.15 ? one(random, [1, 2, 5]) * 10 : whole(random, 1, 39) * 100 + one(random, [5, 5, 1, 2, 3, 4, 6, 7, 8, 9]) * 10), () => one(random, [() => whole(random, 2, 9) * 10 + 100, () => whole(random, 101, 109), () => whole(random, 110, 999)])() * 100, () => one(random, [() => whole(random, 2, 9) * 100 + 1000, () => whole(random, 10, 99) * 100, () => whole(random, 100, 999) * 10])() * 100][level - 1]();
    return pick(cents / 100, priceWays(cents));
  }
  if (kind === 'time') {
    const h = whole(random, 1, 12), m = [() => one(random, [0, 0, 30]), () => one(random, [5, 10, 15, 20, 25, 35, 40, 45, 50, 55]), () => one(random, [15, 20, 35, 40, 45, 50, 55]), () => whole(random, 1, 59)][level - 1](), all = timeWays(h, m);
    return pick(`${h}:${String(m).padStart(2, '0')}`, level === 2 ? all.filter(w => w.form === 'zi') : level === 3 ? all.filter(w => w.form === 'clock') : all);
  }
  if (kind === 'count') {
    if (level < 3) { const thing = one(random, THINGS), n = level === 1 ? whole(random, 1, 10) : whole(random, 11, 40); return pick(n, countWays(n, thing.unit), { unit: thing.what }); }
    const n = one(random, [0.5, 1.5, 1.5, 2.5, 3.5, 2, 3]); return random() < 0.6 ? pick(n, hourWays(n), { unit: 'hours' }) : pick(n, weightWays(n), { unit: 'catties' });
  }
  if (kind === 'phone') { const digits = Array.from({ length: level === 1 ? 4 : 8 }, (_, i) => (i || level === 1 ? whole(random, 0, 9) : one(random, [2, 3, 5, 6, 9]))).join(''); return pick(digits, phoneWays(digits)); }
  const three = () => { for (;;) { const n = String(whole(random, 101, 998)); if (!/^(.)\1\1$/.test(n)) return n; } }, letter = () => one(random, [...'ABCEKMPX']);
  const route = [() => String(whole(random, 1, 99)), () => whole(random, 1, 99) + letter(), three, () => three() + letter()][level - 1](); return pick(route, busWays(route));
}

/** What was typed, as the answer is kept, or '' when it is no such number. 3.15, 315 and 15:15 are all a quarter past three. */
export function readAnswer(kind, typed) {
  const t = String(typed ?? '').normalize('NFKC').trim().toUpperCase().replace(/\s+/g, '');
  if (kind === 'price' || kind === 'count') { const n = t.replace(/^(HK)?\$/, '').replace(/,(?=\d{3})/g, ''); return /^(\d{1,5}(\.\d{1,2})?|\.\d{1,2})$/.test(n) ? String(Number(n)) : ''; }
  if (kind === 'time') { const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(t) ?? /^(\d{1,2})()$/.exec(t), h = m && Number(m[1]), min = m && Number(m[2] || 0); return m && h < 24 && min < 60 ? `${h % 12 || 12}:${String(min).padStart(2, '0')}` : ''; }
  if (kind === 'phone') { const n = t.replace(/[-–]/g, ''); return /^\d{1,12}$/.test(n) ? n : ''; }
  return /^\d{1,3}[A-Z]?$/.test(t) ? t : '';
}
/** The answer as people write it. */
export const written = ({ kind, answer, unit }) => (kind === 'price' ? `$${Number(answer) >= 1000 ? Number(answer).toLocaleString('en-GB') : answer.includes('.') ? Number(answer).toFixed(2) : answer}` : kind === 'phone' && answer.length === 8 ? `${answer.slice(0, 4)} ${answer.slice(4)}` : kind === 'count' ? `${answer}${unit ? ` ${unit}` : ''}` : answer);

/** Three others to choose from: what is easily heard in its place comes first. */
export function nearOnes(q, random = Math.random) {
  const out = [], put = a => { const ok = readAnswer(q.kind, a); if (ok && ok !== q.answer && !out.includes(ok) && Number.parseFloat(ok) !== 0 || (q.kind === 'phone' && ok && ok !== q.answer && !out.includes(ok))) out.push(ok); };
  // 1 and 7 (jat1, cat1), 4 and 10, 6 and 9, 5 and 2 are taken for one another most.
  const LIKE = { 1: '7', 7: '1', 4: '3', 3: '4', 6: '9', 9: '6', 2: '5', 5: '2', 8: '9', 0: '6' }, swap = (s, i) => s.slice(0, i) + LIKE[s[i]] + s.slice(i + 1), a = q.answer;
  if (q.kind === 'time') {
    const [h, m] = a.split(':').map(Number), at = (x, y) => `${((x + 11) % 12) + 1}:${String((y + 60) % 60).padStart(2, '0')}`;
    // 三點三 is 3:15, and not 3:03 or 3:30.
    put(at(h, m % 5 || !m ? m + 30 : m / 5)); put(at(h + 1, m)); put(at(h, m + 5)); put(at(h, m + 30)); put(at(h + 2, m));
  } else if (q.kind === 'price' || q.kind === 'count') {
    const n = Number(a), half = n % 1;
    if (half) { put(String(Math.floor(n) * 10 + Math.round(half * 10))); put(String(Math.floor(n))); put(String(Math.floor(n) + 1 + half)); put(String(Math.round((n + 0.3) * 10) / 10)); }
    else { if (n >= 100 && n < 200 && n % 10 === 0) put(String(100 + (n - 100) / 10)); if (n >= 1000 && n % 100 === 0) put(String(Math.floor(n / 1000) * 1000 + (n % 1000) / 10)); if (n > 12 && n < 20) put(String((n - 10) * 10)); if (n >= 20 && n < 100 && n % 10 === 0) put(String(10 + n / 10)); }
    [...a].map((c, i) => [c, i]).filter(([c]) => LIKE[c] && !(c === '0')).reverse().forEach(([, i]) => put(swap(a, i))); for (const d of [10, 1, -1, 2]) if (n + d > 0) put(String(Math.round((n + d) * 10) / 10));
  } else {
    const places = [...a].flatMap((c, i) => (/\d/.test(c) ? [i] : [])).map(i => [random(), i]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    places.forEach(i => { if (!(i === 0 && LIKE[a[0]] === '0')) put(swap(a, i)); }); if (/[A-Z]$/.test(a)) for (const c of 'AEKXM') put(a.slice(0, -1) + c); else if (q.kind === 'bus') { for (const c of 'AX') put(a + c); put(String(Number(a) + 1)); }
  }
  return out.slice(0, 3);
}

/** What is kept: for each kind how far it has come and the last answers there, and for each way of saying it what went well. */
export const levelIn = (kept, kind) => Math.min(TOP[kind], Math.max(1, kept?.kinds?.[kind]?.level ?? 1));
/** Four of the last five were right: a wider range. Three of the last four were wrong: a narrower one. */
export function afterNumber(kept, q, right, now = Date.now()) {
  const kinds = { ...kept?.kinds }, was = kinds[q.kind] ?? { level: 1, last: [], seen: 0, right: 0 }, level = levelIn(kept, q.kind), forms = { ...kept?.forms }, f = forms[q.form] ?? { seen: 0, right: 0, last: [] };
  forms[q.form] = { seen: f.seen + 1, right: f.right + (right ? 1 : 0), last: [...f.last, right ? 1 : 0].slice(-8), at: now };
  let next = { level, last: q.level === level ? [...was.last, right ? 1 : 0].slice(-5) : was.last, seen: was.seen + 1, right: was.right + (right ? 1 : 0), at: now };
  const sum = next.last.reduce((a, b) => a + b, 0), lately = next.last.slice(-4);
  if (next.last.length === 5 && sum >= 4 && level < TOP[q.kind]) next = { ...next, level: level + 1, last: [] };
  else if (lately.length === 4 && lately.filter(x => !x).length >= 3 && level > 1) next = { ...next, level: level - 1, last: [] };
  kinds[q.kind] = next;
  return { kinds, forms };
}
/** The ways of saying a number that went wrong most of late, the hardest first. */
export const hardForms = kept => Object.entries(kept?.forms ?? {}).filter(([k, f]) => FORMS[k] && f.last.length >= 2 && f.last.filter(x => !x).length * 3 >= f.last.length && f.last.slice(-3).some(x => !x)).sort(([, a], [, b]) => b.last.filter(x => !x).length / b.last.length - a.last.filter(x => !x).length / a.last.length).map(([k, f]) => ({ form: k, words: FORMS[k], wrong: f.last.filter(x => !x).length, of: f.last.length }));
/** A practice: mostly what is being learned now, some of it easier, and the ways that went wrong more often. Never the same one twice. */
export function numbersPlan(kept, kinds = KINDS, many = 10, random = Math.random) {
  const out = [], hard = new Set(hardForms(kept).map(x => x.form));
  for (let i = 0; i < many; i++) {
    const kind = kinds[i % kinds.length], top = levelIn(kept, kind), level = top > 1 && random() < 0.25 ? whole(random, 1, top - 1) : top;
    let q = askOne(kind, level, random);
    for (let n = 0; n < 12 && (out.some(x => x.text === q.text || x.kind === kind && x.answer === q.answer) || (hard.size && i % 2 && n < 8 && !hard.has(q.form))); n++) q = askOne(kind, level, random);
    out.push(q);
  }
  return out;
}

/* ---- In words --------------------------------------------------------------------------------------------------- */
const RANGE = {
  price: ['up to $20', 'up to $99', 'with cents', 'up to $999', 'up to $9,999'], time: ['the hour and the half', 'in fives', 'by the number on the clock', 'to the minute'],
  count: ['up to 10', 'up to 40', 'with halves'], phone: ['four figures', 'all eight figures'], bus: ['one or two figures', 'with a letter', 'three figures', 'three figures with a letter'],
};
/** What is heard at this level, after the kind: “Prices, up to $20”. */
export const rangeWords = (kind, level) => RANGE[kind][Math.min(TOP[kind], Math.max(1, level)) - 1];
/** Why it is said like that, once the answer is there. Empty when the words say it all. */
export function noteFor({ kind, form, answer }) {
  if (kind === 'time') {
    const five = Number(answer.split(':')[1]) / 5;
    return form === 'zi' ? `zi6 is five minutes, so ${five === 1 ? 'one is five past' : `${five} of them are ${five * 5} minutes`}.` : form === 'clock' ? `The long hand points at ${five}, which is ${five * 5} minutes.` : form === 'half' ? 'bun3 is half past.' : '';
  }
  if (form === 'half') return kind === 'price' ? (Number(answer) < 2 ? 'go3 bun3 alone is $1.50. The one isn’t said.' : 'go3 bun3 at the end is 50 cents more.') : Number(answer) === 1.5 ? 'bun3 is a half. The one isn’t said.' : 'bun3 is a half.';
  if (form === 'ten') return Number(answer) < 2 ? 'go3 alone is one dollar, and the last figure is tens of cents.' : 'The figure after go3 is tens of cents.';
  if (form === 'hou') return 'hou4 is ten cents.';
  if (form === 'jaa') return 'jaa6 is a short way to say twenty.';
  if (form === 'short') return Number(answer) < 1000 ? 'baak3 and then one figure: one hundred and that many tens.' : 'cin1 and then one figure: one thousand and that many hundreds.';
  if (form === 'zero') return 'ling4 stands for the empty place in the middle.';
  return form === 'two' ? 'loeng5 is two when you count things.' : '';
}
