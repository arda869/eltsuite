// How a chat moves when messages are sent and arrive (src/messages/motion): the message is in its place at once, nothing
// is left behind, and nothing moves for someone reading higher up or with less motion. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';

const para = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
/** Lena, or somebody else, writes. */
const says = (p, id, text, more = {}, who = ['t-lena', 'Lena Park']) => p.evaluate(async ({ id, text, content, more, who }) => {
  const { sendMsg } = await import('/src/lib/chat.ts'), { doc, getDoc } = await import('/test/mock/firestore.ts');
  await sendMsg({ id, ...(await getDoc(doc({}, 'chats', id))).data() }, { key: who[0], name: who[1], role: 'teacher' }, { text, content, blocks: 0, mentions: [], ...more });
}, { id, text, content: more.content ?? para(text), more, who });
/** Everything that is still being moved in the chat, and what is left over. */
const state = (p) => p.evaluate(() => {
  const s = document.querySelector('.chat-body'), c = document.querySelector('.chat-compose');
  return { flying: document.querySelectorAll('[data-flying]').length, moving: document.getAnimations().filter((a) => a.effect?.target?.closest?.('.chat') && !a.effect.target.closest('.typing-dots')).length, fromEnd: Math.round(s.scrollHeight - s.clientHeight - s.scrollTop), kept: c.style.minHeight };
});
/** At rest: what is left is read in the same moment nothing moves, so a small movement that starts just after is not taken for one left behind. */
const done = async (p) => {
  const rest = await p.waitForFunction(() => {
    const s = document.querySelector('.chat-body'), c = document.querySelector('.chat-compose');
    if (document.querySelector('[data-flying]') || document.getAnimations().some((a) => a.effect?.target?.closest?.('.chat') && !a.effect.target.closest('.typing-dots'))) return null;
    return { fromEnd: Math.round(s.scrollHeight - s.clientHeight - s.scrollTop), kept: c.style.minHeight };
  }, null, { timeout: 8000 });
  assert.deepEqual(await rest.jsonValue(), { fromEnd: 0, kept: '' }, 'something is left behind, or the chat is not at its end');
};
const speed = async (p) => { const c = await p.context().newCDPSession(p); await c.send('Animation.enable'); return (playbackRate) => c.send('Animation.setPlaybackRate', { playbackRate }); };
const fill = async (p, id, n = 14) => { for (let i = 0; i < n; i++) await says(p, id, `Line ${i} of a long chat`, {}, i % 2 ? undefined : ['teacher1', 'Arda']); };
const at = (p, words) => p.locator('.bub', { hasText: words }).last().locator('.bub-box').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });

export const messageMotionJourneys = ({ session, BASE }) => {
  const start = async (b, size) => {
    const s = await session(b), d = await seedPeople(s.p, BASE), p = s.p;
    if (size) await p.setViewportSize(size);
    await p.goto(`${BASE}/people?c=${d.lenaChat}`);
    const box = p.locator('.chat-box .ProseMirror'); await box.waitFor();
    await p.locator('.bub', { hasText: 'Can you look at the second task' }).waitFor();
    return { s, p, d, box, id: d.lenaChat, slow: await speed(p) };
  };
  return {
    'Message movements: words lift from the box to their bubble, and nothing is left behind': async (b) => {
      const { s, p, box, id, slow } = await start(b);
      assert.equal((await state(p)).moving, 0, 'the messages of a chat that opens moved');
      await fill(p, id); await done(p);
      await box.click(); await p.keyboard.type('See you at three.');
      await slow(0.05); await p.keyboard.press('Enter');
      await p.locator('.bub.mine', { hasText: 'See you at three.' }).waitFor();
      const during = await state(p);
      assert.ok(during.flying >= 1 && during.moving >= 3, `nothing moved: ${JSON.stringify(during)}`);
      assert.equal(during.fromEnd, 0, 'the chat waited to be at its end');
      // What flies is out of everybody’s way: not read, not found, not pressed, and typing goes on.
      assert.equal(await p.locator('.chat').getByText('See you at three.').count(), 1, 'the words are on the page twice');
      assert.ok(await p.locator('[data-flying]').evaluateAll((all) => all.every((e) => e.getAttribute('aria-hidden') === 'true' && e.inert && !e.textContent)));
      await p.keyboard.type('And bring'); assert.equal((await box.innerText()).trim(), 'And bring', 'typing waited for a movement');
      const resting = await p.locator('.bub', { hasText: 'See you at three.' }).last().evaluate((e) => { const l = e.offsetTop; return l; });
      await slow(1); await done(p);
      assert.equal(await p.locator('.bub', { hasText: 'See you at three.' }).last().evaluate((e) => e.offsetTop), resting);
      // A long one: the box is one line again, and the message is whole above it.
      await box.fill(''); const one = (await p.locator('.chat-editor').boundingBox()).height;
      await box.click(); await p.keyboard.insertText('I have read all of it now, and I would move the pair work to the end. '.repeat(6).trim());
      await p.waitForFunction((h) => document.querySelector('.chat-editor').offsetHeight > h + 40, one);
      await p.keyboard.press('Enter'); await p.locator('.bub.mine', { hasText: 'I have read all of it' }).waitFor(); await done(p);
      assert.equal((await p.locator('.chat-editor').boundingBox()).height, one, 'the box did not shrink back');
      // A reply takes its quote with it, and a message taken back folds away.
      const last = p.locator('.bub.theirs').last(); await last.hover(); await last.getByRole('button', { name: 'Reply', exact: true }).click();
      await p.locator('.chat-replying').waitFor(); await done(p);
      await p.keyboard.type('Quoted'); await p.keyboard.press('Enter');
      const sent = p.locator('.bub.mine', { hasText: 'Quoted' }); await sent.locator('.bub-quote').waitFor(); await done(p);
      await sent.hover(); await sent.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
      await p.locator('.bub.mine', { hasText: 'Message deleted' }).waitFor(); await done(p);
      // What others do: a reaction pops in, and its number changes in place.
      const react = (who) => p.evaluate(async ({ id, who }) => { const { react } = await import('/src/lib/chat.ts'), fs = JSON.parse(localStorage.mockfs), [k, m] = Object.entries(fs).find(([k, v]) => k.startsWith(`chats/${id}/msgs/`) && v.text === 'See you at three.'); await react({ id }, { id: k.split('/')[3], ...m }, 'love', who); }, { id, who });
      await slow(0.05); await react('t-lena');
      const mark = p.locator('.bub', { hasText: 'See you at three.' }).last().locator('.bub-react'); await mark.waitFor();
      assert.ok(await mark.evaluate((e) => e.getAnimations().length), 'a reaction came without its movement');
      await slow(1); await react('teacher1'); await p.waitForFunction(() => [...document.querySelectorAll('.bub-react b')].some((b) => b.textContent === '2')); await done(p);
      return s;
    },
    'A chat’s message box: words selected and deleted straight after Cancel on a reply are gone, and stay gone': async (b) => {
      const { s, p, box } = await start(b);
      const reply = () => p.locator('.bub.theirs').last().getByRole('button', { name: 'Reply', exact: true }).dispatchEvent('click'), bar = p.locator('.chat-replying');
      await reply(); await bar.waitFor(); await box.click(); await p.keyboard.type('My reply');
      // The cursor never leaves the box, so nothing puts it back later.
      await box.evaluate((e) => { window.__left = 0; e.addEventListener('blur', () => { window.__left++; }); });
      await bar.getByRole('button', { name: 'Cancel', exact: true }).click(); await bar.waitFor({ state: 'detached' });
      assert.equal(await p.evaluate(() => window.__left), 0, 'the cursor left the box'); assert.equal((await box.innerText()).trim(), 'My reply');
      // Selected and deleted in one go, before the browser has said that anything was selected.
      await box.evaluate((e) => { getSelection().selectAllChildren(e); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', keyCode: 46, bubbles: true, cancelable: true })); });
      assert.equal((await box.innerText()).trim(), '', 'the words that were deleted are still there');
      await p.waitForTimeout(500); assert.equal((await box.innerText()).trim(), '', 'the words that were deleted came back');
      await p.keyboard.type('New words'); await p.keyboard.press('Enter'); await p.locator('.bub.mine .bub-doc', { hasText: /^New words$/ }).waitFor();
      return s;
    },
    'Message movements: ten sent quickly all arrive, in order': async (b) => {
      const { s, p, box, id } = await start(b);
      await box.click();
      for (let i = 1; i <= 10; i++) { await p.keyboard.type(`Quick ${i}.`); await p.keyboard.press('Enter'); }
      await p.locator('.bub.mine', { hasText: 'Quick 10.' }).waitFor(); await done(p);
      const got = await p.locator('.bub.mine .bub-doc').evaluateAll((all) => all.map((e) => e.innerText.trim()).filter((t) => t.startsWith('Quick')));
      assert.deepEqual(got, Array.from({ length: 10 }, (_, i) => `Quick ${i + 1}.`));
      // One that is still on its way holds up nothing.
      await p.evaluate(() => sessionStorage.setItem('mockfs-queue', '1')); await s.ctx.setOffline(true);
      for (const t of ['Slow one.', 'Slow two.']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
      await p.locator('.bub.mine', { hasText: 'Slow two.' }).waitFor(); await s.ctx.setOffline(false);
      await p.getByRole('img', { name: 'Waiting to send' }).first().waitFor({ state: 'detached' }); await done(p);
      void id; return s;
    },
    'Message movements: someone reading higher up stays where they are': async (b) => {
      const { s, p, id } = await start(b);
      await fill(p, id, 24); await done(p);
      await p.locator('.chat-body').hover(); await p.mouse.wheel(0, -500); await p.waitForTimeout(400);
      const before = await at(p, 'Line 12 of'), slow = await speed(p); await slow(0.05);
      await says(p, id, 'While you were reading'); await p.locator('.bub', { hasText: 'While you were reading' }).waitFor({ state: 'attached' });
      assert.deepEqual(await at(p, 'Line 12 of'), before, 'what is being read moved');
      assert.equal((await state(p)).moving, 0, 'something moved');
      // Back at the end, the next one comes in from its own side and settles.
      await p.locator('.chat-body').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(150);
      await slow(0); await says(p, id, 'Here you are'); await p.locator('.bub', { hasText: 'Here you are' }).waitFor();
      assert.ok((await state(p)).moving >= 2, 'a message that came while they were at the end did not move');
      // The chat gets less room while it is still coming up: it stays at the end, never past it.
      const top = () => p.locator('.chat-body').evaluate((e) => Math.round(e.scrollTop)), wasTop = await top();
      await p.locator('.chat-typing').evaluate((e) => { e.style.minHeight = '90px'; }); await p.waitForFunction((n) => document.querySelector('.chat-body').scrollTop > n + 20, wasTop); await p.waitForTimeout(100);
      const going = await top(); await slow(1); await done(p); assert.equal(going, await top(), 'the chat went past its end and jumped back');
      await p.locator('.chat-typing').evaluate((e) => { e.style.minHeight = ''; });
      await slow(1); await done(p);
      // Earlier messages, another chat and coming back: all of it is simply there.
      const still = async (what) => assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.matches?.('.bub, .bub-box, .bub-react')).length), 0, `${what}: old messages moved`);
      await p.getByRole('option', { name: /Mia Chan/ }).first().click(); await p.locator('.bub', { hasText: 'Your survey questions' }).waitFor(); await still('Another chat');
      await p.getByRole('option', { name: /Lena Park/ }).first().click(); await p.locator('.bub', { hasText: 'Here you are' }).waitFor(); await still('Back again');
      return s;
    },
    'Message movements: with less motion asked for, nothing moves': async (b) => {
      const { s, p, box, id } = await start(b);
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.evaluate(() => { window.__flew = 0; new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.dataset?.flying !== undefined) window.__flew++; }).observe(document.body, { childList: true, subtree: true }); const was = Element.prototype.animate; Element.prototype.animate = function (...a) { if (this.closest?.('.chat')) window.__flew++; return was.apply(this, a); }; });
      await box.click(); await p.keyboard.type('Quietly'); await p.keyboard.press('Enter'); await p.locator('.bub.mine', { hasText: 'Quietly' }).waitFor();
      await says(p, id, 'Yes, quietly'); await p.locator('.bub.theirs', { hasText: 'Yes, quietly' }).waitFor(); await p.waitForTimeout(200);
      assert.equal(await p.evaluate(() => window.__flew), 0); assert.equal((await state(p)).fromEnd, 0);
      return s;
    },
    'Message movements: on a phone with the keyboard up, in the small window and from right to left, the newest message stays in sight': async (b) => {
      const { s, p, box, id } = await start(b, { width: 390, height: 430 });
      await fill(p, id, 8);
      const seen = async (words) => {
        await p.locator('.bub', { hasText: words }).last().waitFor(); await done(p);
        const [, top, , high] = await at(p, words), body = await p.locator('.chat-body').boundingBox();
        assert.ok(top + high <= body.y + body.height + 1 && (top >= body.y - 1 || high > body.height), `${words}: out of sight (${top}, ${high}, ${JSON.stringify(body)})`);
      };
      await box.click(); await p.keyboard.type('Short one'); await p.locator('.chat-send').last().click(); await seen('Short one');
      // The room changes while it is on its way.
      const slow = await speed(p); await slow(0.05);
      await box.click(); await p.keyboard.type('And another'); await p.locator('.chat-send').last().click(); await p.locator('.bub', { hasText: 'And another' }).waitFor();
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForFunction(() => !document.querySelector('[data-flying]')); await slow(1); await seen('And another');
      await p.setViewportSize({ width: 390, height: 430 });
      await box.click(); await p.keyboard.type('سنلتقي في الثالثة'); await p.locator('.chat-send').last().click(); await seen('سنلتقي في الثالثة');
      await says(p, id, 'A long answer that goes on. '.repeat(20).trim()); await p.locator('.bub', { hasText: 'A long answer' }).waitFor(); await done(p);
      // The small window.
      await p.setViewportSize({ width: 1300, height: 800 }); await p.goto(`${BASE}/`); await p.locator('.suite-topbar .msgs-btn').click();
      await p.getByRole('button', { name: /Lena Park/ }).or(p.getByRole('option', { name: /Lena Park/ })).first().click();
      const small = p.locator('.dock-chat .chat-box .ProseMirror'); await small.waitFor(); await small.click(); await p.keyboard.type('From the small one'); await p.keyboard.press('Enter'); await seen('From the small one');
      return s;
    },
    'Message movements: a picture keeps its place until it has loaded': async (b) => {
      const { s, p, id } = await start(b);
      await fill(p, id, 10);
      let go; const wait = new Promise((r) => { go = r; });
      await p.route('https://media.giphy.com/**', async (r) => { await wait; await r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150"><rect width="300" height="150" fill="teal"/></svg>' }); });
      await says(p, id, 'GIF', { content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'https://media.giphy.com/media/x/giphy.gif', alt: 'Hello', size: 'm', mark: '', w: 300, ar: 2 } }] }] } });
      const gif = p.locator('.bub .is-gif').last(); await gif.waitFor(); await done(p);
      const before = await gif.evaluate((e) => e.offsetHeight); go();
      await p.waitForFunction(() => { const i = [...document.querySelectorAll('.is-gif img')].at(-1); return i.complete && i.naturalWidth; }); await done(p);
      assert.ok(before > 100); assert.equal(await gif.evaluate((e) => e.offsetHeight), before, 'the chat jumped as the GIF loaded');
      return s;
    },
  };
};
