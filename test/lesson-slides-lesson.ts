import type { JSONContent } from '@tiptap/react';
import { communicativeFixture } from './communicative-fixtures';

// A whole lesson to show at the front of a room: a picture, a text with questions, a table, a recording, language
// with its marks, cue cards, a board and a task in two versions. For test/lesson-slides.test.mjs and lesson-slides-ui.mjs.
type Marks = JSONContent['marks'];
const t = (text: string, marks?: Marks): JSONContent => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const p = (...bits: (string | JSONContent)[]): JSONContent => ({ type: 'paragraph', content: bits.filter(Boolean).map((x) => (typeof x === 'string' ? t(x) : x)) });
const gap = (id: string, ...answers: string[]): JSONContent => ({ type: 'gap', attrs: { id, answers, answer: answers[0] } });
const pick = (id: string, options: string[], right: number, display = 'radio'): JSONContent => ({ type: 'choice', attrs: { id, options, correct: [right], display } });
const strong = (text: string, l = 'strong') => t(text, [{ type: 'sstress', attrs: { l, s: 'dot' } }]);
const tuned = (text: string, tune: string) => t(text, [{ type: 'inton', attrs: { t: tune, s: 'arrow' } }]);
const named = (text: string, name: string, tone = 'accent') => t(text, [{ type: 'glabel', attrs: { text: name, shape: 'circle', tone, at: 'above' } }]);
const row = (kind: string, cells: (string | JSONContent)[]): JSONContent => ({ type: 'tableRow', content: cells.map((c) => ({ type: kind, content: [p(c)] })) });

const stall = (x: number, a: string, b: string, lamp: string) => `<g transform="translate(${x} 0)"><rect x="8" y="300" width="184" height="120" fill="#5b4a3f"/><rect x="0" y="286" width="200" height="22" rx="4" fill="#7a6353"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${i * 40} 190h40l8 44a20 14 0 0 1-40 0z" transform="translate(-4 0)" fill="${i % 2 ? a : b}"/>`).join('')}<path d="M12 234v56M188 234v56" stroke="#4a3c33" stroke-width="6"/><circle cx="100" cy="258" r="11" fill="${lamp}"/><circle cx="100" cy="258" r="30" fill="${lamp}" opacity=".22"/>${[30, 62, 94, 126, 158].map((c, i) => `<circle cx="${c}" cy="${276 - (i % 2) * 4}" r="13" fill="${i % 2 ? '#e0a546' : '#c9603f'}"/>`).join('')}</g>`;
/** A market at night. */
export const marketPicture = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#23304a"/><stop offset="1" stop-color="#5a5674"/></linearGradient></defs><rect width="900" height="600" fill="url(#s)"/><circle cx="742" cy="96" r="42" fill="#f4e6c3"/><path d="M0 250h90v-60h70v90h80v-120h90v110h110v-70h80v90h90v-130h100v100h80v-50h110v390H0z" fill="#1b2438" opacity=".75"/>${[[40, 220], [190, 210], [275, 190], [470, 230], [660, 175], [690, 215], [830, 240]].map(([x, y]) => `<rect x="${x}" y="${y}" width="14" height="18" fill="#f0c877" opacity=".8"/>`).join('')}<path d="M0 140C200 210 300 90 460 150S720 210 900 120" fill="none" stroke="#e9d9b4" stroke-width="2"/>${[70, 170, 280, 390, 500, 610, 720, 830].map((x, i) => `<circle cx="${x}" cy="${[166, 171, 141, 137, 164, 186, 178, 148][i]}" r="8" fill="#ffd988"/>`).join('')}<rect y="410" width="900" height="190" fill="#3a3340"/>${stall(60, '#c9603f', '#f3e4cd', '#ffd988')}${stall(350, '#3f7f7a', '#f3e4cd', '#ffd988')}${stall(640, '#d59a3a', '#f3e4cd', '#ffd988')}${[[150, 1], [300, .95], [420, 1.05], [585, .92], [760, 1.02]].map(([x, k], i) => `<g transform="translate(${x} 540) scale(${k})"><path d="M-26 40q0-74 26-74t26 74z" fill="${['#8b5b45', '#46617d', '#6a7d5a', '#a0563f', '#55506e'][i]}"/><circle cy="-52" r="19" fill="${['#e2b48f', '#8a5a3c', '#d7a27a', '#6e4630', '#efc9a4'][i]}"/><path d="M-19-55a19 19 0 0 1 38 0q-19-12-38 0z" fill="#2a2024"/></g>`).join('')}</svg>`);

const board = () => {
  const b = communicativeFixture('board'), first = b.content!;
  const say = ['What do you usually buy at a market?', 'Describe the last meal you ate outside.', 'Which is better: a market or a supermarket?', 'Talk about a food you didn’t like as a child.', 'What have you never eaten but would like to try?', 'How do people pay at markets in your country?', '', 'What’s the best time of day to go shopping?', 'Talk about something you’ve had for years.', 'Have you ever sold anything? What was it?', 'Describe a street you know well.', 'Which shop near you has changed the most?', 'What do you cook when friends come?', '', 'Is it rude to ask for a lower price?', 'Talk about a noise you can’t stand.', 'What would you sell at a night market?', 'How long have you lived in your town?', 'Who is the best cook you know?', 'What will you eat tonight?'];
  b.attrs!.settings = { ...b.attrs!.settings, boardStyle: 'snake' };
  b.content = Array.from({ length: 20 }, (_, i) => ({ ...structuredClone(first[i % first.length]), attrs: { ...first[i % first.length].attrs, activityItemId: 'sq' + i, special: i === 0 ? 'start' : i === 19 ? 'finish' : i === 6 ? 'miss' : i === 13 ? 'back' : null, move: 2, title: say[i % say.length] }, content: [p()] }));
  return b;
};

type Task = { id: string; title: string; instructions?: string; kind: 'task' | 'section'; content?: JSONContent; notes?: string; family?: string; variant?: string; variants?: string[] };
const task = (id: string, title: string, instructions: string, content: JSONContent[], more: Partial<Task> = {}): Task => ({ id, title, instructions, kind: 'task', content: { type: 'doc', content }, ...more });
const section = (id: string, title: string): Task => ({ id, title, kind: 'section' });

/** recording: the id of a sound the class has. */
export const richLesson = (recording = 'mMarket'): Task[] => [
  section('rs1', 'Before you read'),
  task('rl1', 'The picture', 'Look at the picture with a partner. What can you see, hear and smell?', [
    p({ type: 'picture', attrs: { src: marketPicture, size: 'l', alt: 'A market at night, with three stalls under a string of lights' } }),
    p('Where is it, do you think?'), p('What time is it?'), p('Would you like to go? Why?'),
  ], { notes: 'Two minutes in pairs, then ask two or three pairs to share.\nWrite any useful words on the board.' }),
  section('rs2', 'Reading'),
  task('rl2', 'The night market', 'Read the article. Then answer the questions.', [
    { type: 'heading', attrs: { level: 2 }, content: [t('The street that wakes up at nine')] },
    p('By day, Mill Lane is an ordinary street. There’s a bank, a shoe shop and a place that repairs phones. Nobody stops for long.'),
    p('At nine in the evening everything changes. The cars disappear, the lights go on, and more than sixty stalls open in under an hour. You can buy dumplings, second-hand records, plants and warm socks. Most of all, though, people come to eat.'),
    p('“My grandmother sold soup here with one pot and three chairs,” says Lena Park, who has worked at the market since she was fifteen. “Now we have a website, but it’s the same soup.”'),
    p('Not everyone is happy. Some of the people who live above the shops say it’s hard to sleep before one in the morning. The city has listened: from next month, there’ll be no music after eleven. “That’s fair,” says Lena. “They don’t come for the music. They come for the soup.”'),
    p('What happens to Mill Lane at nine o’clock?', pick('r1', ['The shops close for the night.', 'The market opens.', 'People go to work.'], 1)),
    p('Why does Lena talk about her grandmother?', pick('r2', ['To show that the market has a long history.', 'To explain why soup is expensive.', 'To say that the market was better before.'], 0)),
    p('What is going to change next month?', pick('r3', ['The market will close at eleven.', 'There will be fewer stalls.', 'The music will stop earlier.'], 2)),
    p('Most people come to the market to ', gap('r4', 'eat'), '.'),
    p('Lena started work there when she was ', gap('r5', 'fifteen', '15'), '.'),
  ], { notes: 'Give learners four minutes to read once without a dictionary.' }),
  section('rs3', 'Listening and language'),
  task('rl3', 'At the stall', 'Listen to three customers. Complete the table.', [
    { type: 'media', attrs: { media: recording, title: 'Three customers', kind: 'audio', scriptMode: 'button' } },
    { type: 'table', attrs: { lines: 'all' }, content: [
      row('tableHeader', ['', 'What they buy', 'How much it costs']),
      row('tableCell', ['Customer 1', 'two bowls of soup', gap('t1', '£9')]),
      row('tableCell', ['Customer 2', gap('t2', 'dumplings'), '£6.50']),
      row('tableCell', ['Customer 3', gap('t3', 'a plant'), gap('t4', '£12')]),
    ] },
  ]),
  task('rl4', 'How long and how often', 'Look at the examples. Then choose the right words.', [
    { type: 'textBox', attrs: { style: 'box', tone: 'grey', label: 'Present perfect' }, content: [
      p(named('She', 'subject', 'ink'), ' ', named('has worked', 'have + past participle'), ' here ', named('since 2009', 'time'), '.'),
      p('We use ', t('since', [{ type: 'bold' }]), ' with the start of the time, and ', t('for', [{ type: 'bold' }]), ' with how long.'),
    ] },
    p('She has worked at the market ', pick('g1', ['for', 'since'], 1, 'dropdown'), ' she was fifteen.'),
    p('They have lived above the shop ', pick('g2', ['for', 'since'], 0, 'dropdown'), ' ten years.'),
    p('I ', gap('g3', 'haven’t eaten', 'have not eaten'), ' (not eat) anything since breakfast.'),
    p('How long ', gap('g4', 'have you known', 'have you known'), ' (you / know) each other?'),
  ]),
  task('rl5', 'Say it', 'Listen to your teacher. Notice the strong words, then say the sentences.', [
    p('How ', strong('long'), ' have you ', strong('worked'), ' ', strong('here'), '?'),
    p('I’ve ', strong('been'), ' here for ', strong('ten'), { type: 'plink', attrs: { k: 'link', s: 'under' } }, 'years.'),
    p(tuned('Really? For ten years?', 'rise')),
    p('market ', { type: 'ipa', attrs: { text: 'ˈmɑːkɪt', accent: 'RP' } }, '     customer ', { type: 'stress', attrs: { syllables: ['cus', 'tom', 'er'], stressed: 0, style: 'dot' } }),
  ]),
  section('rs4', 'Speaking'),
  task('rl6', 'A table for two', 'Work with a partner. Take a role each and act out the conversation.', [
    { type: 'cueCards', attrs: { id: 'cc', layout: 'roles', cards: [
      { id: 'c1', kicker: 'Learner A', title: 'The customer', text: 'You’re hungry and you have £10.', points: ['Ask what’s good tonight.', 'Say what you can’t eat.', 'Ask for a better price.'], close: '', note: '' },
      { id: 'c2', kicker: 'Learner B', title: 'The stallholder', text: 'It’s late and you want to go home.', points: ['Say what’s left.', 'Suggest something with no meat.', 'Agree a price, then say goodbye.'], close: '', note: '' },
    ] } },
  ]),
  task('rl7', 'Plan the evening', 'Ask your partner for the missing details. Don’t look at your partner’s half.', [
    p('The market opens at ______.'), p('The last bus leaves at 11.40.'), p('The soup stall is next to the ______.'), p('Tickets for the music cost £4.'),
  ], { family: 'rl7', variant: 'A', variants: ['rl7b'] }),
  task('rl7b', 'Plan the evening', 'Ask your partner for the missing details. Don’t look at your partner’s half.', [
    p('The market opens at nine.'), p('The last bus leaves at ______.'), p('The soup stall is next to the bank.'), p('Tickets for the music cost ______.'),
  ], { family: 'rl7', variant: 'B' }),
  task('rl8', 'Market talk', 'Play in groups of three or four. Roll the die, move your counter and talk for one minute.', [board()], { notes: 'Bring a die and counters for each group.' }),
];
/** The recording's script, for the speaker notes. */
export const marketScript = ['Two bowls of soup, please. That’s nine pounds.', 'I’ll have the dumplings. Six pounds fifty.', 'How much is this plant? Twelve pounds.'];
