// A thing as somebody says it: “an apple”, “any grapes”, “some sugar”. For games and tasks where a teacher writes
// only the word and learners need the right a, an, some or any with it. British English, everyday words.

/** One you can count, more than one, or something you don't count. */
export type HowMany = 'one' | 'many' | 'mass';
export const HOW_MANY: readonly { value: HowMany; label: string }[] = [{ value: 'one', label: 'One (a, an)' }, { value: 'many', label: 'More than one (any, some)' }, { value: 'mass', label: 'Uncountable (any, some)' }];

const MASS = new Set(('advice bacon baggage beef beer bread broccoli butter cabbage cash cement cereal cheese chicken chocolate clothing coal coffee cola cotton cream electricity equipment flour food fruit fuel furniture garlic gas glue gold grass gum ham hair help homework honey ice information jam jewellery juice ketchup knowledge lamb leather lemonade lettuce litter luck luggage make-up marmalade mayonnaise meat medicine milk money mud music mustard news oil paint paper pasta peanut pepper petrol pizza plastic popcorn pork porridge rain rice rubbish salad salt sand sauce shampoo silver snow soap soup spaghetti spinach steel string sugar sunshine tape tea time toast toothpaste traffic water weather wheat wine wood wool work yoghurt').split(' '));
// Words that are one thing as well: a chicken in a farmyard, a pepper, a pizza, a lettuce. The teacher can say which.
for (const w of ['pepper', 'pizza', 'cabbage', 'lettuce', 'salad', 'gum', 'peanut', 'time', 'tape', 'glass']) MASS.delete(w);
const ONE_S = /(ss|us|is)$/, MANY = new Set(['people', 'children', 'men', 'women', 'feet', 'teeth', 'mice', 'geese', 'police']);
const ONE = new Set(['gas', 'lens', 'atlas', 'canvas', 'christmas', 'news']);
const VOWEL_LETTER = /^[aeiou]/i, SAID_WITH_A = /^(uni|use|usu|euro|ewe|one\b|once|ufo)/i, SAID_WITH_AN = /^(hour|honest|honour|heir|x-ray|mp3|sms)/i;

/** The word alone, without the a, an, some or any a teacher may have typed before it. */
export const nounOf = (text: string | undefined) => (text ?? '').trim().replace(/\s+/g, ' ').replace(/^(a|an|some|any|the)\s+(?=\S)/i, '');
/** Our best guess from the words; the teacher can change it. “a bar of chocolate” goes by “bar”. */
export function howMany(text: string | undefined): HowMany {
  const typed = (text ?? '').trim();
  if (/^(a|an)\s/i.test(typed)) return 'one';
  const head = nounOf(typed).toLocaleLowerCase().replace(/\s+(of|with|for|in)\s.*$/, ''), last = head.split(' ').pop() ?? '';
  if (MASS.has(head) || MASS.has(last)) return 'mass';
  if (MANY.has(last) || (/s$/.test(last) && !ONE_S.test(last) && !ONE.has(last))) return 'many';
  return /^(some|any)\s/i.test(typed) ? 'mass' : 'one';
}
export const anOrA = (noun: string) => ((VOWEL_LETTER.test(noun) && !SAID_WITH_A.test(noun)) || SAID_WITH_AN.test(noun) ? 'an' : 'a');
/** In a question: “an apple”, “any grapes”, “any sugar”. */
export const askedFor = (text: string, how: HowMany = howMany(text)) => { const noun = nounOf(text); return `${how === 'one' ? anOrA(noun) : 'any'} ${noun}`; };
/** Naming it: “It’s an apple.” “They’re grapes.” “It’s some sugar.” */
export const itIs = (text: string, how: HowMany = howMany(text)) => { const noun = nounOf(text); return how === 'one' ? `It’s ${anOrA(noun)} ${noun}.` : how === 'many' ? `They’re ${noun}.` : `It’s some ${noun}.`; };
/** The start of each word, for a hint: “a… p…” for “an apple”, “any s…” for sugar. */
export const firstLetters = (text: string) => nounOf(text).split(' ').map(w => (/^(of|with|for|in|and)$/i.test(w) ? w : `${w[0]}…`)).join(' ');
