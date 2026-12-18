// The one lesson every public screenshot shows: B1 adults, "Expressing opinions".
// Plain data, loaded into the mock app by test/public-shots-seed.ts and test/public-shots.mjs.
// test/public-examples.test.mjs checks the pronunciation marks and the partner sheets.
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const p = (...c) => ({ type: 'paragraph', content: c });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const cell = (head, ...c) => ({ type: head ? 'tableHeader' : 'tableCell', content: [p(...c)] });
const row = (head, ...cells) => ({ type: 'tableRow', content: cells.map((c) => cell(head, ...(Array.isArray(c) ? c : [text(c)]))) });

export const PHRASES = {
  title: 'Useful language',
  instructions: 'Complete the phrases with one word.',
  content: { type: 'doc', content: [
    { type: 'orderedList', content: [
      [text('In my '), gap('g1', 'opinion'), text(', it’s a good idea.')],
      [text('I '), gap('g2', 'think'), text(' social media is useful.')],
      [text('I '), gap('g3', 'agree'), text(' with you.')],
      [text('I’m not '), gap('g4', 'sure'), text(' about that.')],
      [text('That’s a good '), gap('g5', 'point'), text(', but I think…')],
      [text('I don’t '), gap('g6', 'agree'), text('. For me, it’s…')],
    ].map((c) => ({ type: 'listItem', content: [p(...c)] })) },
  ] },
};

const QUESTIONS = [
  'Is it better to live in a city or in the country?',
  'Should children have a mobile phone?',
  'Is watching films a good way to learn English?',
  'Are video games good for you?',
  'Should everyone learn to cook?',
  'Is it better to work from home?',
  'Should shops close on Sundays?',
  'Is social media good for friendships?',
  'Should homework be shorter?',
  'Is it better to travel alone or with friends?',
  'Should cars stay out of city centres?',
  'Are books better than films?',
];
export const BOARD = {
  title: 'What do you think?',
  instructions: 'Play in groups. Roll the die and move. Answer the question with a phrase from Task 1.',
  content: { type: 'doc', content: [
    { type: 'communicativeActivity', attrs: { id: 'opinion-board', kind: 'board', instruction: 'Roll the die and move. Give your opinion and one reason.', settings: { mode: 'groups', boardStyle: 'snake', mover: 'die', colours: 'class', scoring: false, printDie: true } },
      content: QUESTIONS.map((q, i) => ({ type: 'pickCard', attrs: { title: q, activityItemId: 'q' + i }, content: [p(text(q))] })) },
    { type: 'paragraph' },
  ] },
};

// A true information gap, both ways. Both learners have every name and topic, so they can ask
// “What does Sam think about working from home? Why?”. Each has two people’s opinions and reasons
// and asks about the other two. An opinion and its reason go missing together: a reason such as
// “too noisy” would give its opinion away.
const HEAD = ['Name', 'Topic', 'Opinion', 'Reason'];
const PEOPLE = [
  ['Sam', 'working from home', 'likes it', 'no long journey'],
  ['Priya', 'city life', 'doesn’t like it', 'too noisy'],
  ['Tom', 'online shopping', 'loves it', 'quick and easy'],
  ['Lena', 'school uniforms', 'thinks they’re a good idea', 'everyone looks the same'],
];
const ASKS_ABOUT = { A: ['Sam', 'Tom'], B: ['Priya', 'Lena'] };
const sheet = (who) => ({ type: 'doc', content: [
  p(text(`You are Learner ${who}. Your partner has the missing information. Ask questions, then write the answers.`)),
  p(text('Ask: ', [{ type: 'bold' }]), text(`What does ${ASKS_ABOUT[who][0]} think about…? Why?`)),
  { type: 'table', content: [row(true, ...HEAD), ...PEOPLE.map((person) => row(false, ...person.map((v, i) => (i >= 2 && ASKS_ABOUT[who].includes(person[0]) ? [gap(`${who}-${person[0]}-${i}`, v)] : v))))] },
] });
export const GAP_A = { title: 'What do they think?', instructions: 'Work in pairs. Don’t show your page. Ask and answer to complete the table.', family: 'gap', variant: 'Learner A', content: sheet('A') };
export const GAP_B = { ...GAP_A, variant: 'Learner B', content: sheet('B') };

export const LESSON = { title: 'Expressing opinions', tasks: [PHRASES, BOARD, GAP_A, GAP_B] };

// T1: the first phrase of Task 1 in a Collab document, marked the way a teacher marks the board, in
// standard southern British English:  In my o·PIN·ion (fall-rise), it’s a GOOD‿i·DE·a.
// Four kinds of mark, one size each:
// - a dot over the stressed syllable of each content word: oPINion, GOOD, iDEa. In, my and it’s stay unstressed;
// - a fall-rise over “opinion”: the end of the first thought group, with more to come;
// - the weak vowel /ə/ in “a”;
// - good‿idea linked: the /d/ runs on into the vowel of “idea”. Nothing links across the comma.
const big = { type: 'fontStyle', attrs: { pt: 36 } };
const say = (t, ...marks) => text(t, [big, ...marks]);
const stress = { type: 'sstress', attrs: { l: 'strong', s: 'dot' } };
const tone = { type: 'inton', attrs: { t: 'fallrise', s: 'arrow' } };
const schwa = { type: 'speechSound', attrs: { k: 'schwa', s: 'top' } };
const link = { type: 'plink', attrs: { k: 'link', s: 'under' } }; // in place of the space
const ipa = (t) => ({ type: 'ipa', attrs: { text: t, accent: 'RP' } });
export const PRONUNCIATION = {
  title: 'Expressing opinions: pronunciation',
  content: { type: 'doc', content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Giving your opinion')] },
    p(text('Listen and repeat. Notice the stress, the intonation, the weak sound and the linking.')),
    p(say('In my '), say('o', tone), say('pin', tone, stress), say('ion', tone), say(', it’s '), say('a', schwa), say(' '), say('good', stress), link, say('i'), say('de', stress), say('a.')),
    p(text('opinion '), ipa('əˈpɪnjən'), text('    idea '), ipa('aɪˈdɪə')),
  ] },
};

// What the lesson assistant suggests for the T6 shot (our own words, shown through the real panel).
export const ADAPT_REQUEST = 'Adapt for my A2 class. Add a pre-teach vocabulary stage.';
export const ADAPT_REPLY = {
  title: 'Useful language (A2)',
  instructions: 'First, match the words and meanings. Then complete the phrases.',
  content: { type: 'doc', content: [
    p(text('Before you start: key words', [{ type: 'bold' }])),
    { type: 'bulletList', content: [
      ['opinion', 'what you think about something'],
      ['agree', 'think the same'],
      ['sure', 'certain, you know it'],
      ['point', 'an idea in a conversation'],
    ].map(([w, m]) => ({ type: 'listItem', content: [p(text(w, [{ type: 'bold' }]), text(' – ' + m))] })) },
    ...PHRASES.content.content,
  ] },
  note: 'Added a short vocabulary stage with four key words and simple meanings. The phrases stay the same, with shorter instructions for A2.',
};
