// The school week behind the pictures on the Tour, For schools, AI and About pages: a class with a term of
// lessons, its results, a week of teaching and a plan written with colleagues. Plain data, loaded into the mock
// app by test/site-shots.mjs. Everyone in it is made up.
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const p = (...c) => ({ type: 'paragraph', content: c });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const doc = (...content) => ({ type: 'doc', content });
const list = (rows) => ({ type: 'orderedList', content: rows.map((c) => ({ type: 'listItem', content: [p(...c)] })) });
// 'I ___ (go) …' : each row is before, answer, after.
const gaps = (id, rows) => doc(list(rows.map(([a, answer, b], i) => [text(a), gap(id + i, answer), text(b)])));

// Each lesson's first task has six gaps, so the results are out of six.
export const LESSONS = [
  ['Getting to know you', 'Settling in', [['Where ', 'do', ' you live?'], ['How long ', 'have', ' you lived there?'], ['What ', 'does', ' your sister do?'], ['Who ', 'did', ' you go with?'], ['When ', 'are', ' you leaving?'], ['How many languages ', 'can', ' you speak?']]],
  ['A place that matters', 'Settling in', [['There ', 'is', ' a small café on the corner.'], ['There ', 'are', ' lots of trees.'], ['It ', 'used', ' to be a cinema.'], ['It’s ', 'where', ' I met my best friend.'], ['We’d go there ', 'on', ' Sundays.'], ['It ', 'has', ' changed a lot.']]],
  ['Making plans', 'Settling in', [['Shall ', 'we', ' meet at six?'], ['Let’s ', 'have', ' a picnic.'], ['How ', 'about', ' Saturday?'], ['I’d ', 'love', ' to.'], ['I’m afraid I ', 'can’t', '.'], ['See you ', 'then', '.']]],
  ['Expressing opinions', 'Talking together', [['In my ', 'opinion', ', it’s too expensive.'], ['I ', 'think', ' it’s a good idea.'], ['I ', 'agree', ' with you.'], ['I’m not ', 'sure', ' about that.'], ['That’s a good ', 'point', ', but it takes too long.'], ['I ', 'don’t', ' agree. I love it.']]],
  ['Agreeing on a plan', 'Talking together', [['What ', 'if', ' we go by train?'], ['That ', 'sounds', ' good to me.'], ['We ', 'could', ' share a taxi.'], ['I’d ', 'rather', ' walk.'], ['It ', 'depends', ' on the weather.'], ['So we’re ', 'all', ' happy with that?']]],
  ['Telling a story', 'Talking together', [['I ', 'was', ' waiting for the bus.'], ['Suddenly, someone ', 'called', ' my name.'], ['I ', 'had', ' never seen her before.'], ['She was ', 'holding', ' my wallet.'], ['I ', 'thanked', ' her.'], ['We’re ', 'still', ' friends.']]],
].map(([title, topic, rows], n) => ({ title, topic, tasks: [{ title: n === 3 ? 'Useful language' : 'Notice the language', instructions: 'Complete the sentences with one word.', content: gaps('l' + n, rows) }] }));

// Learners by name, results out of six in the first five lessons. '-' is not started.
export const SCORES = { 'Ana Souza': '65656', 'Ben Cooper': '54645', 'Jun Park': '43545', 'Leila Rahimi': '66566', 'Lina Costa': '5464-', 'Maya Patel': '45556', 'Omar Haddad': '43454', 'Theo Martin': '64-55' };

// What each learner has written so far while the class is on “Expressing opinions”. A '' is still to do.
export const LIVE = {
  'Ana Souza': ['opinion', 'think', 'agree', 'sure', 'point', 'don’t'], 'Ben Cooper': ['opinion', 'think', 'agree', 'sure', 'idea', 'don’t'], 'Jun Park': ['opinion', 'think', 'am agree', 'sure'],
  'Leila Rahimi': ['opinion', 'think', 'agree', 'sure', 'point', 'don’t'], 'Lina Costa': ['view', 'think', 'agree'], 'Maya Patel': ['opinion', 'think', 'agree', 'sure', 'point'], 'Omar Haddad': ['opinion', 'thinking'], 'Theo Martin': ['opinion'],
};

// Class name, level, colour, how many learners, and its lessons: the last one is the next to teach (day, hour).
export const CLASSES = [['A2 Morning', 'A2', 'teal', 11, ['At the market', 'My week', 'Finding the way'], [4, 9]], ['B2 First', 'B2', 'plum', 9, ['Reading for detail', 'Writing a review', 'Giving a talk'], [3, 18]], ['Young learners 3', 'A1', 'ochre', 12, ['Animals', 'My family', 'What’s in the bag?'], [3, 16]]];
// The other teachers at the school: how many classes and learners, and how much space they use, in MB.
export const TEACHERS = { 't-lena': [3, 31, 412], 't-tomas': [4, 38, 655], 't-amira': [2, 14, 180], 't-wei': [5, 52, 731], 't-sophie': [2, 19, 96], 't-kofi': [3, 22, 240] };
// Chats with colleagues: who, and what was said (by a colleague, or by the teacher), minutes ago.
export const CHATS = [
  ['t-lena', 'Lena Park', [['teacher1', 'The question loop worked well with B1 this week.', 1500], ['t-lena', 'Good. I’m trying it with B2 tomorrow.', 24]]],
  ['t-tomas', 'Tomás Rivera', [['t-tomas', 'I’ve shared my essay plan with you.', 130]]],
  ['t-wei', 'Wei Chen', [['t-wei', 'The phonics song is ready for your class.', 1520]]],
  ['t-kofi', 'Kofi Mensah', [['teacher1', 'Could I use your role cards?', 1600], ['t-kofi', 'Of course. They’re in the library.', 1580]]],
];
// Day (0 is Monday), start hour, minutes, class name or a meeting.
export const WEEK = [[0, 9, 90, 'A2 Morning'], [0, 18, 90, 'B1 Adults'], [1, 16, 60, 'Young learners 3'], [1, 18, 90, 'B2 First'], [2, 9, 90, 'A2 Morning'], [2, 14, 45, '*Planning with Lena'], [2, 18, 90, 'B1 Adults'], [3, 16, 60, 'Young learners 3'], [3, 18, 90, 'B2 First'], [4, 9, 90, 'A2 Morning'], [4, 13, 60, '*Teachers’ meeting']];

const small = { type: 'fontStyle', attrs: { pt: 10.5 } };
const cell = (head, t) => ({ type: head ? 'tableHeader' : 'tableCell', content: [p(...(Array.isArray(t) ? t : [text(t, [small])]))] });
const row = (head, cells) => ({ type: 'tableRow', content: cells.map((c) => cell(head, c)) });
const note = (id) => ({ type: 'comment', attrs: { id } });
export const PLAN = {
  title: 'B1 Adults: spring term',
  content: doc(
    { type: 'heading', attrs: { level: 1 }, content: [text('B1 Adults: spring term')] },
    p(text('By the end of the term, learners can give an opinion, agree on a plan and tell a story.')),
    { type: 'heading', attrs: { level: 2 }, content: [text('Week by week')] },
    { type: 'table', content: [
      row(true, ['Week', 'Topic', 'Language', 'Speaking']),
      row(false, ['1', 'Getting to know you', 'Question forms', 'Interview a partner']),
      row(false, ['2', 'A place that matters', 'There is, used to', 'Describe a place']),
      row(false, ['3', 'Making plans', 'Suggestions', [text('Plan a day out', [small, note('c1')])]]),
      row(false, ['4', 'Expressing opinions', 'Agreeing, disagreeing', 'The opinions board game']),
      row(false, ['5', 'Agreeing on a plan', 'What if, would rather', [text('Group decision', [small, note('c2')])]]),
      row(false, ['6', 'Telling a story', 'Past tenses', 'A story in one minute']),
    ] },
    { type: 'heading', attrs: { level: 2 }, content: [text('How we’ll check progress')] },
    p(text('A short piece of writing in week 3, and a talk with each learner in week 6.')),
  ),
  threads: {
    c1: { uid: 't-lena', name: 'Lena Park', text: 'Could they plan a real one? My class loved this.', quote: 'Plan a day out', ago: 95, r: { uid: 'teacher1', name: 'Arda', text: 'Good idea. I’ll add a map of the town.', ago: 40 } },
    c2: { uid: 't-kofi', name: 'Kofi Mensah', text: 'I have role cards for this. I’ll share them with you.', quote: 'Group decision', ago: 12 },
  },
};
