// The reading looks in the app: adding and typing, their settings, learners, paper and Collab.
import { LOOKS, EMAIL_WINDOW, OLD_SPEECH } from './reading-looks-fixture.mjs';
import { onDevice } from './as-learner.mjs';

const NAMES = { feature: 'Magazine feature', cutting: 'Newspaper cutting', interview: 'Interview', profiles: 'People profiles', quiz: 'Magazine quiz', review: 'Review', guide: 'City guide', postcard: 'Postcard', ads: 'Small ads', menu: 'Café menu' };
const LINES = { feature: 'The boat left at six.', cutting: 'The boat left at six.', interview: 'Why boats?', profiles: 'Mina', quiz: 'You see a boat. You…', review: 'The boat left at six.', guide: 'Take the boat', postcard: 'The boat left at six.', ads: 'Boat for sale', menu: 'Fish' };

/** A lesson with one task holding these blocks. */
async function lesson(s, BASE, content, more = {}) {
  const id = 'looks' + Math.random().toString(36).slice(2, 8);
  await s.p.evaluate(({ c, id, content, more }) => {
    const fs = JSON.parse(localStorage.mockfs);
    if (more.style) fs[`classes/${c}`].lessonStyle = more.style;
    fs[`classes/${c}/items/${id}`] = { type: 'lesson', title: 'Reading looks', order: 640, hidden: false, locked: false, mode: 'online', density: more.density ?? 'cozy', taskCount: 1, createdAt: Date.now() };
    fs[`classes/${c}/items/${id}/tasks/t1`] = { kind: 'task', title: 'Read', instructions: 'Read the text.', order: 0, hidden: false, locked: false, content: { type: 'doc', content } };
    localStorage.mockfs = JSON.stringify(fs);
  }, { c: s.demo.classId, id, content, more });
  await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${id}`);
  return id;
}
const saved = (s, id) => s.p.evaluate(({ c, id }) => JSON.parse(localStorage.mockfs)[`classes/${c}/items/${id}/tasks/t1`].content.content, { c: s.demo.classId, id });
async function until(what, f, wrong) { for (let i = 0; i < 60; i++) { if (await f()) return; await what.waitForTimeout(250); } throw Error(wrong); }
const field = (p) => p.locator('.frame-body .ProseMirror').first();
const words = (n) => (n.text ?? '') + (n.content ?? []).map(words).join(' ');

export const readingLooksJourneys = (session, BASE, slash) => ({
  'Reading looks: each one is added by its name, typed in and kept, and the Reading group shows them all as they look': async (b) => {
    const s = await session(b), { p } = s;
    const id = await lesson(s, BASE, [{ type: 'paragraph' }]);
    await field(p).locator('p').last().click();
    await p.getByRole('button', { name: 'Add to task', exact: true }).first().click();
    await p.getByRole('dialog').getByText('Messages, magazines, menus').click();
    for (const style of Object.keys(NAMES)) await p.locator(`.gallery-pic[data-preview="read-${style}"] .tbox.s-${style}`).waitFor({ state: 'attached' }).catch(() => { throw Error(`${NAMES[style]} has no picture of itself in the Add window.`); });
    if (await p.getByRole('dialog').getByText('Speech bubble', { exact: true }).count()) throw Error('A new speech bubble should not be offered.');
    await p.keyboard.press('Escape');
    if (await p.getByRole('dialog').count()) await p.keyboard.press('Escape');
    for (const [style, name] of Object.entries(NAMES)) {
      await lesson(s, BASE, [{ type: 'paragraph' }]).then((x) => { s.at = x; });
      await field(p).locator('p').last().click();
      await slash(p, name.toLowerCase());
      const box = field(p).locator(`.tbox.s-${style}`);
      await box.waitFor();
      // Clicking a line and typing writes in it: no window opens first.
      await box.locator('.tbox-content :is(p, .bx-l)').first().click();
      await p.keyboard.type(LINES[style]);
      if (await box.locator('textarea.box-input[aria-label]').count()) {
        const head = box.locator('.bx-head textarea').first();
        if (await head.count()) await head.fill('A new headline');
      }
      await until(p, async () => { const n = (await saved(s, s.at)).find((x) => x.type === 'textBox'); return n?.attrs.style === style && words(n).includes(LINES[style]) && (style === 'ads' || [n.attrs.label, n.attrs.meta].includes('A new headline')); }, `${name}: the text was not saved.`);
      await p.reload();
      await p.locator(`.tbox.s-${style}`).first().getByText(LINES[style]).first().waitFor();
    }
    return s;
  },
  'Reading looks: Enter goes from line to line, a new question comes after the last, and changing the style keeps the words': async (b) => {
    const s = await session(b), { p } = s;
    const id = await lesson(s, BASE, [LOOKS.menu, { type: 'paragraph' }]);
    const box = field(p).locator('.tbox.s-menu');
    await box.getByText('Coffee').click(); await p.keyboard.press('End'); await p.keyboard.press('Enter');
    await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('Juice'); await p.keyboard.press('Enter'); await p.keyboard.type('3');
    const menu = async () => (await saved(s, id)).find((x) => x.type === 'textBox');
    await until(p, async () => { const c = (await menu()).content.at(-1).content.map((n) => [n.attrs.as, words(n)]); const at = c.findIndex(([as, w]) => as === 'dish' && w === 'Juice'); return at > 0 && c.slice(at).some(([as, w]) => as === 'price' && w === '3'); }, 'A new dish and its price should be typed one after the other.');
    await p.keyboard.press('Control+z');
    await p.keyboard.type('4');
    const panel = p.locator('.el-panel').first(); await panel.waitFor();
    await panel.getByRole('radio', { name: '€', exact: true }).click();
    await until(p, async () => (await menu()).attrs.more?.currency === '€', 'The menu’s sign was not kept.');
    // “Add a section” is one of the element's own actions now: at the top of its settings (and on its small bar),
    // not a button under the list in the panel or on the text itself.
    if (await field(p).locator('.tbox button', { hasText: 'Add a section' }).count()) throw Error('“Add a section” stands on the text.');
    await p.locator('.el-win').first().getByRole('button', { name: 'Add a section', exact: true }).click();
    await until(p, async () => (await menu()).content.length === 4, 'Add a section did not add one.');
    const style = p.locator('.el-bsel[aria-label="Style"]').first();
    await style.click();
    await p.getByRole('option', { name: 'City guide' }).waitFor();
    if (await p.getByRole('option', { name: 'Speech bubble' }).count()) throw Error('A speech bubble should not be offered for another box.');
    await p.getByRole('option', { name: 'Interview', exact: true }).click();
    await until(p, async () => { const n = await menu(); return n.attrs.style === 'interview' && ['Porridge', 'Juice', 'Drinks', 'English breakfast or green'].every((w) => words(n).includes(w)); }, 'Changing the style lost some of the menu’s words.');
    return s;
  },
  'Reading looks as a learner: every word and no empty places, a quiz to talk about, a postcard to turn over, and an old speech bubble as it was': async (b) => {
    const s = await session(b), { p } = s;
    const bare = structuredClone(LOOKS.feature); bare.attrs.src = ''; bare.attrs.more = null; bare.attrs.meta = '';
    const people = structuredClone(LOOKS.profiles); people.content[0].attrs.src = '';
    await lesson(s, BASE, [...Object.values(LOOKS), EMAIL_WINDOW, OLD_SPEECH, bare, people]);
    await p.locator('.tbox.s-feature').first().waitFor();
    await p.getByRole('button', { name: 'As a learner', exact: true }).first().click();
    const device = await onDevice(p), page = device.locator('.task-body').last();
    await page.locator('.tbox.s-quiz').first().waitFor();
    if (await page.locator('.bx-add-photo, .bx-more, textarea.box-input, .bx-wait').count()) throw Error('Learners see something meant for teachers.');
    if (await page.locator('.s-feature').last().locator('.bx-photo, .bx-intro, .bx-chip').count()) throw Error('An empty photo or introduction shows to learners.');
    const said = await page.innerText();
    for (const w of ['Porridge', '£4.00', 'from £2.50', 'Kofi', 'Ride the old tram', 'An old speech bubble.']) if (!said.toLowerCase().includes(w.toLowerCase())) throw Error(`Learners don’t see “${w}”.`);
    if (!(await page.locator('.tbox.s-speech.right, .tbox.s-speech').count())) throw Error('The old speech bubble lost its look.');
    const quiz = page.locator('.tbox.s-quiz').first();
    for (const w of ['listen to the end.', 'ask questions.']) await quiz.getByRole('button', { name: w }).click();
    if (await quiz.getByRole('button', { name: 'ask questions.' }).getAttribute('aria-pressed') !== 'true') throw Error('A chosen answer should show as chosen.');
    if (await quiz.locator('.bx-result.is-best').count() !== 1 || !/notice small things/.test(await quiz.locator('.bx-result.is-best').innerText())) throw Error('“Mostly a” should stand out.');
    const card = page.locator('.bx-wrap', { has: device.locator('.s-postcard') }).first();
    if (!(await card.innerText()).includes('Dear Grandma')) throw Error('The postcard should show its message.');
    await card.getByRole('button', { name: 'Turn it over' }).click();
    if (!(await card.innerText()).includes('Cornwall') || (await card.innerText()).includes('Dear Grandma')) throw Error('The postcard did not turn over.');
    // A phone: nothing wider than the screen.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(400);
    const wide = await p.evaluate(() => { const scroll = document.querySelector('.task-body').parentElement; return { page: document.documentElement.scrollWidth, out: [...document.querySelectorAll('.bx-wrap')].filter((x) => x.scrollWidth > x.clientWidth + 6 && getComputedStyle(x).overflowX === 'visible').map((x) => x.firstElementChild.className) }; });
    if (wide.page > 390) throw Error('The reading looks scroll sideways on a phone: ' + JSON.stringify(wide));
    return s;
  },
  'Reading looks on paper: every word prints in Cozy and Dense and in the lesson styles, nothing is split and no board or tint is printed': async (b) => {
    const s = await session(b), { p } = s;
    for (const [density, style] of [['cozy'], ['dense'], ['cozy', 'young'], ['cozy', 'exam'], ['dense', 'exam']]) {
      const html = await p.evaluate(async ({ looks, density, style }) => {
        const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
        return worksheetHtml('Reading looks', looks.map((box, i) => ({ kind: 'task', task: flattenTask({ title: 'Read ' + i, instructions: 'Read the text.', content: { type: 'doc', content: [box] } }) })), { header: true, key: false, paper: 'A4', density, columns: density === 'dense' ? 2 : 1, accent: '#5b6b46', media: {}, ...(style ? { lessonStyle: style } : {}) });
      }, { looks: [...Object.values(LOOKS), EMAIL_WINDOW, OLD_SPEECH], density, style });
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } });
      await out.goto(`${BASE}/dev.html`); await out.setContent(html);
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      const saw = await out.evaluate(() => {
        const text = document.body.innerText.toLowerCase();
        const boxes = [...document.querySelectorAll('.page .bx-wrap')];
        const cut = boxes.filter((x) => { const a = x.getBoundingClientRect(), g = x.closest('.page').getBoundingClientRect(); return a.bottom > g.bottom || a.right > g.right + 1; }).map((x) => x.firstElementChild.className);
        const shade = [...document.querySelectorAll('.page .bx, .page .bx-part, .page .bx-cut, .page .bx-back')].filter((x) => { const c = getComputedStyle(x).backgroundColor; return !/rgba\(.*, 0\)|rgb\(255, 255, 255\)/.test(c) && c !== 'transparent'; }).map((x) => x.className);
        const body = [...document.querySelectorAll('.page .bx .tbox-body p:not(.bx-title)')].map((x) => getComputedStyle(x).fontFamily).filter((f) => /Caveat|Old Standard|Playfair/.test(f));
        return { n: boxes.length, cut, shade, body, teacher: document.querySelectorAll('.bx-add-photo, .bx-more, .bx-turn, .bx-wait').length, missing: ['the town that switched off', 'nearly threw it back', 'ten times', 'the sunrise', 'you notice small things', 'worth it', 'custard tart', 'dear grandma', 'lost cat', '£4.00', 'an old speech bubble'].filter((w) => !text.includes(w)) };
      });
      await out.close();
      const at = `${density}${style ? ', ' + style : ''}: ${JSON.stringify(saw)}`;
      if (saw.n < 10 || saw.missing.length) throw Error('Some words don’t print, ' + at);
      if (saw.cut.length) throw Error('A reading text is cut off, ' + at);
      if (saw.shade.length || saw.teacher) throw Error('A shaded area or an editing button prints, ' + at);
      if (saw.body.length) throw Error('The text itself prints in a display font, ' + at);
    }
    return s;
  },
  'Line numbers in a reading text stand beside every fifth line, as a learner and on paper, and count on over a page': async (b) => {
    const s = await session(b), { p } = s;
    const say = (t) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] }), long = 'We left the harbour at six in the morning while the town was still asleep, and only a few people stood on the quay to say goodbye. ';
    const part = [say(long.repeat(3)), { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'A new day' }] }, say('Short.'), say(long.repeat(4))];
    const text = (style, n = 1) => ({ type: 'textBox', attrs: { style, tone: 'grey', label: 'At sea', meta: '', side: 'left', symbol: '', numbering: 'lines' }, content: Array.from({ length: n }, () => part).flat() });
    // Counted another way: a new line starts where a word is lower than the one before it.
    const wrong = () => {
      const texts = {}, out = [];
      document.querySelectorAll('.ln-wrap').forEach((w, i) => (texts[w.dataset.ln ?? i] ??= []).push(w));
      for (const parts of Object.values(texts)) {
        const lines = [], nums = [];
        for (const w of parts) {
          let last = -1e9;
          for (const walk = document.createTreeWalker(w.querySelector('.ln-text'), NodeFilter.SHOW_TEXT); walk.nextNode();) for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
            const r = document.createRange(); r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + 1);
            const at = r.getBoundingClientRect(), y = (at.top + at.bottom) / 2;
            if (at.height && y > last + 9) { lines.push(y); last = y; }
          }
          for (const n of w.querySelectorAll('.ln-gutter span')) { const at = n.getBoundingClientRect(); nums.push([+n.textContent, (at.top + at.bottom) / 2]); }
        }
        if (nums.length !== Math.floor(lines.length / 5)) out.push(`${nums.length} numbers for ${lines.length} lines`);
        nums.forEach(([n, y], i) => { if (n !== (i + 1) * 5 || Math.abs(lines[n - 1] - y) > 4) out.push(`${n} is ${Math.round(y - lines[n - 1])} px from its line`); });
      }
      return { texts: Object.keys(texts).length, parts: document.querySelectorAll('.ln-wrap').length, out };
    };
    const styles = ['paper', 'box', 'email', 'feature', 'cutting'];
    const lettered = [['email', { look: 'window' }], ['email', { look: 'simple' }], ['browser']].map(([k, more = null]) => { const b = text(k); return { ...b, attrs: { ...b.attrs, numbering: 'paras', more } }; });
    await lesson(s, BASE, [...styles.map((k) => text(k)), ...lettered]);
    await p.locator('.tbox.s-paper').first().waitFor();
    await p.getByRole('button', { name: 'As a learner', exact: true }).first().click();
    let device;
    for (const kind of ['laptop', 'phone']) {
      if (kind === 'phone') { await p.getByRole('button', { name: /Change the device$/ }).first().click(); await p.getByRole('menu').getByText('Phone', { exact: true }).click(); await p.locator('.dv-body.is-phone').waitFor(); }
      device = await onDevice(p);
      await until(p, async () => { const saw = await device.evaluate(wrong); return saw.texts === styles.length && !saw.out.length; }, `A line number is beside the wrong line on a ${kind}`);
    }
    // A paragraph's letter is 26 px before it: it needs that much room, and a little more, inside the box.
    const room = await device.evaluate(() => [...document.querySelectorAll('.task-body .num-paras .tbox-body > :is(p, .para)')].map((e) => Math.round(e.getBoundingClientRect().left - e.closest('.tbox').getBoundingClientRect().left)));
    if (room.length < lettered.length || room.some((x) => x < 38)) throw Error('Paragraph letters touch the edge of an email or a web page: ' + room);
    for (const [density, size, style] of [['cozy'], ['dense'], ['cozy', 'xl'], ['cozy', 'normal', 'exam']]) {
      const html = await p.evaluate(async ({ boxes, density, size, style }) => {
        const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
        return worksheetHtml('Lines', boxes.map((box) => ({ kind: 'task', task: flattenTask({ title: 'Read', instructions: 'Read the text.', content: { type: 'doc', content: [box] } }) })), { header: true, key: false, paper: 'A4', density, columns: density === 'dense' ? 2 : 1, accent: '#5b6b46', media: {}, ...(size ? { size } : {}), ...(style ? { lessonStyle: style } : {}) });
      }, { boxes: [text('paper', 6), ...styles.map((k) => text(k))], density, size, style });
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } });
      await out.goto(`${BASE}/dev.html`); await out.setContent(html);
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      const saw = await out.evaluate(wrong);
      await out.close();
      if (saw.texts !== styles.length + 1 || saw.parts <= saw.texts || saw.out.length) throw Error(`Line numbers on paper, ${[density, size, style].filter(Boolean).join(', ')}: ${JSON.stringify(saw)}`);
    }
    return s;
  },
  'A lesson plan: a framework keeps the stages typed, and one Undo takes only the framework back': async (b) => {
    const s = await session(b), { p } = s;
    const id = await lesson(s, BASE, [{ type: 'tt', attrs: { kind: 'plan', mode: 'template', data: {} } }, { type: 'paragraph' }]);
    const stages = async () => { const d = (await saved(s, id)).find((n) => n.type === 'tt').attrs.data; return [0, 1, 2, 3, 4].map((i) => d[`s${i}.stage`] ?? ''); };
    await field(p).locator('.tt-plan .c-stage').first().getByRole('textbox').click(); await p.keyboard.type('My warmer');
    await until(p, async () => (await stages())[0] === 'My warmer', 'The stage typed was not saved.');
    await field(p).getByRole('button', { name: 'PPP', exact: true }).click();
    await until(p, async () => { const x = await stages(); return x[0] === 'My warmer' && x.slice(1).every(Boolean); }, 'The framework should fill the empty stages and keep the one typed.');
    await p.keyboard.press('ControlOrMeta+z');
    await until(p, async () => { const x = await stages(); return x[0] === 'My warmer' && !x.slice(1).some(Boolean); }, 'One Undo should take back the framework, not what was typed.');
    return s;
  },
  'Reading looks in a Collab document: added from the menu, typed in and kept': async (b) => {
    const s = await session(b), { p } = s;
    const id = await p.evaluate(async () => {
      const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { saveStart } = await import('/src/lib/fileStore.ts');
      const id = await newSharedDoc({ uid: 'teacher1', name: 'Test teacher' }, 'doc', 'Places'); await saveStart(id, '<p>Our town</p><p></p>'); return id;
    });
    await p.goto(`${BASE}/doc/${id}`);
    const doc = p.locator('.cd-doc .ProseMirror').first();
    await doc.getByText('Our town').click(); await p.keyboard.press('End'); await p.keyboard.press('Enter');
    await slash(p, 'city guide');
    const box = doc.locator('.tbox.s-guide'); await box.waitFor();
    await box.locator('.bx-head textarea').fill('Porto');
    await box.locator('.bx-title').first().click(); await p.keyboard.type('Cross the bridge'); await p.keyboard.press('Enter'); await p.keyboard.type('Walk over the river at night.');
    await p.waitForTimeout(2500);
    await p.reload();
    const again = p.locator('.cd-doc .ProseMirror .tbox.s-guide').first(); await again.waitFor();
    if (await again.locator('.bx-head textarea').inputValue() !== 'Porto' || !/Cross the bridge[\s\S]*Walk over the river/i.test(await again.innerText())) throw Error('The city guide was not kept in the document.');
    return s;
  },
});
