// What somebody may do in a Collab document changes while they are writing in it: the real app, the real Firebase
// libraries, the real rules and the real functions that give access, all in emulators. Each case says what should
// happen.
// Run: node test/collab-roles-ui.mjs (--only=part of a name; needs Java and the emulators, as test/lesson-end.mjs does)
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from './collab-roles/build.mjs';
import { startEmulators } from './collab-roles/emulators.mjs';
import { serve } from './collab-roles/serve.mjs';

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7), port = Number(process.env.COLLAB_ROLES_PORT || 6343);
let base = process.env.BASE_URL, out, server, stop, browser, bad = 0;
if (!base) {
  out = mkdtempSync(join(tmpdir(), 'collab-roles-app-'));
  await buildApp(out); server = await serve(out, port); base = `http://127.0.0.1:${port}`;
  stop = await startEmulators();
}
const { access, cursorAfter, db, held, newDoc, person, plain, rt, seed, setRole, text, until, wait, writeStart } = await import('./collab-roles/people.mjs');
const type = (p, words) => p.keyboard.type(words, { delay: 60 });
const typedAs = async (key, words) => { const all = (await held(key)).lines.join('\n'); return all.match(new RegExp(`\\{\\+Lena: [^+]*${words}`)) ? 'a suggestion' : all.includes(words) ? 'plain text' : 'nowhere'; };
const files = async () => (await db.collection('sharedDocs').where('owner', '==', 'lena').get()).size;
const screen = (p) => p.evaluate(() => document.body.innerText);
// Any plain words that say something wasn't saved.
const NOT_SAVED = /(couldn|weren|wasn|aren|isn|haven|hasn)’t [^.]*save|not saved/i;

const cases = {
  'words from offline that can’t be saved any more: the page says so': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', 'view'); await wait(800); await lena.on();
    await until('the page to know', async () => (await screen(lena.p)).includes('Viewing'), 40000); await wait(4000);
    assert.equal(await typedAs('f' + id, 'need a ramp'), 'nowhere');
    assert.match(await screen(lena.p), NOT_SAVED);
  },
  'words from offline in a file they can’t open any more: the page gives them back': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', null); await wait(800); await lena.on();
    await until('the file to close', async () => (await screen(lena.p)).includes('You can’t open this file'), 40000); await wait(1500);
    assert.match(await screen(lena.p), /need a ramp/);
  },
  'the file closes in the middle of a sentence: the next letters aren’t shortcuts': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' }), before = await files();
    await type(lena.p, ' We meet before'); await setRole(id, 'lena', null);
    await until('the file to close', async () => (await screen(lena.p)).includes('You can’t open this file'));
    await type(lena.p, ' Monday and we stand at the front.'); await wait(3000);
    assert.equal(await files() - before, 0, 'no new document was made');
  },
  'written offline as an editor, back as somebody who suggests: they are suggestions': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', 'suggest'); await wait(800); await lena.on();
    await until('the words to arrive', async () => (await typedAs('f' + id, 'need a ramp')) !== 'nowhere', 40000);
    assert.equal(await typedAs('f' + id, 'need a ramp'), 'a suggestion');
  },
  'left on the device, and later they may only suggest: nothing goes in as plain text': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', 'view'); await wait(800); await lena.on();
    await until('the page to know', async () => (await screen(lena.p)).includes('Viewing'), 40000); await wait(3000);
    await setRole(id, 'lena', 'suggest'); await wait(8000);
    assert.notEqual(await typedAs('f' + id, 'need a ramp'), 'plain text');
  },
  'left on the device, then they may edit again: their own page has the words that are sent': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', 'view'); await wait(800); await lena.on();
    await until('the page to know', async () => (await screen(lena.p)).includes('Viewing'), 40000); await wait(3000);
    await setRole(id, 'lena', 'edit'); await until('the words to arrive', async () => (await typedAs('f' + id, 'need a ramp')) !== 'nowhere', 40000); await wait(4000);
    assert.match(await screen(lena.p), /need a ramp/);
  },
  'taken out by mistake and put back: the open page comes back by itself': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await setRole(id, 'lena', null); await until('the file to close', async () => (await screen(lena.p)).includes('You can’t open this file'));
    await setRole(id, 'lena', 'edit'); await wait(8000);
    assert.ok((await text(lena.p))?.length, 'the document is open again');
  },
  'a comment sent offline that was refused: its words are still somewhere': async (arda, lena, start) => {
    const id = await start({ lena: 'comment' });
    await lena.off(); await lena.p.keyboard.press('Control+Alt+m'); await lena.p.getByRole('textbox', { name: 'Write a comment' }).fill('Could we leave later?'); await lena.p.keyboard.press('Enter');
    await setRole(id, 'lena', null); await wait(800); await lena.on();
    await until('the file to close', async () => (await screen(lena.p)).includes('You can’t open this file'), 40000); await wait(3000);
    assert.ok(!(await screen(lena.p)).includes('Your words are still here') || (await lena.p.getByText('Could we leave later?').count()) > 0, 'the page says the words are there, and they aren’t');
  },
  'other people’s words and suggestions stay as they were': async (arda, lena, start) => {
    const id = await start({ lena: 'suggest' });
    await type(lena.p, ' Bring hats.'); await wait(1200); await setRole(id, 'lena', 'view'); await wait(3000);
    assert.equal(await typedAs('f' + id, 'Bring hats'), 'a suggestion');
    assert.ok(plain((await held('f' + id)).lines).includes('Parents sign the form by Friday.'));
  },
  'the words given back stay until they are done with, also after a reload': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    await lena.off(); await type(lena.p, ' Two of us need a ramp.'); await setRole(id, 'lena', null); await wait(800); await lena.on();
    const box = lena.p.locator('.cd-not-saved'); await box.waitFor({ timeout: 40000 });
    await lena.p.reload(); await lena.p.getByText('You can’t open this file').waitFor({ timeout: 60000 }); await box.waitFor();
    assert.equal((await box.getByRole('textbox').textContent()).trim(), 'Two of us need a ramp.');
    await box.getByRole('button', { name: 'Copy your words' }).click(); await box.getByRole('button', { name: 'Copied' }).waitFor(); await box.getByRole('button', { name: 'Remove from here' }).click();
    await box.waitFor({ state: 'detached' }); assert.equal((await lena.kept()).length, 0);
    await setRole(id, 'lena', 'edit'); await until('the document to open', async () => (await text(lena.p))?.length, 30000); await wait(3000);
    assert.equal(await typedAs('f' + id, 'need a ramp'), 'nowhere', 'what they were done with isn’t sent');
  },
  'they may only look now, in the middle of a sentence: the next letters aren’t shortcuts, and it doesn’t say saved': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' }), before = await files();
    await lena.off(); await type(lena.p, ' We meet before'); await setRole(id, 'lena', 'view'); await until('Lena’s access to change', async () => (await access('f' + id, 'lena')) === 'read'); await lena.on();
    await until('the page to know', async () => { await type(lena.p, 'nd'); return (await screen(lena.p)).includes('Viewing'); }, 40000);
    await type(lena.p, ' Monday and we stand at the front.'); await wait(3000);
    assert.equal(await files() - before, 0, 'no new document was made');
    assert.equal(await typedAs('f' + id, 'We meet before'), 'nowhere'); assert.ok(!(await lena.p.locator('.cd-view').innerText()).includes('We meet before'), 'the page shows only what is saved');
    assert.match(await screen(lena.p), NOT_SAVED); assert.equal(await lena.p.locator('.cd-saved[data-state=saved]').count(), 0);
  },
  'closed and opened again by itself: the cursor isn’t put in it, and what is kept is one copy': async (arda, lena, start) => {
    const id = await start({ lena: 'edit' });
    for (const words of [' One.', ' Two.']) {
      await cursorAfter(lena.p, 'at nine.'); await lena.off(); await type(lena.p, words); await setRole(id, 'lena', null); await wait(800); await lena.on();
      await until('the file to close', async () => (await screen(lena.p)).includes('You can’t open this file'), 40000); await wait(1500);
      assert.equal((await lena.kept()).length, 1);
      await setRole(id, 'lena', 'edit'); await until('the words to arrive', async () => (await typedAs('f' + id, words.trim())) !== 'nowhere', 40000);
      assert.equal(await lena.p.evaluate(() => !!document.activeElement?.closest('.ProseMirror')), false);
      await until('the copy to go', async () => !(await lena.kept()).length);
    }
  },
  'a comment deleted goes for everybody, and Undo brings the same one back': async (arda, lena, start) => {
    const id = await start({ lena: 'comment' }), key = 'f' + id, kept = async () => Object.values((await rt.ref(`collab/${key}/c`).get()).val() ?? {});
    await lena.p.keyboard.press('Control+Alt+m'); await lena.p.getByRole('textbox', { name: 'Write a comment' }).fill('Could we leave later?'); await lena.p.keyboard.press('Enter');
    await until('the comment', async () => (await kept()).length === 1); const was = await kept();
    await lena.p.getByRole('tab', { name: /^Comments/ }).click(); if (!(await lena.p.locator('.cx-talk').count())) await lena.p.getByText('Could we leave later?').first().click();
    await lena.p.locator('.cx-talk').getByRole('button', { name: 'More options' }).first().click(); await lena.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await until('it to go', async () => (await kept()).length === 0, 40000); assert.equal((await db.collection('deletedComments').get()).size, 1);
    await lena.p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await until('it to be back', async () => (await kept()).length === 1, 40000);
    assert.deepEqual(await kept(), was); assert.equal((await db.collection('deletedComments').get()).size, 0);
  },
  'taken out of the class: a learner is told, has their words, and it opens again when they are back': async () => {
    const id = await newDoc({}, { classes: { c1: { role: 'edit', name: 'B1 Evening' } } }), key = 'f' + id, member = db.doc('classes/c1/members/mia');
    await db.doc(`classes/c1/collabs/${key}`).set({ scope: 'class', modes: ['edit'], by: 'arda' }); await until('Mia’s access', async () => (await access(key, 'mia')) === 'edit');
    const mia = await person(browser, base, 'mia');
    try {
      await mia.go(`/doc/k/${key}?t=Trip&c=c1&cn=B1&m=edit`); const page = mia.p.locator('.cd-host .ProseMirror'); await page.waitFor({ timeout: 90000 }); await wait(2500);
      await page.click(); await type(mia.p, 'I will bring water.'); await until('Mia’s words', async () => (await typedAs(key, 'bring water')) !== 'nowhere');
      await member.delete(); await until('Mia’s access to go', async () => (await access(key, 'mia')) === 'none'); await type(mia.p, ' And a hat.');
      await mia.p.getByText('You can’t open this document any more').waitFor(); await mia.p.getByText('You may not be in this class any more. Ask the teacher to help.').waitFor();
      await mia.p.locator('.cd-not-saved').getByText('And a hat.').waitFor(); assert.equal(await mia.p.getByRole('button', { name: 'Retry save' }).count(), 0);
      await member.set({ learnerId: 'mia', name: 'Mia Reed' }); await until('the words to arrive', async () => (await typedAs(key, 'And a hat')) !== 'nowhere', 40000);
      await until('the page to be back', async () => (await text(mia.p))?.join(' ').includes('And a hat.')); assert.equal(await mia.p.locator('.cd-not-saved').count(), 0);
    } finally { await mia.close(); await member.set({ learnerId: 'mia', name: 'Mia Reed' }); }
  },
  'opened by the document’s link, by somebody who couldn’t open it before: nothing breaks': async (arda, lena, start) => {
    for (let i = 0; i < 6; i++) {
      const id = await newDoc({}), { link } = await arda.p.evaluate(async (id) => { const { files } = await window.__app(); return { link: await files.setDocumentLink(id, 'anyone', 'edit') }; }, id);
      await lena.p.goto(`${base}/doc/${id}?share=${link.token}`, { waitUntil: 'commit' });
      await lena.p.locator('.cd-host .ProseMirror').waitFor({ timeout: 60000 }); await wait(1500);
      assert.equal(await lena.p.locator('.firestore-recovery').count(), 0, `time ${i + 1}`);
    }
  },
};

try {
  await seed();
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const arda = await person(browser, base, 'arda');
  for (const [name, run] of Object.entries(cases)) {
    if (only && !name.includes(only)) continue;
    const lena = await person(browser, base, 'lena');
    const start = async (roles) => {
      const id = await newDoc(roles);
      await arda.go('/doc/' + id); await arda.p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor?.isEmpty, null, { timeout: 90000 }); await wait(900); await writeStart(arda.p); await wait(800);
      await lena.open('/doc/' + id); await cursorAfter(lena.p, 'at nine.');
      if (roles.lena === 'comment') await lena.p.evaluate(() => document.querySelector('.cd-host .ProseMirror').editor.commands.setTextSelection({ from: 5, to: 16 }));
      return id;
    };
    try { await run(arda, lena, start); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, '\n    ', String(e.message).replace(/\s+/g, ' ').slice(0, 1500)); }
    await lena.close();
  }
} finally {
  await browser?.close(); server?.close(); stop?.(); if (out) rmSync(out, { recursive: true, force: true });
}
if (stop) await wait(5000);
console.log(bad ? `${bad} failed` : 'PASS a document whose people change while they write');
process.exit(bad ? 1 : 0);
