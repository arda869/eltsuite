// The “first build” worksheet for SOW-010 (test/collab-word-ui.mjs and test/collab-word-check.ts):
// two pages, a reading, Exercise 1 with its instruction, and a vocabulary table that runs on to
// page two, where its heading row must repeat. Our own sample text.
const p = (text, attrs) => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), content: [{ type: 'text', text }] });
const h = (level, text) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] });
const cell = (text, head) => ({ type: head ? 'tableHeader' : 'tableCell', content: [p(text)] });
export const WORDS = [
  ['stall', 'a table where things are sold', 'She runs a fruit stall.'], ['bargain', 'something cheap and good', 'The coat was a bargain.'],
  ['crowded', 'full of people', 'The square is crowded on Saturdays.'], ['fresh', 'made or picked recently', 'The bread is fresh every morning.'],
  ['haggle', 'talk about a lower price', 'People haggle over old books.'], ['local', 'from the area near you', 'They sell local cheese.'],
  ['second-hand', 'owned by someone before', 'I bought a second-hand bike.'], ['stallholder', 'the person who runs a stall', 'The stallholder smiled.'],
  ['browse', 'look at things slowly', 'We browsed for an hour.'], ['handmade', 'made by a person, not a machine', 'Her cups are handmade.'],
  ['queue', 'a line of people waiting', 'There was a long queue for coffee.'], ['receipt', 'a paper that shows you paid', 'Keep the receipt.'],
  ['change', 'money you get back', 'He gave me the wrong change.'], ['seasonal', 'only at one time of year', 'Strawberries are seasonal.'],
  ['organic', 'grown without chemicals', 'The eggs are organic.'], ['wrap', 'cover something in paper', 'Can you wrap it, please?'],
  ['weigh', 'find out how heavy something is', 'She weighed the apples.'], ['cash', 'coins and notes', 'Some stalls only take cash.'],
];
export const INSTRUCTION = 'Match the words to their meanings. Then write one more example.';
export function worksheet(rows = WORDS.length) {
  const reading = 'Every Saturday the old square turns into a market. By eight o’clock the stallholders have put up their tables, and the first customers arrive with bags and baskets. Some come for fresh bread and local cheese; others come to browse, chat and find a bargain.';
  return { type: 'doc', content: [
    h(1, 'Weekend market'),
    p(reading), p(reading), p(reading),
    h(2, 'Exercise 1'),
    p(INSTRUCTION),
    { type: 'table', content: [
      { type: 'tableRow', content: [cell('Word', true), cell('Meaning', true), cell('Example', true)] },
      ...WORDS.slice(0, rows).map(([w, m, e]) => ({ type: 'tableRow', content: [cell(w), cell(m), cell(e)] })),
    ] },
    h(2, 'Exercise 2'),
    p('Write three sentences about a market near you.'),
  ] };
}
