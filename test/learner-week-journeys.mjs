// A learner's week, beside the classmates and the teacher it reaches. Journeys of test/smoke.mjs.
// WEEK_SHOTS=<folder>/ keeps pictures.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';
import { learner } from './rooms-journeys.mjs';

const shot = async (p, name) => { if (!process.env.WEEK_SHOTS) return; await p.bringToFront(); await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.WEEK_SHOTS}${name}.png` }); };
const kept = (p, re) => p.evaluate((re) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(re).test(k)).map(([path, v]) => ({ path, ...v })), re);

export const learnerWeekJourneys = ({ session, BASE, axe, out }) => ({
  'The class notebook: it says who sees it, My words holds my own words, and a learner can’t take the class’s page away': async (b) => {
    const s = await session(b), { p } = s;
    const mia = await learner(s, BASE, 'Mia', false); await mia.bringToFront(); await mia.goto(`${BASE}/notebook`); await mia.locator('.cnb-sheet').waitFor({ timeout: 60000 });
    await shot(mia, 'notebook-mia');
    await mia.getByText('Everyone in your class can see and change this.').waitFor({ timeout: 5000 });
    // Mia opened it first, so the app made its first page. It is the class's, not hers.
    await mia.locator('.cnb-sheet').click({ position: { x: 80, y: 120 } }); await mia.keyboard.type('reluctant - not wanting to do something'); await mia.getByRole('button', { name: 'Practise this word' }).click(); await mia.getByText('This word is in My words on your Home.').waitFor(); await shot(mia, 'notebook-word');
    const more = async (q, page) => { await q.locator('.cnb-page', { hasText: page }).click({ button: 'right' }); await q.getByRole('menu').waitFor(); const rows = await q.getByRole('menuitem').allInnerTexts(); return rows; };
    assert.ok(!(await more(mia, 'Class notes')).includes('Delete page'), 'a learner can delete the class’s page'); await mia.keyboard.press('Escape');
    // A page she makes is hers: deleted, and back with Undo.
    await mia.getByRole('button', { name: 'Add a page' }).click(); await mia.getByRole('textbox', { name: 'Page title' }).fill('My essay'); await mia.keyboard.press('Enter'); await mia.locator('.cnb-page', { hasText: 'My essay' }).waitFor();
    assert.ok((await more(mia, 'My essay')).includes('Delete page')); await mia.getByRole('menuitem', { name: 'Delete page' }).click(); await mia.locator('.cnb-page', { hasText: 'My essay' }).waitFor({ state: 'detached' });
    await shot(mia, 'notebook-undo'); await mia.locator('.cnb-gone').getByRole('button', { name: 'Undo' }).click(); await mia.locator('.cnb-page', { hasText: 'My essay' }).waitFor();
    await more(mia, 'My essay'); await mia.getByRole('menuitem', { name: 'Delete page' }).click(); await mia.locator('.cnb-gone').waitFor();
    // Her Home has her word; Leo's has none of it.
    await mia.goto(`${BASE}/`); await mia.locator('.lh-words').getByText('word to practise today').waitFor(); await shot(mia, 'home-mia');
    const leo = await learner(s, BASE, 'Leo'); await leo.bringToFront(); await leo.goto(`${BASE}/`); await leo.getByRole('heading', { name: /^Hello/ }).waitFor(); await leo.waitForTimeout(3000); await shot(leo, 'home-leo');
    assert.equal(await leo.locator('.lh-words-due').getByText('to practise today').count(), 0, 'Leo has Mia’s word as his own');
    // The teacher's bin says who.
    await p.bringToFront(); const d = s.demo ?? await p.evaluate(() => JSON.parse(localStorage.mockdemo)); await p.goto(`${BASE}/class/${d.classId}?tab=notebook`); await p.getByRole('button', { name: 'Bin' }).click(); await p.getByText(/Deleted by Mia/).waitFor(); await shot(p, 'notebook-bin');
    void kept; void seedPeople; void axe;
    return s;
  },
  'Messages: words typed with a picture go with it, from a learner and a teacher, and can be read': async (b) => {
    const s = await session(b), d = await seedPeople(s.p, BASE), mia = await learner(s, BASE, 'Mia', false), pocket = await learner(s, BASE, 'Mia');
    const tall = await mia.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), g = c.getContext('2d'); g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, 900, 1200); g.fillStyle = '#44403a'; g.font = '40px Georgia'; ['Unit 4: The weekend', '1  Last Saturday I ___ to the market.', '2  We ___ bread and apples.', '3  She ___ her cousin there.'].forEach((t, i) => g.fillText(t, 70, 120 + i * 110)); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; });
    const photo = { name: 'worksheet.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(tall, 'base64') };
    const said = async (p) => (await kept(p, `^chats/${d.miaChat}/msgs/`)).sort((a, b) => a.at - b.at).at(-1);
    for (const [p, who] of [[mia, 'Mia'], [s.p, 'the teacher'], [pocket, 'Mia on her phone']]) {
      const as = { Mia: 'mia', 'the teacher': 'teacher' }[who] ?? 'phone', send = () => (p === pocket ? box.getByRole('button', { name: 'Send' }).click() : p.keyboard.press('Enter'));
      await p.bringToFront(); await p.goto(`${BASE}/${p === s.p ? 'people' : 'messages'}?c=${d.miaChat}`); const box = p.locator('.chat-box'), words = box.locator('.ProseMirror').first(); await words.waitFor();
      const add = async () => { await words.evaluate((el, f) => { const dt = new DataTransfer(), bytes = Uint8Array.from(atob(f), (c) => c.charCodeAt(0)); dt.items.add(new File([bytes], 'worksheet.jpg', { type: 'image/jpeg' })); el.focus(); el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt })); }, tall); await box.locator('.pic-node img').waitFor(); await p.waitForTimeout(700); };
      // Under the picture, where the box is empty.
      await add(); const w = await box.locator('.chat-editor').boundingBox(), i = await box.locator('.pic-node').boundingBox(); await shot(p, `picture-box-${as}`);
      await p.mouse.click(w.x + w.width / 2, Math.min(w.y + w.height - 8, i.y + i.height + 8)); await p.keyboard.type(`Can you check this please? (${who})`); await shot(p, `picture-words-${as}`); await send();
      await p.locator('.chat-body').getByText(`Can you check this please? (${who})`).waitFor({ timeout: 8000 }); assert.equal((await said(p)).text.trim(), `Can you check this please? (${who})`);
      // With the picture pressed first, and straight after it was added.
      await add(); await box.locator('.pic-node img').click(); await p.keyboard.type(`My homework page (${who})`); assert.equal(await box.locator('.pic-node').count(), 1, 'the words took the picture’s place'); await box.getByRole('button', { name: 'Send' }).click(); await p.locator('.chat-body').getByText(`My homework page (${who})`).waitFor({ timeout: 8000 }); await shot(p, `picture-sent-${as}`);
    }
    void photo; return s;
  },
  'A learner’s own places: the language of their translations, what comes next in a lesson, what they got for it, and a class that has ended': async (b) => {
    const s = await session(b), { p } = s, d = await p.evaluate(() => JSON.parse(localStorage.mockdemo)), C = `classes/${d.classId}`;
    const mia = await learner(s, BASE, 'Mia', false);
    const change = (path, v) => p.evaluate(({ path, v }) => { const fs = JSON.parse(localStorage.mockfs); fs[path] = { ...fs[path], ...v }; localStorage.mockfs = JSON.stringify(fs); }, { path, v });
    // Two lessons: one she has started (the first task is done), one her teacher has marked.
    await p.evaluate((C) => {
      const fs = JSON.parse(localStorage.mockfs), [path, me] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName.startsWith('Mia')), uid = path.slice(6), story = 'Last summer we go to the sea with my family and it was beautiful.';
      for (const k in fs) if (k.startsWith('sessions/') || k.startsWith(`${C}/items/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
      const gap = (id) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'gap', attrs: { id } }, { type: 'text', text: ' home.' }] }] });
      const item = (id, title, tasks) => { fs[`${C}/items/${id}`] = { type: 'lesson', title, topicId: null, order: 1, hidden: false, locked: false, schedule: null, taskCount: tasks.length, createdAt: Date.now() }; tasks.forEach((t, order) => { fs[`${C}/items/${id}/tasks/${t.id}`] = { kind: 'task', title: t.title, instructions: 'Do the task.', order, hidden: false, locked: false, content: t.content }; fs[`${C}/items/${id}/tasks/${t.id}/private/key`] = t.key ?? { x: { kind: 'gap', answers: ['went'] } }; }); };
      const answer = (itemId, taskId, v) => { fs[`${C}/answers/${taskId}_${uid}`] = { itemId, taskId, learnerId: me.learnerId, learnerUid: uid, checked: true, submittedAt: Date.now() - 36e5, score: 1, total: 1, ...v }; };
      item('go', 'Half done', [{ id: 'g1', title: 'The first', content: gap('x') }, { id: 'g2', title: 'The second', content: gap('x') }, { id: 'g3', title: 'The third', content: gap('x') }]); answer('go', 'g1', { responses: { x: 'went' } });
      item('past', 'All done', [{ id: 'w1', title: 'A day out', content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', lines: 5 } }] }, key: { w: { kind: 'writing' } } }]);
      answer('past', 'w1', { responses: { w: story }, score: 0, total: 0, marks: { w: { score: 8, max: 10, comment: 'A lovely story.' } } });
      fs[`${C}/annotations/a1`] = { itemId: 'past', taskId: 'w1', target: 'answer', qid: 'w', learnerUid: uid, start: 15, end: 17, quote: 'go', kind: 'comment', visibility: 'private', replies: [{ by: 'teacher1', name: 'Arda', text: 'In the past: went.', at: Date.now(), teacher: true }] };
      fs[C] = { ...fs[C], teacherName: 'Arda' }; localStorage.mockfs = JSON.stringify(fs);
    }, C);
    // Home says whose class it is. Carry on is the task to do next.
    await mia.bringToFront(); await mia.goto(`${BASE}/`); await mia.getByText('Your teacher: Arda').waitFor(); await mia.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 8000 }).catch(() => {}); await shot(mia, 'home-teacher');
    await mia.locator('.lh-carry', { hasText: 'Half done' }).click(); await mia.locator('.task-row.on', { hasText: 'The second' }).waitFor(); assert.equal(new URL(mia.url()).pathname, '/learn/go');
    // What she got is beside the lesson, and opens the page at its end.
    await mia.goto(`${BASE}/`); const row = mia.locator('.lh-past li', { hasText: 'All done' }); await row.getByText('8 of 10 points').waitFor(); await shot(mia, 'work-done'); await row.getByRole('link').click(); await mia.getByText('8 of 10 points').waitFor(); await shot(mia, 'results');
    // The mark and the comment first, and her words once.
    await mia.goto(`${BASE}/learn/past?task=w1`); const q = mia.locator('.writing-q'); await q.getByText('A lovely story.').waitFor(); await q.locator('.wr-review').waitFor();
    assert.ok(await q.evaluate((e) => !!(e.querySelector('.t-mark').compareDocumentPosition(e.querySelector('.wr-review')) & 4)), 'the notes come before the mark'); assert.equal(await q.locator('textarea').count(), 0, 'her writing is there twice'); await axe(mia, 'Writing with feedback', out); await shot(mia, 'feedback');
    await mia.goto(`${BASE}/`); await mia.getByRole('heading', { name: /^Hello/ }).waitFor(); await mia.waitForTimeout(1500); assert.equal(await mia.getByText('Feedback to read').count(), 0, 'what she read is new again');
    // Her languages, found with the word she would look for.
    await mia.goto(`${BASE}/settings`); await mia.getByPlaceholder('Find a setting').fill('language'); await mia.getByText('Language for translations').first().waitFor(); const add = mia.getByRole('button', { name: 'Add a language', exact: true }); await add.scrollIntoViewIfNeeded(); await add.click(); await mia.keyboard.type('Canton'); await mia.keyboard.press('Enter'); await mia.locator('.lang-chip', { hasText: 'Cantonese' }).waitFor(); await axe(mia, 'A learner’s languages', out); await shot(mia, 'language');
    assert.ok((await kept(mia, `^${C}/learners/`)).some((l) => l.displayName?.startsWith('Mia') && l.langs?.includes('Cantonese')), 'her language is not kept');
    // Files are off until the teacher turns them on, and the menu says so.
    await mia.goto(`${BASE}/messages`); await mia.locator('.pp-list .pp-row', { hasText: 'Arda' }).first().click(); await mia.locator('.chat-box').getByRole('button', { name: 'Add', exact: true }).click(); const menu = mia.getByRole('menu'); await menu.getByText('Files are off. Ask your teacher.').waitFor(); await shot(mia, 'files-off'); await mia.keyboard.press('Escape');
    await change(C, { messaging: { mode: 'free', no: [] } }); await mia.goto(`${BASE}/messages`); await mia.locator('.pp-list .pp-row', { hasText: 'Arda' }).first().click(); await mia.locator('.chat-box').getByRole('button', { name: 'Add', exact: true }).click(); await menu.getByText('File from this device…').waitFor(); await mia.keyboard.press('Escape');
    for (const [name, mimeType] of [['essay.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['speaking.mp3', 'audio/mpeg']]) { await mia.locator('input[type=file][accept*=".docx"]').last().setInputFiles({ name, mimeType, buffer: Buffer.from('not empty') }); await mia.getByRole('button', { name: `Download ${name}` }).waitFor(); }
    await shot(mia, 'files-sent');
    // The class ends: Home, Messages and Discussion say it, and nothing offers to write.
    await change(C, { status: 'archived' }); await mia.goto(`${BASE}/messages`); await mia.getByText('This class has ended', { exact: false }).first().waitFor(); await mia.getByRole('button', { name: 'New chat' }).waitFor({ state: 'detached', timeout: 8000 }); await mia.getByText('You can still read your messages', { exact: false }).first().waitFor(); await shot(mia, 'ended-messages');
    await mia.goto(`${BASE}/discuss`); await mia.getByText('This class has ended', { exact: false }).first().waitFor(); await shot(mia, 'ended-discussion'); await mia.goto(`${BASE}/`); await mia.getByText('This class has ended', { exact: false }).first().waitFor(); await shot(mia, 'ended-home');
    return s;
  },
});
