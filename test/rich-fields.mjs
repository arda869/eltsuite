// Formatted words in an element's own fields (src/editor/richWords.ts): a word made bold in a matching
// side, a column of words, a clock's prompt… survives saving (the answer key split and merged back),
// shows bold as a learner, and prints bold on paper. The plain words stay where they were, so marking
// still reads them, and a learner's copy never tells a distractor from an answer by its marks.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = process.env.RICH_PORT || '5851';
const base = process.env.STYLE_BASE || `http://127.0.0.1:${port}`;
const server = process.env.STYLE_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'inherit' });

const b = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }] });
// Words with one bold word among them.
const some = (before, bold, after = '') => ({ type: 'doc', content: [{ type: 'paragraph', content: [...(before ? [{ type: 'text', text: before }] : []), { type: 'text', text: bold, marks: [{ type: 'bold' }] }, ...(after ? [{ type: 'text', text: after }] : [])] }] });
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pq = (id, kind, data, richWords) => ({ type: 'pq', attrs: { id, kind, data, richWords } });
const doc = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Match them.' }] },
    { type: 'match', attrs: { id: 'm1', pairs: [{ left: 'big', right: 'large' }, { left: 'fast', right: 'quick' }], extras: ['slow'], richWords: { 'left:big': b('big'), 'right:quick': b('quick'), 'right:slow': b('slow') } } },
    { type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'dropgap', attrs: { id: 'd1', answer: 'like' } }, { type: 'text', text: ' tea.' }] },
    { type: 'wordbank', attrs: { extras: ['hate'], richWords: { 'word:hate': b('hate') } } },
    pq('q1', 'fix', { sentence: 'She have a cat.', wrong: 'have', fixes: ['has'] }, { sentence: some('She ', 'have', ' a cat.') }),
    pq('q2', 'categorise', { cats: [{ name: 'Fruit', items: ['apple', 'pear'] }, { name: 'Tools', items: ['saw'] }] }, { 'cat:Fruit': b('Fruit'), 'item:pear': b('pear') }),
    pq('q3', 'sentences', { items: ['First this.', 'Then that.'] }, { 'item:Then that.': some('', 'Then', ' that.') }),
    pq('q4', 'odd', { words: ['cat', 'dog', 'car'], odd: 2, reason: false }, { 'word:car': b('car') }),
    pq('q5', 'gapped', { text: 'One. {{1}} Three.', removed: ['Two.'], extras: ['Four.'] }, { 'sent:Four.': b('Four.') }),
    pq('q6', 'matching', { options: ['A', 'B'], names: ['Anna', 'Ben'], statements: [{ text: 'Who likes tea?', answer: 1 }] }, { 'names.0': b('Anna'), 'st:Who likes tea?': some('Who likes ', 'tea', '?') }),
    pq('q7', 'transform', { first: 'I first came here.', keyWord: 'NEVER', before: 'I had', after: 'here before.', answers: ['never come'], min: 2, max: 3 }, { first: some('I ', 'first', ' came here.') }),
    pq('q8', 'highlight', { instruction: 'Tap the verbs.', text: 'I {{run}} fast.', penalty: true }, { instruction: some('Tap the ', 'verbs', '.') }),
    { type: 'clock', attrs: { id: 'ck1', mode: 'set', time: '', answer: '3:30', prompt: 'Show half past three.', step: 5, numbers: true, digital: false, richWords: { prompt: some('Show ', 'half past three', '.') } } },
    { type: 'subTask', attrs: { id: 'st1', instr: 'Read and answer.', richWords: { instr: some('', 'Read', ' and answer.') } }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Inside the part.' }] }] },
    { type: 'reveal', attrs: { label: 'Show the answer', richWords: { label: some('Show the ', 'answer') } }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hidden.' }] }] },
    { type: 'calendar', attrs: { id: 'cal1', mode: 'read', view: 'day', title: 'My busy week', slots: [], richWords: { title: some('My ', 'busy', ' week') } } },
    { type: 'timeline', attrs: { id: 'tl1', title: 'Past simple', sentence: 'I went home.', now: 600, showNow: true, ends: true, items: [], richWords: { title: some('', 'Past', ' simple'), sentence: some('I ', 'went', ' home.') } } },
    { type: 'diagram', attrs: { id: 'dg1', kind: 'flow', title: 'The steps', richWords: { title: some('The ', 'steps') } }, content: [{ type: 'diagramCell', attrs: { label: 'Start', richWords: { label: b('Start') } }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Go.' }] }] }, { type: 'diagramCell', attrs: { label: '' }, content: [{ type: 'paragraph' }] }] },
    { type: 'cueCards', attrs: { id: 'cue1', layout: 'cards', cards: [{ id: 'k1', kicker: 'Card A', title: 'A place you love', text: 'Describe it.', points: [], close: 'and say why.', note: '' }], richWords: { 'cue.k1.title': some('A place you ', 'love'), 'cue.k1.close': some('and say ', 'why', '.') } } },
    { type: 'paragraph', content: [{ type: 'picture', attrs: { id: 'pic1', src: PIXEL, size: 'm', tags: [{ id: 't1', x: 50, y: 50, text: 'The roof' }], richWords: { 'tags.t1': some('The ', 'roof') } } }] },
    { type: 'tt', attrs: { id: 'tt1', kind: 'analysis', title: 'Present perfect', mode: 'model', data: { target: 'I have been to Paris.', meaning: 'An experience.\nThe time is not important.' }, richWords: { title: some('Present ', 'perfect'), 'data.target': some('I ', 'have been', ' to Paris.'), 'data.meaning': { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'An ' }, { type: 'text', text: 'experience', marks: [{ type: 'bold' }] }, { type: 'text', text: '.' }, { type: 'hardBreak' }, { type: 'text', text: 'The time is not important.' }] }] } } } },
    { type: 'speakingPractice', attrs: { id: 'sp1', title: 'Plan a day out', scenario: 'You and a friend plan a day out.', focus: 'Ask for clarification.', learnerRole: 'A friend', partnerRole: 'Another friend', level: 'B1', seconds: 120, richWords: { title: some('Plan a ', 'day out'), scenario: some('You and a ', 'friend', ' plan a day out.'), learnerRole: b('A friend') } } },
    { type: 'paragraph', content: [{ type: 'text', text: 'Pick: ' }, { type: 'choice', attrs: { id: 'c1', options: ['yes', 'no'], correct: 0, multi: false, display: 'letters', optFeedback: ['', 'Look again.'], richWords: { 'feedback.1': some('Look ', 'again', '.') } } }] },
  ],
};

let browser;
try {
  if (server) {
    let ready = false;
    for (let i = 0; i < 120; i++) {
      if (await fetch(base).then((r) => r.ok, () => false)) { ready = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(ready, 'The test page did not start');
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const page = await browser.newPage();
  await page.goto(`${base}/test/lesson-style-check.html`);
  await page.waitForFunction(() => !!window.splitKey && !!window.mergeKey && !!window.flattenTask);

  // Saving: the learners' copy keeps the marks of what learners read, the key keeps the rest, and both
  // together give the teacher back exactly what they formatted.
  const saved = await page.evaluate((d) => {
    const { content, key } = window.splitKey(d);
    const byId = {};
    const walk = (n) => { if (n.attrs?.id) byId[n.attrs.id] = n.attrs; if (n.type === 'wordbank') byId.bank = n.attrs; (n.content ?? []).forEach(walk); };
    walk(content);
    const back = window.mergeKey(content, key);
    const again = {};
    const walk2 = (n) => { if (n.attrs?.id) again[n.attrs.id] = n.attrs.richWords ?? null; if (n.type === 'wordbank') again.bank = n.attrs.richWords ?? null; (n.content ?? []).forEach(walk2); };
    walk2(back);
    return { pub: byId, key, again, content };
  }, doc);
  assert.deepEqual(Object.keys(saved.pub.m1.richWords).sort(), ['left:big', 'right:quick', 'right:slow'], 'matching keeps its sides’ marks in the learners’ copy');
  assert.ok(saved.pub.q2.richWords['item:pear'] && saved.pub.q2.richWords['cat:Fruit'], 'categorise keeps its words’ marks');
  assert.ok(!JSON.stringify(saved.pub.c1 ?? {}).includes('Look again') && !JSON.stringify(saved.pub.c1 ?? {}).includes('again'), 'feedback for an option stays in the key');
  assert.ok(saved.key.c1.richWords['feedback.1'], 'the key keeps the option’s feedback with its marks');
  for (const [id, attrs] of Object.entries(saved.pub)) {
    if (!saved.key[id]) continue; // only questions have answers to keep apart
    const keys = Object.keys(attrs.richWords ?? {});
    assert.deepEqual(keys, [...keys].sort(), `${id}: the learners’ marks come in a fixed order`);
  }
  // Gapped text: the right sentence and the distractor share one list name, so marks tell nothing.
  assert.ok(Object.keys(saved.pub.q5.richWords).every((k) => k.startsWith('sent:')), 'gapped text keys tell no answer apart');
  for (const id of ['m1', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'ck1', 'bank', 'pic1', 'tt1', 'sp1']) {
    const before = id === 'bank' ? doc.content[3].attrs.richWords : (function find(n) { if (n.attrs?.id === id) return n.attrs.richWords; for (const c of n.content ?? []) { const r = find(c); if (r) return r; } return null; })(doc);
    assert.deepEqual(saved.again[id], before, `${id}: saving and opening again keeps the marks`);
  }

  // As a learner: the learners' copy shows the words in bold where the teacher made them bold.
  await page.evaluate((content) => { window.setTestTeacher(false); window.setFixture(content); }, saved.content);
  await page.waitForSelector('.match-q');
  const shown = await page.evaluate(() => {
    const bold = (sel) => [...document.querySelectorAll(sel + ' strong')].map((e) => e.textContent.trim());
    return {
      left: bold('.match-l'), right: bold('.match-right'), bank: bold('.word-bank'), fix: bold('.pq-fix-q .pq-tok'),
      cat: bold('.pq-col-head'), items: bold('.pq-pool'), sent: bold('.pq-sent-text'), odd: bold('.pq-odd-chip'), gapped: bold('.pq-options'),
      names: bold('.pq-mm-legend').filter((w) => !/^[A-Z]$/.test(w)), st: bold('.pq-mm-text'), first: bold('.pq-first'), instr: bold('.pq-hl-q .pq-instr'),
      clock: bold('.ck-prompt'), sub: bold('.st-band'), reveal: bold('.reveal-btn'),
      tag: bold('.pic-tag'), cal: bold('.cal-title strong'), tl: bold('.tl'), dg: bold('.dg'), cue: bold('.cue-face'),
      plainLeft: [...document.querySelectorAll('.match-l')].map((e) => e.textContent.trim()),
    };
  });
  assert.deepEqual(shown.left, ['big']);
  assert.deepEqual(shown.right.sort(), ['quick', 'slow']);
  assert.deepEqual(shown.bank, ['hate']);
  assert.deepEqual(shown.fix, ['have'], 'the word a learner taps keeps its marks');
  assert.deepEqual(shown.cat, ['Fruit']);
  assert.deepEqual(shown.items, ['pear']);
  assert.deepEqual(shown.sent, ['Then']);
  assert.deepEqual(shown.odd, ['car']);
  assert.deepEqual(shown.gapped, ['Four.']);
  assert.deepEqual(shown.names, ['Anna']);
  assert.deepEqual(shown.st, ['tea']);
  assert.deepEqual(shown.first, ['first']);
  assert.deepEqual(shown.instr, ['verbs']);
  assert.deepEqual(shown.clock, ['half past three']);
  assert.deepEqual(shown.sub, ['Read']);
  assert.deepEqual(shown.reveal, ['answer']);
  assert.deepEqual(shown.tag, ['roof'], 'a label on a picture keeps its marks');
  assert.deepEqual(shown.cal, ['busy']);
  assert.deepEqual(shown.tl, ['Past', 'went']);
  assert.deepEqual(shown.dg, ['steps', 'Start']);
  assert.deepEqual(shown.cue.filter((w) => w !== 'A place you love'), ['love', 'why'], 'a cue card keeps its title’s and last line’s marks');
  assert.deepEqual(shown.plainLeft, ['big', 'fast'], 'the words themselves are unchanged');

  // Marking still reads the plain words: a right answer scores in full.
  const score = await page.evaluate(({ content, key }) => window.scoreTask(window.questionIds(content), key, { q4: { pick: content.content.find((n) => n.attrs?.id === 'q4').attrs.data.words.indexOf('car') }, ck1: '3:30', c1: 0 }), { content: saved.content, key: saved.key });
  assert.ok(score.score >= 3, `plain words still mark: ${JSON.stringify(score)}`);

  // On paper: the same words print in bold, in the worksheet's own way.
  const html = await page.evaluate((d) => window.worksheetHtml('Rich fields', [{ kind: 'task', task: window.flattenTask({ title: 'Rich fields', instructions: 'Do it.', content: d }) }], { header: true, key: true, paper: 'A4', columns: 1 }), doc);
  for (const w of ['big', 'quick', 'slow', 'hate', 'have', 'Fruit', 'pear', 'Then', 'car', 'Four.', 'tea', 'first', 'verbs', 'half past three', 'Read', 'answer', 'busy', 'Past', 'went', 'steps', 'Start', 'love', 'why', 'roof', 'perfect', 'have been', 'experience', 'day out', 'friend', 'A friend']) {
    assert.ok(html.includes(`<b>${w}</b>`), `paper prints “${w}” in bold`);
  }
  // A training form's field on several lines keeps its line on paper as on screen.
  assert.ok(/<b>experience<\/b>\.(<br\s*\/?>|\n)The time/.test(html), 'a field’s lines stay apart on paper');
  console.log('rich fields: saved, shown as a learner and printed with their marks');
} finally {
  await browser?.close();
  server?.kill();
}
