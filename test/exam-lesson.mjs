// A sample Exam Prep lesson, all our own words, for looking at the style (test/exam-look.mjs): a long
// reading text with four kinds of question, a listening form, a writing task with a chart and a cue card.
const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks: marks.map((type) => ({ type })) } : {}) });
const inline = (c) => c.filter((x) => x !== '').map((x) => (typeof x === 'string' ? text(x) : x));
const p = (...c) => ({ type: 'paragraph', content: inline(c) });
const h = (t, level = 3) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const b = (t) => text(t, ['bold']);
const doc = (...content) => ({ type: 'doc', content });
const list = (type, rows) => ({ type, content: rows.map((c) => ({ type: 'listItem', content: [p(...[c].flat())] })) });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const choice = (id, options, correct, display = 'radio') => ({ type: 'choice', attrs: { id, options, correct, display } });
const mcq = (id, prompt, options, correct) => ({ type: 'mcq', attrs: { id, prompt, options, correct } });
const pq = (id, kind, data) => ({ type: 'pq', attrs: { id, kind, data } });
const row = (type, ...cells) => ({ type: 'tableRow', content: cells.map((c) => ({ type, content: [p(...[c].flat())] })) });
const box = (style, label, content, meta = '') => ({ type: 'textBox', attrs: { style, tone: 'grey', label, meta, side: 'left', symbol: '', numbering: 'none', width: 'full', src: '' }, content });
const TFNG = ['True', 'False', 'Not given'];

export const PASSAGE = [
  ['A', 'For most of the last century, the flat roofs of Hallam Quay were places nobody visited. They held water tanks, broken aerials and the occasional pigeon. Then, in 2009, a retired bus driver named Odile Marsh carried twelve buckets of soil up five flights of stairs and planted beans. Her neighbours thought she was wasting her time. By the end of that summer, most of them were asking for a bucket of their own.'],
  ['B', 'There are now more than three hundred roof gardens in the district, and their effect is easier to measure than to see. Sensors placed by the city’s water office show that a planted roof holds back about half of the rain that falls on it. In a storm, that delay matters: the drains under Hallam Quay were built for a town a third of its present size.'],
  ['C', 'The gardens have changed the air as well. On a still afternoon in July, a bare roof can be twenty degrees hotter than the street below it. A planted one is rarely more than four degrees warmer. Residents on the top floors say that they have stopped using their fans, although the city has not yet studied how much electricity this saves.'],
  ['D', 'Not everyone is convinced. Wet soil is heavy, and engineers turned down one roof in every five that was offered to the scheme. Insurance costs more, and somebody has to climb the stairs with a watering can in August. Marsh, now eighty-one, is impatient with these complaints. “A garden is work,” she says. “That is rather the point of it.”'],
  ['E', 'What happens next depends on a vote in the spring. The council would like every new building with a flat roof to carry plants from the first day. Builders argue that this would add to the price of homes that are already hard to afford. Both sides agree on one thing: nobody will be able to call the roofs empty again.'],
];
const passage = () => box('paper', 'The gardens above Hallam Quay', PASSAGE.map(([l, t]) => p(b(l + '  '), t)));

export const TASKS = [
  { id: 'x1', title: 'The gardens above Hallam Quay', instrDoc: doc(p('Read the text and answer the questions.')), layout: 'two', content: [
    passage(), { type: 'columnBreak' },
    h('Are these statements true, false or not given?'),
    ...[['Odile Marsh’s neighbours liked her idea from the start.', 1], ['The drains were made for a smaller town.', 0], ['Residents have measured how much electricity they save.', 2], ['Some roofs were not strong enough for a garden.', 0]]
      .map(([t, k], i) => p(t + ' ', choice('x1t' + i, TFNG, k))),
    h('Complete the summary'),
    p('Write ', b('ONE WORD ONLY'), ' from the text in each gap.'),
    p('A planted roof slows down ', gap('x1g1', 'rain'), ' water, so the city’s ', gap('x1g2', 'drains'), ' can manage in a storm. The council wants plants on every new ', gap('x1g3', 'building'), ' with a flat roof, but this could raise the ', gap('x1g4', 'price'), ' of homes.'),
  ] },
  { id: 'x2', title: 'Choose the headings', instrDoc: doc(p('Look at the text in Part 1 again. Choose the best heading for each paragraph. There are ', b('TWO'), ' extra headings.')), content: [
    { type: 'match', attrs: { id: 'x2m', pairs: [
      { left: 'Paragraph A', right: 'A small beginning' }, { left: 'Paragraph B', right: 'Help for an old system' }, { left: 'Paragraph C', right: 'Cooler homes' },
      { left: 'Paragraph D', right: 'Reasons to say no' }, { left: 'Paragraph E', right: 'A decision to come' }], extras: ['Food for the whole city', 'The best plants to choose'] } },
  ] },
  { id: 'x3', title: 'Writer and residents', instrDoc: doc(p('Choose the best answer, ', b('A'), ', ', b('B'), ', ', b('C'), ' or ', b('D'), '. Then match each opinion to a person.')), content: [
    mcq('x3a', 'Why does the writer mention the size of the town?', ['to show that more people want gardens', 'to explain why heavy rain is a problem', 'to compare it with other cities', 'to argue against new buildings'], 1),
    mcq('x3b', 'What does Odile Marsh think about the hard work?', ['It should be shared by everybody.', 'It is a reason to stop.', 'It is part of what makes a garden worth having.', 'It gets easier with age.'], 2),
    pq('x3c', 'matching', { options: ['A', 'B', 'C'], names: ['a council officer', 'a builder', 'an engineer'], statements: [
      { text: 'New homes will cost more.', answer: 1 }, { text: 'Some roofs cannot carry the weight.', answer: 2 }, { text: 'Plants should be there from the first day.', answer: 0 }] }),
  ] },
  { id: 'x4', title: 'Joining the roof garden club', instrDoc: doc(p('Listen to a phone call. Complete the form. Write ', b('NO MORE THAN TWO WORDS AND/OR A NUMBER'), ' in each gap.')), content: [
    { type: 'media', attrs: { media: 'exam-sound', kind: 'audio', title: 'A phone call to the club', scriptMode: 'off' } },
    { type: 'table', attrs: { lines: 'all' }, content: [
      row('tableHeader', 'Membership form', 'Details'),
      row('tableCell', 'Name', ['Daniel ', gap('x4a', 'Farrow')]), row('tableCell', 'Address', [gap('x4b', '46'), ' Mill Street']), row('tableCell', 'Phone', '01632 960 417'),
      row('tableCell', 'Wants to grow', ['tomatoes and ', gap('x4c', 'herbs')]), row('tableCell', 'Free on', [gap('x4d', 'Thursday evenings')]), row('tableCell', 'Pays by', [gap('x4e', 'bank card')])] },
    box('info', 'Before you listen', [p('Read the form. Decide what kind of word goes in each gap: a name, a number, a day.')]),
  ] },
  { id: 'x5', title: 'Writing about a chart', instrDoc: doc(p('You should spend about 20 minutes on this task. Write at least ', b('150 words'), '.')), content: [
    box('box', '', [p(b('The chart shows how people in one city used their roof gardens in 2015 and in 2025.')), p(b('Summarise the information. Choose the main points and make comparisons.'))]),
    { type: 'chart', attrs: { id: 'x5f', caption: '', figure: { kind: 'chart', chart: 'bars', title: 'How people used their roof gardens (%)', categories: ['Growing food', 'Relaxing', 'Meeting friends', 'Keeping bees'], unit: '%', min: 0, max: 60, step: 10, showValues: false,
      series: [{ name: '2015', values: [52, 24, 18, 2], color: '#443a40' }, { name: '2025', values: [38, 31, 44, 9], color: '#b9c0ad' }] } } },
    { type: 'writing', attrs: { id: 'x5w', prompt: '', minWords: 150, maxWords: 190 } },
  ] },
  { id: 'x6', title: 'Speaking: a long turn', instrDoc: doc(p('Talk about the topic on the card for one to two minutes. You have one minute to think about what you want to say.')), content: [
    { type: 'cueCards', attrs: { id: 'x6c', layout: 'cards', print: 'inline', cards: [{ id: 'c1', kicker: '', title: '', text: 'Describe a place outdoors where you like to spend time.\nYou should say:', points: ['where it is', 'when you go there', 'what you do there'], close: 'and explain why the place is important to you.', note: 'You can make some notes before you speak.' }] } },
    h('Then discuss'),
    list('orderedList', ['Do people in your country spend enough time outdoors?', 'Who should pay for parks and gardens in a city?', 'How might cities look different in fifty years?']),
  ] },
];

/** Puts the lesson in the demo class. Runs from the page's own stand-in store. */
export async function seedExam(page, demo, { density = 'cozy', style = 'exam', id = 'exam-look', exam = false, only } = {}) {
  await page.evaluate(async ({ c, id, density, style, exam, tasks }) => {
    const { splitKey } = await import('/src/lib/questions.ts');
    const fs = JSON.parse(localStorage.mockfs), at = `classes/${c}/items/${id}`;
    for (const k of Object.keys(fs)) if (k.startsWith(at)) delete fs[k];
    fs[`classes/${c}`].lessonStyle = style;
    fs[at] = { type: exam ? 'exam' : 'lesson', title: 'Gardens in the sky', order: 640, hidden: false, locked: false, mode: 'online', density, taskCount: tasks.length, createdAt: Date.now(), ...(exam ? { exam: { minutes: 60 } } : {}) };
    tasks.forEach((t, i) => {
      const s = splitKey({ type: 'doc', content: [...t.content, { type: 'paragraph' }] });
      const words = (n) => n.text ?? (n.content ?? []).map(words).join('');
      fs[`${at}/tasks/${t.id}`] = { kind: 'task', title: t.title, instructions: words(t.instrDoc), instrDoc: t.instrDoc, ...(t.layout ? { layout: t.layout } : {}), order: i, hidden: false, locked: false, content: s.content };
      fs[`${at}/tasks/${t.id}/private/key`] = s.key;
    });
    const n = 8000 * 20, bytes = new Uint8Array(44 + n), v = new DataView(bytes.buffer), str = (o, s) => [...s].forEach((ch, i) => (bytes[o + i] = ch.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true); bytes.fill(128, 44);
    let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    fs[`classes/${c}/media/exam-sound`] = { kind: 'link', url: 'data:audio/wav;base64,' + btoa(s), duration: 20, size: 0, title: 'A phone call to the club', public: true };
    localStorage.mockfs = JSON.stringify(fs);
  }, { c: demo.classId, id, density, style, exam, tasks: only ? TASKS.filter((t) => only.includes(t.id)) : TASKS });
  return id;
}
