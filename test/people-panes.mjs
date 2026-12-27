// People: the list and the person fold away and stay folded, and what is shared in a chat has a tab of its own.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { seedPeople } from './people-seed.mjs';

const OUT = process.env.PANES_SHOTS || '';
export async function peoplePanes(s, base, axe, out) {
  const p = s.p, demo = await seedPeople(p, base);
  if (OUT) await mkdir(OUT, { recursive: true });
  const shot = async (name) => { if (!OUT) return; await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${name}.png` }); };
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(async ({ lena, mia }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), now = Date.now(), H = 36e5;
    const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#3d7a5b'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#f3e6c8'; g.fillRect(40, 60, 240, 90);
    const say = (chat, id, by, at, text, more) => setDoc(doc({}, 'chats', chat, 'msgs', id), { by, name: by === 'teacher1' ? 'Arda' : 'Lena Park', role: 'teacher', at, text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], ...more });
    await say(lena, 'pm-file', 't-lena', now - 50 * H, 'The plan for next term.', { file: { id: 'sd-plan', title: 'Term plan: adult general English', kind: 'doc', ownerName: 'Lena Park' } });
    await say(lena, 'pm-pic', 'teacher1', now - 5 * H, 'The board after the lesson', { content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The board after the lesson' }, { type: 'picture', attrs: { src: c.toDataURL(), alt: 'The board after the lesson', size: 'm', mark: '' } }] }] } });
    await say(lena, 'pm-task', 't-lena', now - 3 * H, 'Which one is right?', { blocks: 1, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Which one is right?' }] }, { type: 'mcq', attrs: { id: 'q1', options: ['I have been there last year.', 'I went there last year.'] } }] }, key: {} });
    await say(lena, 'pm-gif', 't-lena', now - 2 * H, 'GIF', { content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: c.toDataURL(), alt: 'waving' } }] }] } });
  }, { lena: demo.lenaChat, mia: demo.miaChat });
  const side = p.locator('.pp-side'), pan = p.locator('.pp-pan'), main = p.locator('.pp-main'), tab = (name) => p.getByRole('tab', { name, exact: true }), btn = (name) => p.getByRole('button', { name, exact: true });

  // Folded: out of sight, and nothing in it takes the keyboard or is read out.
  const gone = (q) => p.waitForFunction((q) => { const e = document.querySelector(q); return e.hasAttribute('inert') && getComputedStyle(e).opacity === '0'; }, q);

  // ---- folding, with the dividers of a lesson
  await p.goto(`${base}/people?c=${demo.lenaChat}`); await tab('Chat').waitFor(); await pan.getByRole('heading', { name: 'Lena Park' }).waitFor();
  const atEnd = () => p.waitForFunction(() => { const e = document.querySelector('.pp-main .chat-body'); return e.scrollHeight > e.clientHeight && e.scrollHeight - e.scrollTop - e.clientHeight < 60; }, null, { timeout: 8000 });
  await p.waitForTimeout(800); await atEnd();
  await shot('1-chat');
  const wide = async () => (await main.boundingBox()).width, was = await wide();
  await btn('Hide the list').click(); await gone('.pp-side'); await p.waitForTimeout(400);
  const more = await wide(); assert.ok(more > was + 300, `The chat takes the list’s room: ${was} to ${more}`);
  await btn('Hide the details').click(); await gone('.pp-pan'); await p.waitForTimeout(400);
  assert.ok(await wide() > more + 280, 'The chat takes the person’s room');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Nothing scrolls sideways');
  if (axe) await axe(p, 'People with both panes folded', out);
  await shot('2-both-folded');
  // It stays folded after a reload.
  await p.reload(); await btn('Show the list').waitFor(); await btn('Show the details').waitFor(); await gone('.pp-side');
  await btn('Show the list').click(); await btn('Show the details').click(); await side.waitFor(); await pan.waitFor(); await p.waitForTimeout(350);
  // The divider drags, by key too, and remembers its width.
  await p.getByRole('separator', { name: 'Resize the list' }).focus(); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  assert.equal(Math.round((await side.boundingBox()).width), 392); assert.equal(await p.evaluate(() => localStorage.getItem('ll.paneWidths')), null, 'A lesson keeps its own widths');
  await p.getByRole('separator', { name: 'Resize the list' }).dblclick({ position: { x: 5, y: 120 } });

  // ---- Shared materials: both ways, newest first, once each, with no GIFs
  await tab('Chat').focus(); await p.keyboard.press('ArrowRight'); await p.waitForURL(/tab=shared/);
  const list = p.getByRole('list', { name: 'Shared materials' }), names = () => list.locator('.pp-thing-t > b').allInnerTexts(), row = (t) => list.locator('.pp-thing', { hasText: t });
  await row('The board after the lesson').waitFor();
  assert.equal(await tab('Shared materials').evaluate((e) => e === document.activeElement), true, 'The arrow keys go from tab to tab');
  const all = await names(); assert.deepEqual(all.slice(0, 2), ['Which one is right?', 'The board after the lesson'], all.join(' | '));
  assert.equal(all.filter((t) => t.startsWith('Term plan')).length, 1); assert.ok(!all.includes('waving'));
  await row('Which one is right?').getByText('Task · Lena, today').or(row('Which one is right?').getByText('Task · Lena, yesterday')).waitFor();
  await row('The board after the lesson').getByText(/Picture · You/).waitFor();
  if (axe) await axe(p, 'Shared materials', out);
  await shot('3-shared-materials');
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); if (axe) await axe(p, 'Shared materials, dark', out); await shot('4-shared-materials-dark'); await p.evaluate(() => { delete document.documentElement.dataset.theme; });
  // Found by name.
  const find = p.getByRole('searchbox', { name: 'Find in shared materials' });
  await find.fill('board'); await row('Which one').waitFor({ state: 'detached' }); assert.deepEqual(await names(), ['The board after the lesson']);
  await find.fill('zzz'); await p.getByText('Nothing here matches “zzz”. Try another word.').waitFor(); await find.fill('');
  // A picture opens large, a file on its own page, a task where it was sent.
  await row('The board after the lesson').getByRole('button').first().click(); await p.getByRole('dialog', { name: 'Picture: The board after the lesson' }).waitFor(); await p.keyboard.press('Escape');
  await p.reload(); assert.equal(await tab('Shared materials').getAttribute('aria-selected'), 'true', 'The address keeps the tab');
  await row('Term plan').getByRole('link').click(); await p.waitForURL('**/doc/sd-plan'); await p.goBack(); await row('Which one').getByRole('button').first().click();
  await p.waitForURL(/m=pm-task/); assert.equal(await tab('Chat').getAttribute('aria-selected'), 'true', 'A message opens in the chat'); await p.locator('[data-mid="pm-task"]').waitFor();
  // What was half written in the chat is still there after looking at the other tab.
  const box = main.locator('.ProseMirror').last(); await box.click(); await p.keyboard.type('Half a sentence'); await p.waitForTimeout(350);
  await tab('Shared materials').click(); await list.waitFor(); await tab('Chat').click(); await main.getByText('Half a sentence').waitFor(); await atEnd();

  // ---- a group with nothing shared, and a learner
  await p.goto(`${base}/people?c=g-team&tab=shared`); await p.getByText('Nothing shared yet').waitFor(); await shot('5-nothing-shared');
  await main.getByRole('button', { name: 'Share', exact: true }).click(); await p.getByRole('dialog').waitFor(); await p.keyboard.press('Escape');
  await p.goto(`${base}/people?c=${demo.miaChat}`); await tab('Shared materials').waitFor(); await shot('6-learner-chat');
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot('7-learner-chat-dark'); await p.evaluate(() => { delete document.documentElement.dataset.theme; });

  // ---- a learner: the same two tabs in their Messages, with what is in the chat and nothing they can't do
  await p.evaluate(async (mia) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), now = Date.now(), H = 36e5, c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#3f6f8f'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#f3e6c8'; g.fillRect(60, 50, 200, 100);
    const words = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }), { doc: d2, getDoc } = await import('/test/mock/firestore.ts');
    const chat = (await getDoc(d2({}, 'chats', mia))).data(), her = chat.members.find((k) => k !== 'teacher1');
    const say = (id, by, at, text, more) => setDoc(doc({}, 'chats', mia, 'msgs', id), { by, name: by === 'teacher1' ? 'Arda' : 'Mia Chan', role: by === 'teacher1' ? 'teacher' : 'learner', at, text, content: { type: 'doc', content: [words(text)] }, blocks: 0, mentions: [], ...more });
    await say('lm-task', 'teacher1', now - 4 * H, 'Which one is right?', { blocks: 1, content: { type: 'doc', content: [words('Which one is right?'), { type: 'mcq', attrs: { id: 'q9', options: ['I have been there last year.', 'I went there last year.'] } }] }, key: {} });
    await say('lm-pic', her, now - 3.5 * H, 'My poster', { content: { type: 'doc', content: [words('My poster'), { type: 'picture', attrs: { src: c.toDataURL(), alt: 'My poster', size: 'm', mark: '' } }] } });
    await say('lm-file', 'teacher1', now - 30 * H, 'Our plan for the poster', { file: { id: 'sd-plan', title: 'Poster plan', kind: 'doc', ownerName: 'Arda' } });
  }, demo.miaChat);
  await p.goto(`${base}/dev.html?as=Mia`); await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
  await p.goto(`${base}/people?c=${demo.miaChat}`); await tab('Shared materials').click(); await p.waitForURL(/tab=shared/); await row('My poster').waitFor();
  assert.deepEqual((await names()).slice(0, 3), ['My poster', 'Which one is right?', 'Poster plan']);
  await row('My poster').getByText(/Picture · You/).waitFor(); await row('Which one').getByText(/Task · Arda/).waitFor();
  assert.equal(await main.getByRole('button', { name: 'Share', exact: true }).count(), 0, 'A learner has no Share'); assert.equal(await p.locator('.pp-pan').count(), 0);
  await row('Poster plan').getByRole('button', { name: 'More for Poster plan' }).click(); assert.deepEqual(await p.getByRole('menuitem').allInnerTexts(), ['Show in the chat']); await p.keyboard.press('Escape');
  assert.equal(await row('Poster plan').getByRole('link').getAttribute('href'), '/doc/sd-plan');
  if (axe) await axe(p, 'Shared materials for a learner', out); await p.mouse.move(700, 800); await shot('9-learner-screen');
  const dark = async (name) => { await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); if (axe) await axe(p, name + ', dark', out); await shot(name); await p.evaluate(() => { delete document.documentElement.dataset.theme; }); };
  await dark('10-learner-screen-dark');
  await row('My poster').getByRole('button').first().click(); await p.getByRole('dialog', { name: 'Picture: My poster' }).waitFor(); await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot('11-learner-phone'); await dark('12-learner-phone-dark');
  await row('Which one').getByRole('button').first().click(); await p.waitForURL(/m=lm-task/); await p.locator('[data-mid="lm-task"]').waitFor(); await shot('13-learner-phone-chat');
  // A chat with nothing in it yet but words.
  await p.evaluate((id) => { const a = JSON.parse(localStorage.mockfs); for (const k of Object.keys(a)) if (k.startsWith(`chats/${id}/msgs/lm-`)) delete a[k]; localStorage.mockfs = JSON.stringify(a); }, demo.miaChat);
  await p.goto(`${base}/people?c=${demo.miaChat}&tab=shared`); await p.getByText('Things your teacher sends you will be here.').waitFor(); if (axe) await axe(p, 'Nothing shared, for a learner', out); await shot('14-learner-phone-nothing');
  await p.goto(`${base}/dev.html?as=teacher`); await p.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') === 'teacher1', null, { timeout: 30000 });

  // ---- a phone: one pane at a time, with no handles
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${base}/people?c=${demo.lenaChat}&tab=shared`); await row('Which one').waitFor();
  assert.equal(await p.locator('.panel-toggle').count(), 0); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Nothing scrolls sideways on a phone');
  await shot('8-phone-shared-materials');
}
