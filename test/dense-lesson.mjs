// A long mixed lesson: every kind of thing a task can hold, for the Density checks (test/lesson-live-journeys.mjs).
import { EMAIL_WINDOW, LOOKS, PHOTO, box } from './reading-looks-fixture.mjs';
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks: marks.map((type) => ({ type })) } : {}) });
const p = (...c) => ({ type: 'paragraph', content: c.filter((x) => x !== '').map((x) => (typeof x === 'string' ? text(x) : x)) });
const h = (t, level = 2) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const li = (t) => ({ type: 'listItem', content: [p(t)] });
const gap = (id, answer) => ({ type: 'gap', attrs: { id, answers: [answer] } });
const drop = (id, answer) => ({ type: 'dropgap', attrs: { id, answer } });
const choice = (id, options, correct, display) => ({ type: 'choice', attrs: { id, options, correct, display } });
const mcq = (id, prompt, options, correct) => ({ type: 'mcq', attrs: { id, prompt, options, correct } });
const pq = (id, kind, data) => ({ type: 'pq', attrs: { id, kind, data } });
const cell = (type, t) => ({ type, content: [typeof t === 'string' ? p(t) : p(...t)] });
const row = (type, ...cells) => ({ type: 'tableRow', content: cells.map((c) => cell(type, c)) });
const card = (id, title, t, more = {}) => ({ type: 'pickCard', attrs: { activityItemId: id, title, ...more }, content: [p(t)] });
const activity = (id, kind, instruction, content, settings = {}) => ({ type: 'communicativeActivity', attrs: { id, kind, instruction, settings: { mode: 'class', ...settings } }, content });

const STORY = [
  'When Leila Haddad moved to the coast three years ago, she didn’t know anybody. She worked from home, the winter was long, and some weeks the only person she spoke to was the woman in the bakery.',
  'Then she saw a small card in the library window. It said: “Sunday walk. Everybody welcome. Bring a flask.” She nearly didn’t go. It was raining, and she wasn’t sure that her shoes were good enough.',
  'Eleven people were waiting at the bus stop that morning. They walked for two hours along the cliffs, and by the time they came back Leila had been invited to a birthday party, a choir and a chess club.',
  'Today she organises the walk herself. More than forty people come in the summer, and there is only one rule: you must talk to somebody you haven’t met before.',
];
export const TASKS = [
  { id: 'd1', title: 'The Sunday walk', instructions: 'Read the article. Then choose the best answer to each question.', content: [
    box('article', { label: 'Everybody welcome', meta: 'Life by the sea' }, null, STORY.map((t) => p(t))),
    mcq('m1', 'Why did Leila nearly stay at home?', ['She was tired.', 'The weather was bad.', 'She had to work.', 'She didn’t like walking.'], 1),
    mcq('m2', 'What happened after the first walk?', ['She got a new job.', 'She was invited to three things.', 'She moved house again.'], 1),
    p('The walk is only for people who are new to the town. ', choice('tf1', ['True', 'False'], 1, 'truefalse')),
    p('Leila is now in charge of the walk. ', choice('tf2', ['True', 'False'], 0, 'truefalse')) ] },
  { id: 'd2', title: 'An invitation', instructions: 'Read the messages and complete the email with one word in each gap.', content: [
    { type: 'dialogue', attrs: { speakers: ['Alex', 'Sam'], layout: 'side' }, content: [['Are you coming on the walk this Sunday?', 0], ['I’d love to, but I haven’t got any boots.', 1], ['My sister has some. What size are you?', 0], ['Thirty-nine. That would be brilliant, thank you.', 1]].map(([t, who]) => ({ type: 'dialogueLine', attrs: { who }, content: [text(t)] })) },
    { type: 'textBox', attrs: { style: 'message', tone: 'grey', label: 'Sam', meta: '10:30', side: 'right' }, content: [p('See you at the bus stop at nine.')] },
    { type: 'textBox', attrs: { style: 'email', tone: 'grey', meta: 'Alex', label: 'Sunday', side: 'left' }, content: [p('Hi Priya,'), p('Would you like to ', gap('g1', 'come'), ' for a walk with us on Sunday? We are ', gap('g2', 'meeting'), ' at the bus stop at nine.'), p('Don’t ', gap('g3', 'forget'), ' to bring something warm to drink.'), p('Alex')] },
    EMAIL_WINDOW ] },
  { id: 'd3', title: 'Words from the text', instructions: 'Use the words in the box. There is one extra word.', content: [
    { type: 'wordbank', attrs: { id: 'bank', extras: ['harbour'] } },
    p('Every ', drop('w1', 'neighbour'), ' in the street came to the party.'), p('We walked along the ', drop('w2', 'cliffs'), ' until it got dark.'), p('She put the soup in a ', drop('w3', 'flask'), ' to keep it hot.'),
    { type: 'match', attrs: { id: 'mt', pairs: [{ left: 'a choir', right: 'a group of people who sing' }, { left: 'a flask', right: 'it keeps drinks hot' }, { left: 'a cliff', right: 'high rock beside the sea' }, { left: 'a rule', right: 'something you must do' }], extras: [] } },
    { type: 'order', attrs: { id: 'or1', sentence: 'She has lived here for three years' } }, { type: 'order', attrs: { id: 'or2', sentence: 'They have never met before' } },
    p('She ', choice('c1', ['moved', 'has moved', 'was moving'], 0, 'dropdown'), ' here three years ago, and she ', choice('c2', ['didn’t meet', 'hasn’t met'], 1, 'letters'), ' everybody yet.') ] },
  { id: 'd4', title: 'The present perfect', instructions: 'Look at the examples and complete the rules.', content: [
    h('What we know'), p('We use the ', text('present perfect', ['bold']), ' for things that started in the past and are still true.'),
    { type: 'table', attrs: { lines: 'all' }, content: [row('tableHeader', 'Subject', 'have or has', 'Past participle'), row('tableCell', 'I, you, we, they', 'have', 'lived'), row('tableCell', 'he, she, it', [gap('t1', 'has')], 'lived'), row('tableCell', 'Leila', [gap('t2', 'has')], 'moved')] },
    { type: 'textBox', attrs: { style: 'remember', tone: 'grey', label: 'Remember' }, content: [p('Use for with a length of time and since with a point in time.'), p('for three years, since 2023')] },
    { type: 'bulletList', content: ['I have lived here for ten years.', 'She has worked from home since May.', 'They haven’t met yet.'].map(li) },
    { type: 'orderedList', content: ['Underline the verbs.', 'Circle the time words.', 'Compare with a partner.'].map(li) },
    { type: 'blockquote', content: [p('You must talk to somebody you haven’t met before.')] },
    p({ type: 'picture', attrs: { src: PHOTO, size: 's', alt: 'Hills in the evening', w: 260 } }) ] },
  { id: 'd5', title: 'A radio interview', instructions: 'Listen and follow the script. Then answer the questions.', content: [
    { type: 'media', attrs: { media: 'dense-sound', kind: 'audio', title: 'The Sunday walk', scriptMode: 'button' } },
    p('How many people come in the summer? ', gap('l1', 'forty')), p('What is the only rule? ', gap('l2', 'talk')) ] },
  { id: 'd6', title: 'Check and change', instructions: 'Work through the questions.', content: [
    pq('p1', 'fix', { sentence: 'She live here since three years.', wrong: 'live', fixes: ['has lived'] }), pq('p2', 'transform', { first: 'I moved here in 2023.', keyWord: 'SINCE', before: 'I', after: '2023.', answers: ['have lived here since'], min: 2, max: 5 }),
    pq('p3', 'categorise', { cats: [{ name: 'for', items: ['ten years', 'a long time'] }, { name: 'since', items: ['Monday', '2023'] }] }), pq('p4', 'highlight', { instruction: 'Tap every time word.', text: 'I have lived here {{since}} May and I have worked here {{for}} a week.', penalty: true }),
    pq('p5', 'sentences', { items: ['First, she saw the card.', 'Then she went on the walk.', 'Now she organises it.'] }), pq('p6', 'odd', { words: ['cliff', 'beach', 'flask', 'harbour'], odd: 2, reason: true }),
    pq('p7', 'matching', { options: ['A', 'B'], names: ['Leila', 'Alex'], statements: [{ text: 'organises the walk', answer: 0 }, { text: 'invites a friend', answer: 1 }] }) ] },
  { id: 'd7', title: 'Your turn', instructions: 'Talk to a partner, then write.', content: [
    pq('p8', 'speaking', { prompt: 'Tell your partner about a time you met somebody new.', images: [], questions: ['Where were you?', 'What did you talk about?'], timer: 60, pairs: true }),
    { type: 'subTask', attrs: { id: 's1', instr: 'Compare your ideas.', mode: 'all' }, content: [p('We both ', gap('s1g', 'like'), ' walking.')] },
    { type: 'subTask', attrs: { id: 's2', instr: 'Write your own invitation.', mode: 'all' }, content: [{ type: 'writing', attrs: { id: 'wr', prompt: 'Invite a neighbour to a walk.', minWords: 30, maxWords: 60 } }] },
    { type: 'reveal', attrs: { label: 'Show an example' }, content: [p('Hi Dan, are you free on Sunday?')] },
    { type: 'reflect', attrs: { id: 'rf', about: 'self', title: 'How did it go?', items: [{ id: 'a', type: 'stars', prompt: 'How well did you do?' }, { id: 'b', type: 'checklist', prompt: 'I can…', options: ['invite somebody', 'say how long'] }, { id: 'c', type: 'text', prompt: 'One thing to practise' }] } } ] },
  { id: 'd8', title: 'Find someone who…', instructions: 'Ask your classmates. Write a different name each time.', content: [
    activity('af', 'findSomeone', 'Ask and write a name.', ['has lived abroad', 'has sung in a choir', 'has never seen the sea', 'has walked up a mountain', 'has met a neighbour this week', 'has been on a long walk'].map((t, i) => card('f' + i, t, t))) ] },
  { id: 'd9', title: 'Put them in order', instructions: 'Agree the best order with your partner.', content: [
    activity('ar', 'ranking', 'Agree an order.', ['a good map', 'warm clothes', 'a friend', 'something to eat'].map((t, i) => card('r' + i, t, t))) ] },
  ...Object.entries(LOOKS).map(([k, v]) => ({ id: 'look-' + k, title: 'Reading: ' + k, instructions: 'Read the text.', content: [v] })),
];
export const SCRIPT = [['Presenter', 'Today I’m talking to Leila Haddad, who runs the Sunday walk.'], ['Leila', 'Hello. Thank you for having me on the programme.'], ['Presenter', 'So, Leila, how did it all begin?'], ['Leila', 'Well, I saw a card in the library window. It said that everybody was welcome, so I put on my old shoes and went along, even though it was raining and I didn’t know anybody at all.'], ['Presenter', 'And what was it like?'], ['Leila', 'Wet! But everybody was friendly.'], ['Presenter', 'How many people come now?'], ['Leila', 'About forty in the summer, and fifteen or so in the winter.'], ['Presenter', 'And is there a rule?'], ['Leila', 'Just one. You have to talk to somebody new.']]
  .map(([who, line], i) => ({ t: i * 3, e: i * 3 + 2.8, who, text: line }));

/** Adds the lesson to the demo class; returns its id. Runs from the page's own stand-in store. */
export async function seedDense(page, demo, { density = 'cozy', style = 'adult', id = 'dense-lesson', only } = {}) {
  await page.evaluate(async ({ c, id, density, style, tasks, script }) => {
    const { splitKey } = await import('/src/lib/questions.ts');
    const fs = JSON.parse(localStorage.mockfs);
    for (const k of Object.keys(fs)) if (k.startsWith(`classes/${c}/items/${id}`)) delete fs[k];
    fs[`classes/${c}`].lessonStyle = style;
    fs[`classes/${c}/items/${id}`] = { type: 'lesson', title: 'By the sea', order: 640, hidden: false, locked: false, mode: 'online', density, taskCount: tasks.length, createdAt: Date.now() };
    tasks.forEach((t, i) => {
      const s = splitKey({ type: 'doc', content: [...t.content, { type: 'paragraph' }] });
      fs[`classes/${c}/items/${id}/tasks/${t.id}`] = { kind: 'task', title: t.title, instructions: t.instructions, order: i, hidden: false, locked: false, content: s.content };
      fs[`classes/${c}/items/${id}/tasks/${t.id}/private/key`] = s.key;
      if (Object.keys(s.activities).length) fs[`classes/${c}/items/${id}/tasks/${t.id}/private/activities`] = { nodes: s.activities };
    });
    // Forty seconds of quiet, so the script can be followed.
    const n = 8000 * 40, b = new Uint8Array(44 + n), v = new DataView(b.buffer), str = (at, s) => [...s].forEach((ch, i) => (b[at + i] = ch.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    fs[`classes/${c}/media/dense-sound`] = { kind: 'link', url: 'data:audio/wav;base64,' + btoa(s), duration: 40, size: 0, title: 'The Sunday walk', public: true };
    fs[`classes/${c}/mediaScripts/dense-sound`] = { script, aiGenerated: false };
    localStorage.mockfs = JSON.stringify(fs);
  }, { c: demo.classId, id, density, style, tasks: only ? TASKS.filter((t) => only.includes(t.id)) : TASKS, script: SCRIPT });
  return id;
}
