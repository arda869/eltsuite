// The lessons on the public home page: B1 adults, “Have you ever…?”. Plain data, loaded into the mock app
// by test/home-shots.mjs. test/public-examples.test.mjs checks the grammar and sound marks.
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const p = (...c) => ({ type: 'paragraph', content: c });
const h = (t) => ({ type: 'heading', attrs: { level: 2 }, content: [text(t)] });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const list = (type, rows) => ({ type, content: rows.map((c) => ({ type: 'listItem', content: [p(...c)] })) });
const row = (head, ...cells) => ({ type: 'tableRow', content: cells.map((c) => ({ type: head ? 'tableHeader' : 'tableCell', content: [p(...(Array.isArray(c) ? c : [text(c)]))] })) });
const doc = (...content) => ({ type: 'doc', content });
const card = (id, title, attrs = {}, body = '') => ({ type: 'pickCard', attrs: { activityItemId: id, title, ...attrs }, content: [p(...(body ? [text(body)] : []))] });
const activity = (id, kind, settings, content) => ({ type: 'communicativeActivity', attrs: { id, kind, instruction: '', settings: { mode: 'class', ...settings } }, content });

const QUESTIONS = [
  'Have you ever missed a train or a bus? What happened?', 'Describe the best meal you’ve had this year.', 'What’s one thing you’ve always wanted to learn?',
  'Tell us about a time you got lost.', 'Have you ever met someone famous?', 'What’s the longest journey you’ve ever made?', 'Describe a film you’ve seen more than once.',
  'Have you ever cooked for more than six people?', 'What have you done this week that you’re proud of?', 'Tell us about a present you’ve never forgotten.', 'Have you ever slept outdoors? Where?',
  'Which city have you visited that surprised you?', 'What’s the most unusual food you’ve tried?', 'Have you ever won a prize or a competition?', 'Describe a job you’ve done that you didn’t enjoy.',
  'Have you ever broken something expensive?', 'Tell us about a sport you’ve tried once.', 'What’s a habit you’ve changed recently?', 'Have you ever forgotten an important date?',
];
// Snakes and ladders has its own questions, so the page doesn't show one game twice.
const WOULD = [
  'What would you do with an extra day off?', 'Where would you go if you could leave tomorrow?', 'Which job would you never do? Why?', 'What would you cook for a friend who is sad?',
  'Who would you most like to have dinner with?', 'What would you save first from a fire?', 'Which skill would you learn in a week?', 'What would you change about your street?',
  'Would you rather live by the sea or in the mountains?', 'What would you say to yourself at the age of ten?', 'Which year would you visit?', 'What would you do if you found a wallet?',
  'Would you eat something you couldn’t name?', 'What would you miss most about home?', 'Which rule would you break?', 'What would you teach a class for an hour?',
  'Would you like to be famous? Why?', 'What would you buy for £20?', 'Who would you call at three in the morning?',
];
const SPECIAL = { 0: ['Start', { special: 'start' }], 7: ['Go back 2', { special: 'back', move: 2 }], 13: ['Roll again', { special: 'again' }], 18: ['Miss a turn', { special: 'miss' }], 23: ['Finish', { special: 'finish' }] };
const board = (boardStyle, questions = QUESTIONS) => {
  let k = 0;
  return activity('home-' + boardStyle, 'board', { boardStyle, scoring: true }, Array.from({ length: 24 }, (_, n) => (SPECIAL[n] ? card('sq' + n, ...SPECIAL[n]) : card('sq' + n, questions[k++]))));
};

const TRIPS = [['Sam', 'Portugal', 'in May', 'a friend'], ['Priya', 'Iceland', 'last winter', 'her sister'], ['Tom', 'Morocco', 'in 2024', 'nobody'], ['Lena', 'Japan', 'in spring', 'her class']];
const trips = (who, ask) => doc(
  p(text(`You are Learner ${who}. Your partner has the missing information. Ask questions, then write the answers.`)),
  { type: 'table', content: [row(true, 'Name', 'Where they went', 'When', 'Who with'), ...TRIPS.map((r) => row(false, ...r.map((v, i) => (i && ask.includes(r[0]) ? [gap(who + r[0] + i, v)] : v))))] },
);
const PAIR = { title: 'Four trips', instructions: 'Work in pairs. Don’t show your page. Ask and answer to complete the table.', family: 'gap' };

export const LESSON = {
  title: 'Have you ever…?',
  tasks: [
    // The verb is given, so each gap has one answer.
    { title: 'Notice the language', instructions: 'Complete the questions with the right form of the verb.', content: doc(list('orderedList', [
      [text('Have you ever '), gap('g1', 'missed'), text(' (miss) a train?')],
      [text('How many times have you '), gap('g2', 'moved'), text(' (move) house?')],
      [text('Has your best friend ever '), gap('g3', 'cooked'), text(' (cook) for you?')],
      [text('Which city has '), gap('g4', 'surprised'), text(' (surprise) you most?')],
      [text('Have you ever '), gap('g5', 'met'), text(' (meet) someone famous?')],
    ])) },
    { title: 'Have you ever…?', instructions: 'Roll and move. Answer the question on your square for 30 seconds.', content: doc(board('snake')) },
    { title: 'Tell your story', instructions: 'Choose one question from the game. Write your answer. What happened, and how did you feel?', print: { lines: 7 }, content: doc({ type: 'writing', attrs: { id: 'w1', minWords: 60, maxWords: 80, rich: false, spellcheck: true, points: 5, rubric: 'none', criteria: [] } }) },
    { title: 'Snakes and ladders', instructions: 'Roll and move. Answer the question on your square.', content: doc(board('ladders', WOULD)) },
    { ...PAIR, variant: 'Learner A', content: trips('A', ['Sam', 'Tom']) },
    { ...PAIR, variant: 'Learner B', content: trips('B', ['Priya', 'Lena']) },
  ],
};

// Each verb goes with one noun only, so there is one right line.
const VERBS = [['brush', 'your teeth'], ['ride', 'a bike'], ['catch', 'a cold'], ['climb', 'a mountain'], ['pay', 'the bill'], ['tell', 'a joke']];
export const PAIRS = Object.fromEntries(VERBS);

// The other activities, and the tools for language, each a task of its own.
export const MORE = {
  title: 'Travel stories',
  tasks: [
    { title: 'Everyday words', instructions: 'Describe the word to your class. Don’t use the words under it.', content: doc(activity('home-taboo', 'taboo', { seconds: 60, scoring: true, turnOrder: 'fixed' }, [
      ['passport', ['travel', 'airport', 'photo', 'country', 'border']], ['umbrella', ['rain', 'wet', 'open', 'weather', 'carry']], ['souvenir', ['holiday', 'buy', 'shop', 'remember', 'gift']],
      ['recipe', ['cook', 'food', 'ingredients', 'kitchen', 'book']], ['neighbour', ['next door', 'live', 'house', 'street', 'flat']], ['deadline', ['time', 'late', 'finish', 'work', 'date']],
    ].map(([w, taboo], n) => card('tb' + n, w, { taboo })))) },
    { title: 'Verbs and nouns', instructions: 'Match each verb with its noun to make one long line.', content: doc(activity('home-dominoes', 'dominoes', { dominoPlay: 'solo' }, VERBS.map(([a, match], n) => card('dm' + n, a, { match })))) },
    { title: 'At the hotel', instructions: 'Read your card. Don’t show it. Have the conversation with your partner.', content: doc(activity('home-cue', 'cue', { noCorrectAnswer: true }, [
      card('cue0', 'Hotel guest', { cardType: 'character', useful: 'I’m afraid there’s a problem with …\nWould it be possible to …?' }, 'You arrived an hour ago. Your room is next to the lift and it’s very noisy. The shower only has cold water. Ask for another room.'),
      card('cue1', 'Hotel receptionist', { cardType: 'character', useful: 'I’m very sorry about that.\nLet me see what I can do.' }, 'The hotel is almost full tonight. There is one quiet room on the fifth floor, but it costs £20 more. Be polite and find a solution.'),
      card('cue2', 'Hotel manager', { cardType: 'secret', useful: 'Is everything all right here?\nAs a gesture of goodwill, …' }, 'Listen to the conversation. You want the guest to stay and to leave a good review. You can offer a free breakfast.'),
    ])) },
    { title: 'Before now', instructions: 'Look at the timeline. Do we know when Ana went to Japan?', content: doc({ type: 'timeline', attrs: { id: 'home-tl', title: 'Present perfect', sentence: 'Ana has been to Japan.', now: 600, showNow: true, ends: true, items: [{ id: 'a', kind: 'event', x: 300, label: 'some time before now' }, { id: 'b', kind: 'arrow', x: 300, x2: 600, label: 'she knows what it’s like now', side: 'below' }] } }) },
    { title: 'Check your understanding', instructions: 'Answer the questions about Ana’s trip.', content: doc(
      p(text('Ana has '), gap('q1', 'been'), text(' to Japan. She '), gap('q2', 'went'), text(' there in 2019.')),
      { type: 'mcq', attrs: { id: 'q3', prompt: 'Which sentence is true?', options: ['Ana is in Japan now.', 'Ana went to Japan in 2019.', 'Ana hasn’t been to Japan yet.'], correct: 1 } },
      { type: 'match', attrs: { id: 'q4a', pairs: [{ left: 'pack', right: 'a suitcase' }, { left: 'miss', right: 'a train' }, { left: 'book', right: 'a room' }], extras: [] } },
    ) },
  ],
};

// A short page of notes in Collab, so it reads as a document in the app. One sentence is marked for grammar, then for pronunciation, the owner's choice of marks: “good”
// and “idea” labelled as the Grammar button does it, It’s‿a linked, the weak vowel /ə/ in “a”, and a falling tone
// over “good idea”, as you say it when you agree.
const big = { type: 'fontStyle', attrs: { pt: 60 } };
const say = (t, ...marks) => text(t, [big, ...marks]);
const label = (t) => ({ type: 'glabel', attrs: { text: t, shape: 'circle', tone: 'ink', at: 'below' } });
const fall = { type: 'inton', attrs: { t: 'fall', s: 'arrow' } };
const schwa = { type: 'speechSound', attrs: { k: 'schwa', s: 'top' } };
const link = { type: 'plink', attrs: { k: 'link', s: 'under' }, marks: [big] }; // in place of the space
const note = { type: 'fontStyle', attrs: { pt: 20 } };
export const NOTES = {
  big,
  title: 'Making plans',
  content: doc({ type: 'heading', attrs: { level: 2 }, content: [text('Say yes to a plan')] }, p(text('Shall we have a picnic on Saturday?', [note])),
    p(say('It’s'), link, say('a', schwa), say(' '), say('good', label('Adj'), fall), say(' ', fall), say('idea', label('N'), fall)), p(), p(),
    { type: 'heading', attrs: { level: 2 }, content: [text('More ways to say yes')] },
    { type: 'bulletList', content: ['That sounds great.', 'I’d love to.', 'Yes, let’s do that.'].map((t) => ({ type: 'listItem', content: [p(text(t, [note]))] })) }, p()),
};

// The task shown in each class's look.
const ask = (id, prompt, options, correct) => ({ type: 'mcq', attrs: { id, prompt, options, correct } });
export const LOOK = {
  id: 'look', title: 'A lost cat', instructions: 'Read the note. Choose the right answer.',
  content: [
    p(text('Milo is grey and white. He went out on Monday evening and he hasn’t come home. He is shy, so please don’t run after him. Call Ana at number 12.')),
    ask('look1', 'What should you do if you see Milo?', ['Run after him.', 'Take him home.', 'Call Ana.'], 2),
    ask('look2', 'What does Milo look like?', ['He is black.', 'He is grey and white.', 'He is brown.'], 1),
  ],
};
