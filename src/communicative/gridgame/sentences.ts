// The sentence of every square: the side heading and the top heading, put together by the pattern the teacher chose.
// Pure: the server's engine, the screen, the paper and the tests all read it. A sentence the teacher writes for a
// square replaces ours. Battleships and Secret picture share all of it.
import { beNow, beThen, doNow, forWho, haveNow, ingOf, pastOf, sOf, verbOf, whoIs, type Who } from './verbs';

export type GridForm = 'yes' | 'not' | 'ask';
export const GRID_TENSES = { present: 'Present simple', continuous: 'Present continuous', past: 'Past simple', pastContinuous: 'Past continuous', perfect: 'Present perfect', goingTo: 'Going to', will: 'Will', can: 'Can', should: 'Should', haveTo: 'Have to', used: 'Used to' } as const;
export type GridTense = keyof typeof GRID_TENSES;
export const GRID_PATTERNS = {
  verbs: { label: 'People and verbs', side: 'People', top: 'Verbs', eg: ['she', 'play tennis'] },
  compare: { label: 'Comparatives', side: 'Two things', top: 'Adjectives', eg: ['a plane / a train', 'fast'] },
  collocation: { label: 'Words that go together', side: 'First words', top: 'Second words', eg: ['make', 'a mistake'] },
  place: { label: 'Prepositions of place', side: 'Things', top: 'Places', eg: ['the cat', 'under the table'] },
  own: { label: 'Just the two headings', side: 'Side', top: 'Top', eg: ['A', '1'] },
} as const;
export type GridPattern = keyof typeof GRID_PATTERNS;
/** What a sentence is made from, read from the activity's settings (model.ts). */
export type GridWords = { side: string[]; top: string[]; pattern: GridPattern; tense: GridTense; form: GridForm; frame: string; own: Record<string, string>; not: string[]; /** Top heading first: “six L”. */ topFirst: boolean };

export const cellId = (r: number, c: number) => `${r}:${c}`;
export const cellAt = (id: string): [number, number] => { const [r, c] = id.split(':').map(Number); return [r, c]; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+([.,?!])/g, '$1').trim();
const NOT: Record<string, string> = { do: 'don’t', does: 'doesn’t', did: 'didn’t', is: 'isn’t', are: 'aren’t', was: 'wasn’t', were: 'weren’t', has: 'hasn’t', have: 'haven’t', will: 'won’t', can: 'can’t', should: 'shouldn’t' };
const notOf = (aux: string) => (aux === 'am' ? 'am not' : NOT[aux]);

/** The helping verb, and what comes after it: “has” + “lost her keys”. */
function parts(w: Who, heading: string, tense: GridTense): { aux: string; after: string; /** Without a helping verb, when it says yes. */ bare?: string } {
  const { v, rest } = verbOf(heading), more = forWho(rest, w), be = v === 'be', join = (x: string) => tidy(`${x} ${more}`);
  switch (tense) {
    case 'present': return be ? { aux: beNow(w), after: more } : { aux: doNow(w), after: join(v), bare: join(w.one ? sOf(v) : v) };
    case 'past': return be ? { aux: beThen(w), after: more } : { aux: 'did', after: join(v), bare: join(pastOf(v)[0]) };
    case 'continuous': return { aux: beNow(w), after: join(ingOf(v)) };
    case 'pastContinuous': return { aux: beThen(w), after: join(ingOf(v)) };
    case 'perfect': return { aux: haveNow(w), after: join(pastOf(v)[1]) };
    case 'goingTo': return { aux: beNow(w), after: join(`going to ${v}`) };
    case 'haveTo': return { aux: doNow(w), after: join(`have to ${v}`), bare: join(`${w.one ? 'has' : 'have'} to ${v}`) };
    case 'used': return { aux: 'did', after: join(`use to ${v}`), bare: join(`used to ${v}`) };
    default: return { aux: tense, after: join(v) };
  }
}
export function comparative(adjective: string): string {
  const a = adjective.trim().toLowerCase(), odd: Record<string, string> = { good: 'better', bad: 'worse', far: 'further', little: 'less', much: 'more', many: 'more', fun: 'more fun', ill: 'worse' };
  if (odd[a]) return odd[a];
  if (/\s/.test(a)) return `more ${a}`;
  const beats = (a.replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length;
  if (beats <= 1 && !['bored', 'tired', 'real', 'right', 'wrong', 'like'].includes(a)) return /e$/.test(a) ? a + 'r' : /[^aeiou][aeiou][bdgmnpt]$/.test(a) ? a + a[a.length - 1] + 'er' : a + 'er';
  if (beats === 2 && /[^aeiou]y$/.test(a)) return a.slice(0, -1) + 'ier';
  if (beats === 2 && ['quiet', 'narrow', 'clever', 'simple', 'gentle', 'shallow', 'little'].includes(a)) return /e$/.test(a) ? a + 'r' : a + 'er';
  return `more ${a}`;
}
/** “a plane / a train”: the two things of a side heading. */
export const twoThings = (heading: string): [string, string] => { const [a, b] = heading.split(/\s*(?:\/|\||;|\bthan\b)\s*/); return [(a ?? '').trim(), (b ?? '').trim()]; };
const GAP = /…|\.\.\.|_+/;
/** The two headings in the teacher's own words: “Can you … , please?”, or a gap for each, “the … of …”. */
const inFrame = (frame: string, a: string, b: string) => (!GAP.test(frame) ? `${a} ${b}` : GAP.test(frame.replace(GAP, '')) ? frame.replace(GAP, a).replace(GAP, b) : frame.replace(GAP, `${a} ${b}`));

const subjectOf = (g: GridWords, side: string): Who => (g.pattern === 'verbs' ? whoIs(side) : whoIs(g.pattern === 'compare' ? twoThings(side)[0] : side, true));

/** What is said for a square, by the pattern alone. */
export function madeSentence(g: GridWords, r: number, c: number): string {
  const side = (g.side[r] ?? '').trim(), top = (g.top[c] ?? '').trim();
  if (!side || !top) return '';
  if (g.pattern === 'own') return tidy(g.topFirst ? inFrame(g.frame, top, side) : inFrame(g.frame, side, top));
  if (g.pattern === 'collocation') return tidy(inFrame(g.frame, side, top));
  const end = g.form === 'ask' ? '?' : '.', w = subjectOf(g, side), subject = w.name;
  if (g.pattern === 'verbs') {
    const p = parts(w, top, g.tense);
    if (g.form === 'ask') return cap(tidy(`${p.aux} ${subject} ${p.after}`)) + end;
    if (g.form === 'not') return cap(tidy(`${subject} ${notOf(p.aux)} ${p.after}`)) + end;
    return cap(tidy(`${subject} ${p.bare ?? `${p.aux} ${p.after}`}`)) + end;
  }
  const be = beNow(w), after = g.pattern === 'compare' ? `${comparative(top)} than ${twoThings(side)[1]}` : top;
  return cap(tidy(g.form === 'ask' ? `${be} ${subject} ${after}` : `${subject} ${g.form === 'not' ? notOf(be) : be} ${after}`)) + end;
}
export const sentenceAt = (g: GridWords, r: number, c: number): string => g.own[cellId(r, c)]?.trim() || madeSentence(g, r, c);
export const goesTogether = (g: GridWords, r: number, c: number) => !g.not.includes(cellId(r, c));

/** Said by the other side: “Yes, she does.” for a hit, “No, she doesn’t.” for a miss. Null when the square isn't a question we made. */
export function shortAnswer(g: GridWords, r: number, c: number, yes: boolean): string | null {
  if (g.form !== 'ask' || !['verbs', 'compare', 'place'].includes(g.pattern) || g.own[cellId(r, c)]?.trim()) return null;
  const side = g.side[r] ?? '', w = subjectOf(g, side);
  // “Do you play…?” is answered “Yes, I do.”
  const back: Who = w.person === 'you' && !w.named ? { name: 'I', person: 'I', named: false, one: false } : w.person === 'I' ? { name: 'you', person: 'you', named: false, one: false } : w;
  const aux = g.pattern === 'verbs' ? parts(back, g.top[c] ?? '', g.tense).aux : beNow(back), who = w.named ? w.name : back.person === 'I' ? 'I' : back.person;
  if (yes) return `Yes, ${who} ${aux}.`;
  return aux === 'am' ? `No, ${who}’m not.` : `No, ${who} ${NOT[aux]}.`;
}
/** Every other right way to say it: full forms where we wrote a short one. Contractions are opened when listening (hear.ts). */
export function otherWays(g: GridWords, r: number, c: number): string[] {
  const main = sentenceAt(g, r, c), out: string[] = [];
  if (g.own[cellId(r, c)]?.trim()) return out;
  if (g.pattern === 'compare' && g.form !== 'ask') { const [a, b] = twoThings(g.side[r] ?? ''); if (a && b && g.form === 'yes') out.push(main.replace(/^A (?=\w)/, 'The ')); }
  if (g.pattern === 'verbs') {
    if (g.tense === 'perfect' && verbOf(g.top[c] ?? '').v === 'go') out.push(main.replace(/\bgone\b/, 'been'));
    if (verbOf(g.top[c] ?? '').v === 'get' && g.tense === 'perfect') out.push(main.replace(/\bgot\b/, 'gotten'));
    if (g.tense === 'used' && g.form !== 'yes') out.push(main.replace(/\buse to\b/, 'used to'));
  }
  return out.filter((x) => x !== main);
}

// Ready sets --------------------------------------------------------------------------------------------

export type GridSet = { id: string; group: string; name: string; words: Partial<GridWords> & Pick<GridWords, 'side' | 'top'> };
const L = (s: string) => s.split('|');
const PEOPLE = L('I|you|he|she|we|they|Mia (she)|my friends'), letters = (a: string, b: string) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (_, i) => String.fromCharCode(a.charCodeAt(0) + i));
const S = (id: string, group: string, name: string, side: string[], top: string[], more: Partial<GridWords> = {}): GridSet => ({ id, group, name, words: { side, top, pattern: 'verbs', ...more } });
const FREE = L('play tennis|cook dinner|go swimming|read books|watch films|study English|ride a bike|listen to music'), numbers = (a: number, n: number) => Array.from({ length: n }, (_, i) => String(a + i));
/** Battleships uses the first five to eight of each list. Secret picture uses them all: a big grid makes the best pictures. */
export const GRID_SETS: GridSet[] = [
  S('present', 'Verbs', 'Present simple: free time', PEOPLE, FREE, { tense: 'present' }),
  S('present-not', 'Verbs', 'Present simple: what people don’t do', PEOPLE, L('eat meat|drink coffee|get up early|like football|drive a car|speak French|do yoga|watch the news'), { tense: 'present', form: 'not' }),
  S('present-ask', 'Verbs', 'Present simple questions', L('you|he|she|they|Leo (he)|your parents|your sister|we'), FREE, { tense: 'present', form: 'ask' }),
  S('now', 'Verbs', 'Present continuous: happening now', PEOPLE, L('cook lunch|have a shower|make coffee|write an email|clean your room|sleep|wait for a bus|talk to a friend'), { tense: 'continuous' }),
  S('past', 'Verbs', 'Past simple: last weekend', PEOPLE, L('go to the beach|see a film|buy shoes|eat pizza|meet a friend|write a letter|stay at home|have a party'), { tense: 'past' }),
  S('past-ask', 'Verbs', 'Past simple questions', L('you|he|she|they|Leo (he)|your parents|your sister|we'), L('go out|sleep well|have breakfast|take a taxi|win the match|find your keys|call the doctor|do your homework'), { tense: 'past', form: 'ask' }),
  S('perfect', 'Verbs', 'Present perfect: experiences', PEOPLE, L('be to Italy|eat sushi|ride a horse|lose your phone|meet a famous person|see a tiger|fly a kite|swim in the sea'), { tense: 'perfect' }),
  S('going', 'Verbs', 'Going to: plans', PEOPLE, L('visit Rome|learn to drive|move house|buy a dog|start a new job|paint the kitchen|have a rest|get married'), { tense: 'goingTo' }),
  S('was-ing', 'Verbs', 'Past continuous: at eight o’clock', PEOPLE, L('have dinner|watch TV|drive home|do your homework|wash the dishes|run in the park|chat online|read'), { tense: 'pastContinuous' }),
  S('can', 'Verbs', 'Can: abilities', PEOPLE, L('swim|sing|play the piano|speak Spanish|cook|draw|ride a horse|dance'), { tense: 'can' }),
  S('have-to', 'Verbs', 'Have to: rules at work', PEOPLE, L('wear a uniform|start early|work at weekends|answer the phone|use a computer|travel|speak English|drive'), { tense: 'haveTo' }),
  S('compare', 'Adjectives', 'Comparatives: travel', L('a plane / a train|a bus / a taxi|a car / a bike|a boat / a ferry|the metro / the bus|a taxi / a tram|a train / a coach|walking / driving'), L('fast|cheap|comfortable|safe|noisy|exciting|slow|expensive'), { pattern: 'compare' }),
  S('compare-places', 'Adjectives', 'Comparatives: places', L('the city / the country|the beach / the pool|London / Rome|the park / the gym|the mountains / the sea|a café / a restaurant|the market / the shop|my street / your street'), L('quiet|busy|good|beautiful|dirty|big|interesting|healthy'), { pattern: 'compare' }),
  S('make-do', 'Words that go together', 'Make, do, have, take', PEOPLE, L('make a mistake|do the shopping|have a rest|take a photo|make a phone call|do your homework|have a shower|take a taxi'), { tense: 'past' }),
  S('meals', 'Words that go together', 'Food: what goes with what?', L('have|buy|order|make|eat|cook'), L('breakfast|a pizza|lunch|some soup|dinner|a sandwich|a coffee|a cup of tea'), { pattern: 'collocation', frame: 'Let’s … .', not: ['4:6', '4:7', '5:5', '5:6', '5:7'] }),
  S('verbs-nouns', 'Words that go together', 'Verbs and jobs at home', L('wash|clean|tidy|paint|move|look at'), L('the kitchen|the car|the bedroom|the windows|the desk|the bath|the garage|the toys'), { pattern: 'collocation', frame: 'Can you … , please?' }),
  S('strong', 'Words that go together', 'Quite, very, really, too', L('quite|very|really|so|too|a bit'), L('tired|hungry|late|cold|busy|thirsty|bored|happy'), { pattern: 'collocation', frame: 'I’m … .' }),
  S('place', 'Prepositions', 'Where things are', L('the cat|the keys|my phone|the books|the ball|your bag|the shoes|the umbrella'), L('on the table|under the bed|next to the door|in the box|behind the sofa|between the chairs|in front of the window|on the shelf'), { pattern: 'place' }),
  S('place-ask', 'Prepositions', 'Is it there? Questions', L('the cat|the keys|my phone|the books|the ball|your bag|the shoes|the umbrella'), L('on the table|under the bed|next to the door|in the box|behind the sofa|between the chairs|in front of the window|on the shelf'), { pattern: 'place', form: 'ask' }),
  S('a-m', 'Letters and numbers', 'Numbers 1 to 10, letters A to M', letters('A', 'M'), numbers(1, 10), { pattern: 'own', topFirst: true }),
  S('n-z', 'Letters and numbers', 'Numbers 1 to 10, letters N to Z', letters('N', 'Z'), numbers(1, 10), { pattern: 'own', topFirst: true }),
  S('mixed', 'Letters and numbers', 'Letters that are easy to mix up', L('A|E|I|Y|G|J|B|P|V|W|M|N|H'), numbers(1, 10), { pattern: 'own', topFirst: true }),
  S('teen', 'Letters and numbers', '13 or 30, 14 or 40', L('A|E|I|G|J|B|V|M|N|R'), L('13|30|14|40|15|50|16|60|18|80'), { pattern: 'own', topFirst: true }),
  S('big', 'Letters and numbers', 'Big numbers', L('A|E|I|G|J|B|V|M|N|R'), L('110|250|365|480|999|1,000|2,500|10,000|75,000|1,000,000'), { pattern: 'own', topFirst: true }),
  S('years', 'Letters and numbers', 'Years', L('A|E|I|G|J|B|V|M|N|R'), L('1066|1492|1805|1918|1966|1984|1999|2000|2008|2012'), { pattern: 'own', topFirst: true }),
  S('ordinals', 'Letters and numbers', 'Dates: months and ordinals', L('January|February|March|April|May|June|July|August|September|October'), L('1st|2nd|3rd|5th|8th|12th|13th|20th|22nd|25th'), { pattern: 'own', topFirst: true, frame: 'the … of …' }),
  S('times', 'Letters and numbers', 'Days and times', L('quarter past one|half past two|quarter to three|five past four|ten to five|twenty past six|half past seven|quarter to nine'), L('Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday'), { pattern: 'own', topFirst: true, frame: 'on … at …' }),
];

/** A ready set as an activity's cards, and the settings that go with it. */
export const setCards = (x: GridSet) => Array.from({ length: Math.max(x.words.side.length, x.words.top.length) }, (_, i) => ({ title: x.words.side[i] ?? '', match: x.words.top[i] ?? '' }));
export const setSettings = ({ words: w }: GridSet) => ({ gridPattern: w.pattern ?? 'verbs', gridTense: w.tense ?? 'present', gridForm: w.form ?? 'yes', gridFrame: w.frame ?? '', gridTopFirst: w.topFirst === true, gridNot: w.not ?? [], gridOwn: {} }) as const;
