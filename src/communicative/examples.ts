// What a new communicative activity starts with: a short example teachers can play straight away and type
// over, never empty cards. The board has its own (BOARD_EXAMPLE in ActivityEditor.tsx). Three kinds have none:
// spot the difference is its two pictures, a language maze opens its own maker, and a timer needs no prompt.
// Words a B1 learner knows; the number of cards is the kind's own (newCommunicativeActivity).
import type { JSONContent } from '@tiptap/react';
import { GRID_SETS, setCards, setSettings } from './gridgame/sentences';

type Card = { title: string; text?: string } & Record<string, unknown>;
const words = (...list: string[]): Card[] => list.map((title) => ({ title }));
const pairs = (...list: [string, string][]): Card[] => list.map(([title, match]) => ({ title, match }));

/** Four cards for each family: the family's name, which only the teacher sees, then its four things. */
const families = (...list: [string, string, string, string, string][]): Card[] => list.flatMap(([match, ...cards]) => cards.map((title) => ({ title, match })));

/** Go fish has a few to choose from in its settings; a new one starts with the first. All have our own pictures. */
export const FISH_EXAMPLES: { id: string; name: string; cards: Card[] }[] = [
  { id: 'food', name: 'Food and drink', cards: families(
    ['Fruit', 'orange', 'lemon', 'grapes', 'pears'], ['Snacks', 'sandwich', 'nuts', 'chocolate', 'crisps'], ['Vegetables', 'onion', 'carrots', 'mushrooms', 'potatoes'], ['Drinks', 'water', 'milk', 'coffee', 'juice'], ['For breakfast toast', 'toast', 'butter', 'jam', 'honey']) },
  { id: 'clothes', name: 'Clothes', cards: families(
    ['For cold days', 'coat', 'scarf', 'jumper', 'gloves'], ['For hot days', 'hat', 'sunglasses', 'shorts', 'sandals'], ['For a party', 'dress', 'shirt', 'tie', 'belt'], ['For every day', 'T-shirt', 'trousers', 'socks', 'trainers']) },
  { id: 'classroom', name: 'Classroom things', cards: families(
    ['In a pencil case', 'pen', 'pencil', 'rubber', 'ruler'], ['For making things', 'scissors', 'glue', 'paper', 'coloured pencils'], ['For work', 'book', 'notebook', 'laptop', 'calculator'], ['In the room', 'board', 'clock', 'desk', 'chair']) },
  { id: 'house', name: 'In the house', cards: families(
    ['Kitchen', 'cooker', 'fridge', 'kettle', 'sink'], ['Bathroom', 'mirror', 'shower', 'toothbrush', 'towel'], ['Bedroom', 'bed', 'lamp', 'pillow', 'wardrobe'], ['Living room', 'bookcase', 'carpet', 'sofa', 'television'], ['Garden', 'bench', 'flowers', 'gate', 'tree']) },
  { id: 'animals', name: 'Animals', cards: families(
    ['Pets', 'cat', 'dog', 'rabbit', 'parrot'], ['On a farm', 'cow', 'pig', 'sheep', 'hen'], ['In hot places', 'lion', 'elephant', 'monkey', 'snake'], ['In the sea', 'fish', 'whale', 'crab', 'octopus'], ['In the garden', 'bee', 'butterfly', 'snail', 'spider']) },
];

/** Battleships and Secret picture start with one of the ready sets their settings offer. */
const gridExample = (id: string) => { const set = GRID_SETS.find((x) => x.id === id)!; return { cards: setCards(set) as Card[], settings: setSettings(set) }; };

const EXAMPLES: Record<string, { cards: Card[]; settings?: Record<string, unknown> }> = {
  bingo: { cards: words('airport', 'beach', 'bridge', 'castle', 'cinema', 'farm', 'forest', 'garden', 'hospital', 'island', 'library', 'market', 'museum', 'park', 'restaurant', 'river', 'station', 'theatre') },
  dominoes: { cards: pairs(['hot', 'cold'], ['early', 'late'], ['noisy', 'quiet']) },
  memory: { cards: pairs(['go', 'went'], ['see', 'saw'], ['buy', 'bought']) },
  strips: { cards: words('We arrived at the station at eight o’clock.', 'Our train was late, so we had a coffee.', 'When we came back, the train was leaving.') },
  // One card, the same for everyone, until the teacher adds a version.
  cue: { cards: [{ title: 'A good trip', cardType: 'opinion', text: 'Tell your partner about a trip you enjoyed. Say where you went, who with and why you liked it.', useful: 'I went to…\nThe best thing was…' }] },
  // Two cards with different facts: each learner has what the other needs.
  cuePair: { cards: [
    { title: 'The film', cardType: 'information', text: 'You know when the film starts: 7.30. Find out where it is and how much a ticket costs.', useful: 'Where…?\nHow much…?' },
    { title: 'The cinema', cardType: 'information', text: 'You know the place: the Star, next to the station. A ticket costs £8. Find out when the film starts.', useful: 'What time…?\nWhen does it…?' },
  ] },
  survey: { cards: [
    { title: 'How do you get to class?', options: ['I walk', 'By bus', 'By car', 'By bike'] },
    { title: 'How often do you cook?', options: ['Every day', 'Sometimes', 'Never'] },
    { title: 'When do you like to study?', options: ['In the morning', 'In the afternoon', 'In the evening'] },
  ] },
  findSomeone: { cards: [
    { title: 'has been to another country.', question: 'Have you ever been to another country?', followUp: 'Where did you go?' },
    { title: 'got up before seven today.', question: 'Did you get up before seven today?', followUp: 'Why did you get up early?' },
    { title: 'can play an instrument.', question: 'Can you play an instrument?', followUp: 'What do you play?' },
    { title: 'has a pet.', question: 'Do you have a pet?', followUp: 'What’s its name?' },
    { title: 'cooked last weekend.', question: 'Did you cook last weekend?', followUp: 'What did you make?' },
    { title: 'is going out this evening.', question: 'Are you going out this evening?', followUp: 'Where are you going?' },
  ] },
  ranking: { cards: words('Good friends', 'Free time', 'An interesting job', 'Good health') },
  opinion: { cards: words('It’s better to live in a city than in a village.') },
  taboo: { cards: [
    { title: 'beach', taboo: ['sea', 'sand', 'sun'] },
    { title: 'breakfast', taboo: ['eat', 'morning', 'first'] },
    { title: 'doctor', taboo: ['ill', 'hospital', 'medicine'] },
  ] },
  guessChart: { cards: words('the name of a food you don’t like', 'a place you want to visit', 'the last film you saw', 'something you do every Sunday', 'the name of a good friend', 'something you’re good at') },
  logicGrid: { cards: words('Ana doesn’t like hot drinks.', 'Ben never drinks tea.', 'Carla doesn’t have the coffee.'), settings: { logicRows: ['Ana', 'Ben', 'Carla'], logicColumns: ['Tea', 'Coffee', 'Juice'], logicSolution: [2, 1, 0] } },
  formFill: { cards: [
    { title: 'First name', fieldKind: 'short' }, { title: 'Date of birth', fieldKind: 'date' },
    { title: 'How did you hear about the course?', fieldKind: 'choice', options: ['From a friend', 'On the internet', 'At school'] }, { title: 'Why do you want to learn English?', fieldKind: 'long' },
  ] },
  passWrite: { cards: words('The door was open when we arrived.') },
  tiles: { cards: pairs(['go', 'went'], ['see', 'saw'], ['buy', 'bought'], ['take', 'took'], ['come', 'came'], ['eat', 'ate'], ['write', 'wrote'], ['give', 'gave'], ['find', 'found'], ['make', 'made'], ['drive', 'drove'], ['speak', 'spoke']) },
  snap: { cards: [{ title: 'big', options: ['large'] }, { title: 'happy', options: ['glad'] }, { title: 'start', options: ['begin'] }, { title: 'quick', options: ['fast'] }] },
  goFish: { cards: FISH_EXAMPLES[0].cards },
  ships: gridExample('present'), secretPicture: gridExample('a-m'),
  // The first and last spaces are Start and Finish.
  counters: { cards: words('', 'always', 'usually', 'often', 'sometimes', 'never', 'every day', 'at the weekend', 'once a week', 'in the evening', 'on Mondays', '') },
  sealedBids: { cards: [
    { title: 'I have lived here for five years.', verdict: 'correct' },
    { title: 'She don’t like coffee.', verdict: 'incorrect', correction: 'She doesn’t like coffee.', note: 'Use “doesn’t” with he, she and it.' },
    { title: 'We went to the beach yesterday.', verdict: 'correct' },
    { title: 'He is more tall than me.', verdict: 'incorrect', correction: 'He is taller than me.', note: 'Short adjectives take -er.' },
    { title: 'There are a lot of people here.', verdict: 'correct' },
    { title: 'I am agree with you.', verdict: 'incorrect', correction: 'I agree with you.', note: '“Agree” is a verb, so it doesn’t need “am”.' },
  ] },
  compareAccounts: { cards: words('Where were you last Saturday?', 'What time did you get there?', 'Who was with you?', 'What did you do after that?') },
  findPartner: { cards: pairs(['If it rains,', 'we’ll stay at home.'], ['When I was young,', 'I lived in a small village.'], ['I’m tired because', 'I didn’t sleep well.'], ['As soon as I get home,', 'I’ll call you.']) },
  caseConference: { cards: [
    { title: 'Evidence', cardType: 'evidence', text: 'The town has money for one new thing: a park, a library or a car park.' },
    { title: 'Parent', cardType: 'role', text: 'Your children have nowhere to play.' },
    { title: 'Student', cardType: 'role', text: 'You need a quiet place to study.' },
    { title: 'Shop owner', cardType: 'role', text: 'Your customers can’t park near your shop.' },
  ] },
  backToBoard: { cards: words('birthday', 'kitchen', 'passport', 'weather', 'homework', 'umbrella', 'neighbour', 'holiday') },
  pairedCrossword: { cards: [
    { title: 'airport', clue: 'Planes leave from here.' }, { title: 'kitchen', clue: 'You cook in this room.' }, { title: 'ticket', clue: 'You need one to get on a train.' },
    { title: 'winter', clue: 'The coldest part of the year.' }, { title: 'doctor', clue: 'You see this person when you’re ill.' }, { title: 'river', clue: 'Water that goes to the sea.' },
  ] },
  hangman: { cards: [
    { title: 'airport', clue: 'Planes leave from here.' }, { title: 'weekend', clue: 'Saturday and Sunday.' }, { title: 'library', clue: 'You can borrow books here.' },
    { title: 'umbrella', clue: 'You need it when it rains.' }, { title: 'breakfast', clue: 'The first meal of the day.' },
  ] },
};

/** The new activity with its example in it: the same cards, with their own ids, filled in. */
/** How many cards the example of a kind has. */
export const exampleCount = (kind: string) => EXAMPLES[kind]?.cards.length ?? 0;
export function withExample<T extends { attrs: Record<string, unknown> & { settings: Record<string, unknown> }; content: unknown[] }>(kind: string, node: T): T {
  const example = Object.hasOwn(EXAMPLES, kind) ? EXAMPLES[kind] : null;
  if (!example) return node;
  const content = (node.content as JSONContent[]).map((card, n) => {
    const { text, ...attrs } = example.cards[n] ?? { title: '' };
    const says = text ?? attrs.title;
    if (!says) return card;
    return { ...card, attrs: { ...card.attrs, ...attrs }, content: [{ type: 'paragraph', content: [{ type: 'text', text: says }] }] };
  });
  return { ...node, attrs: { ...node.attrs, settings: { ...node.attrs.settings, ...example.settings } }, content };
}
