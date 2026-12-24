// English verbs, for the games whose squares are sentences (sentences.ts). Pure. The teacher types the plain verb
// (“play tennis”); the forms are worked out here, and any sentence can be changed by hand.

/** base: [past, past participle]. What isn't here is regular. */
const IRREGULAR: Record<string, [string, string]> = Object.fromEntries(`be was been|beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|bite bit bitten|blow blew blown|break broke broken|bring brought brought|build built built|burn burnt burnt|buy bought bought|catch caught caught|choose chose chosen|come came come|cost cost cost|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt dreamt|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|fly flew flown|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got|give gave given|go went gone|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|know knew known|lay laid laid|lead led led|learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain|light lit lit|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shine shone shone|shoot shot shot|show showed shown|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|smell smelt smelt|speak spoke spoken|spell spelt spelt|spend spent spent|spill spilt spilt|stand stood stood|steal stole stolen|stick stuck stuck|sweep swept swept|swim swam swum|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|wake woke woken|wear wore worn|win won won|withdraw withdrew withdrawn|write wrote written|overtake overtook overtaken|oversleep overslept overslept|rewrite rewrote rewritten|upset upset upset|babysit babysat babysat`.split('|').map((l) => { const [b, p, d] = l.split(' '); return [b, [p, d]]; }));
/** The other right form, for listening: “learned” and “learnt”. */
export const OTHER_FORMS: Record<string, string> = { burnt: 'burned', dreamt: 'dreamed', learnt: 'learned', smelt: 'smelled', spelt: 'spelled', spilt: 'spilled' };
// The last letter is doubled: one short vowel, said strongly.
const DOUBLED = new Set('admit ban beg chat chop clap commit control cut dig drag drop drum fit forget get grab grin hit hop hug jog knit let log mop nap nod occur pat permit pin plan plug pop prefer put refer regret rob rub run set shop shut sit skip slip snap stop swim swap tap tip travel trip upset wag wet win wrap zip cancel label model quarrel begin babysit format hum jam jet kidnap map mug pet pot rap ram refit rip rot sip spin spit split star step stir strip tag tan top transfer trim tug vet'.split(' '));
const VOWEL = /[aeiou]/;

export function ingOf(v: string): string {
  if (v === 'be') return 'being';
  if (/ie$/.test(v)) return v.slice(0, -2) + 'ying';
  if (/(?:ee|oe|ye)$/.test(v)) return v + 'ing';
  if (/e$/.test(v)) return v.slice(0, -1) + 'ing';
  if (DOUBLED.has(v)) return v + v[v.length - 1] + 'ing';
  if (/c$/.test(v)) return v + 'king';
  return v + 'ing';
}
export function pastOf(v: string): [string, string] {
  const odd = IRREGULAR[v]; if (odd) return odd;
  const p = /e$/.test(v) ? v + 'd' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ied' : DOUBLED.has(v) ? v + v[v.length - 1] + 'ed' : /c$/.test(v) ? v + 'ked' : v + 'ed';
  return [p, p];
}
export function sOf(v: string): string {
  if (v === 'have') return 'has'; if (v === 'be') return 'is';
  if (/(?:s|x|z|ch|sh|o)$/.test(v)) return v + (/[^aeiou]z$/.test(v) || !/z$/.test(v) ? 'es' : 'zes');
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + 'ies';
  return v + 's';
}

// Who -------------------------------------------------------------------------------------------------

export type Who = { /** As it is written in a sentence. */ name: string; person: 'I' | 'you' | 'he' | 'she' | 'it' | 'we' | 'they'; /** A name, not a pronoun: “Yes, Mia does.” unless the teacher says (she) or (he). */ named: boolean; /** Singular verb. */ one: boolean };
const PRONOUNS: Record<string, Who['person']> = { i: 'I', you: 'you', he: 'he', she: 'she', it: 'it', we: 'we', they: 'they' };
const MANY = new Set('people children men women police twins parents friends grandparents kids teachers learners everybody’s'.split(' '));
const HER = /\b(?:mother|mum|sister|aunt|grandmother|grandma|gran|daughter|wife|girl|woman|queen|lady|niece|girlfriend)$/i, HIS = /\b(?:father|dad|brother|uncle|grandfather|grandpa|grandad|son|husband|boy|man|king|nephew|boyfriend)$/i;
const ANIMAL = /\b(?:dog|cat|bird|horse|fish|rabbit|cow|monkey|elephant|mouse|parrot|robot)$/i;
const POSSESSIVE = { I: 'my', you: 'your', he: 'his', she: 'her', it: 'its', we: 'our', they: 'their' } as const;
const SELF = { I: 'myself', you: 'yourself', he: 'himself', she: 'herself', it: 'itself', we: 'ourselves', they: 'themselves' } as const;
/** Whoever a side heading names. “Mia (she)” says which word stands for Mia; without it her name does. */
export function whoIs(heading: string, /** Things, not people: “it” when nothing says otherwise. */ things = false): Who {
  const told = /\s*\((he|she|it|they)\)\s*$/i.exec(heading), name = heading.replace(/\s*\([^)]*\)\s*$/, '').trim(), low = name.toLowerCase();
  if (PRONOUNS[low]) return { name: low === 'i' ? 'I' : low, person: PRONOUNS[low], named: false, one: ['he', 'she', 'it'].includes(low) };
  const last = low.split(/\s+/).pop() ?? '', withThe = /^(?:my|your|his|her|our|their|the|these|those|some|two|three|four|five|all)\s/.test(low);
  const many = /\s(?:and|&)\s/.test(low) || MANY.has(last) || (withThe && /[^s]s$/.test(last)) || /^(?:these|those|two|three|four|five|all|both)\s/.test(low);
  // “You and I” is we; “you and Leo” is you.
  if (/\band (?:i|me)$|^i and /.test(low)) return { name, person: 'we', named: false, one: false };
  if (/^you and |\band you$/.test(low)) return { name, person: 'you', named: false, one: false };
  if (many) return { name, person: 'they', named: false, one: false };
  const said = told?.[1].toLowerCase() as Who['person'] | undefined, thing = things || ANIMAL.test(low);
  return { name, person: said ?? (HER.test(low) ? 'she' : HIS.test(low) ? 'he' : thing ? 'it' : 'they'), named: !said && !HER.test(low) && !HIS.test(low) && !thing, one: true };
}
/** “brush your teeth” said about her: “brush her teeth”. */
export const forWho = (rest: string, w: Who) => rest.replace(/\byourself\b/g, SELF[w.person]).replace(/\byour\b/g, POSSESSIVE[w.person]);
export const beNow = (w: Who) => (w.person === 'I' && !w.named ? 'am' : w.one ? 'is' : 'are');
export const beThen = (w: Who) => (w.one || w.person === 'I' ? 'was' : 'were');
export const haveNow = (w: Who) => (w.one ? 'has' : 'have');
export const doNow = (w: Who) => (w.one ? 'does' : 'do');
/** A verb with what follows it: “have a shower” is have + a shower. */
export function verbOf(heading: string): { v: string; rest: string } {
  const words = heading.trim().replace(/^to\s+/i, '').split(/\s+/); let v = (words.shift() ?? '').toLowerCase();
  if (v === 'am' || v === 'is' || v === 'are') v = 'be';
  return { v, rest: words.join(' ') };
}
export const startsWithVowel = (w: string) => VOWEL.test(w[0] ?? '');
