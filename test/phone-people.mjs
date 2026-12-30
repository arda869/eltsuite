// Chats and calls on a phone. Journeys of test/smoke.mjs, with the call's stand-in (test/mock): nobody is really rung.
import assert from 'node:assert/strict';
import { drag, fingers, keyboard, phone, pic, until, wide } from './phone-files.mjs';
import { seedPeople } from './people-seed.mjs';

const top = (p) => p.locator('.pho-sheet:not([data-leaving] *)').last();
const still = (p) => p.waitForTimeout(350); // a sheet has come all the way up
const oneBack = async (p) => { await p.goBack(); await p.waitForTimeout(400); };
/** Who else is in the stand-in's room. */
const inRoom = (p, url, list) => p.evaluate(([url, list]) => {
  const m = JSON.parse(localStorage.mockcalls || '{}'); m[url] ??= {};
  for (const k of Object.keys(m[url])) if (k.startsWith('s-')) delete m[url][k];
  for (const name of list) m[url][`s-${name}`] = { name, at: Date.now(), audio: true, video: true, userData: { role: 'learner', key: name } };
  localStorage.mockcalls = JSON.stringify(m); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls }));
}, [url, list]);

// A call over a chat: small, it is along the top and the chat can still be written in; on its side it is still a phone.
async function calls(s, BASE, axe) {
  const url = 'mock:/phone', chat = (await seedPeople(s.p, BASE)).lenaChat;
  for (const [w, h] of [[390, 844], [844, 390], [320, 640]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), ks = p.locator('.ks'), box = p.locator('.chat-box .ProseMirror');
    await p.addInitScript(() => localStorage.setItem('mockdevices', JSON.stringify([['m1', 'Phone microphone', 'audioinput'], ['c1', 'Front camera', 'videoinput'], ['c2', 'Back camera', 'videoinput']].map(([deviceId, label, kind]) => ({ deviceId, label, kind })))));
    await p.goto(`${BASE}/people?c=${chat}`); await box.waitFor({ timeout: 60000 }); await p.waitForFunction(() => !!window.__openCall);
    await p.evaluate((url) => window.__openCall({ url, title: 'Speaking club', kind: 'video', chatId: 'x' }), url); await ks.waitFor();
    await inRoom(p, url, ['Lena Park', 'Leo Wong', 'Sara Lopez']); await until(p, `not everybody can be seen ${at}`, async () => (await ks.locator('.ks-tile:visible').count()) === 4);
    assert.ok(/ks-full/.test(await ks.getAttribute('class')), `the call isn’t the whole screen ${at}`); await fingers(p, '.ks-ctrl', `the call’s buttons ${at}`); await wide(p, at); await axe(p, `A call on a phone ${at}`); await pic(p, `call-${w}`);
    // More: rows in a sheet. Back goes from the list of cameras to More, then to the call.
    await ks.getByRole('button', { name: 'More', exact: true }).tap(); await top(p).getByRole('button', { name: 'Camera Front camera' }).tap();
    await top(p).getByRole('radio', { name: 'Back camera' }).waitFor(); await still(p); await fingers(p, '.pho-sheet', `the cameras ${at}`); await axe(p, `A call’s cameras ${at}`); await oneBack(p);
    await top(p).getByRole('button', { name: 'Turn the camera round' }).tap(); await until(p, `the sheet stays ${at}`, async () => !(await p.locator('.pho-sheet').count()));
    await ks.getByRole('button', { name: 'More', exact: true }).tap(); await top(p).getByRole('button', { name: 'Camera Back camera' }).waitFor(); await oneBack(p); assert.ok(await p.locator('.ks-full').count(), `Back left the call’s screen ${at}`);
    // The people in it: one of them can be taken out of the call.
    await ks.getByRole('button', { name: 'People', exact: true }).tap(); await top(p).getByRole('button', { name: /Leo Wong/ }).first().tap();
    await top(p).getByRole('button', { name: 'Remove from the call' }).waitFor(); await still(p); await fingers(p, '.pho-sheet', `one person’s sheet ${at}`); await axe(p, `One person in a call ${at}`); await oneBack(p); await oneBack(p);
    assert.equal(await p.locator('.pho-sheet').count(), 0, `People stays open ${at}`); assert.ok(await p.locator('.ks-full').count(), `Back from People made the call small ${at}`);
    // Back makes it small: along the top, with the chat's writing in reach, also over the keyboard.
    await oneBack(p); const small = p.locator('.ks-mini'); await small.waitFor(); await fingers(p, '.ks-mini', `the small call ${at}`);
    for (const px of [0, h > 500 ? 300 : 150]) {
      await keyboard(p, px); await p.waitForTimeout(250); const bar = await small.boundingBox(), words = await box.boundingBox();
      assert.ok(bar.y <= 1 && words.y >= bar.y + bar.height && words.y + words.height <= h - px + 1, `the small call and the writing box don’t share the screen ${at}, keyboard ${px}: ${JSON.stringify([bar, words])}`);
    }
    await keyboard(p, 0); await box.tap(); await p.keyboard.type('Can you hear me?'); assert.match(await box.innerText(), /Can you hear me\?/); await wide(p, at); await axe(p, `A small call over a chat ${at}`); await pic(p, `small-${w}`);
    await small.getByRole('button', { name: /^Open the call/ }).tap(); await p.locator('.ks-full').waitFor(); await ks.locator('.ks-leave').tap(); await ks.waitFor({ state: 'detached' });
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue('--proxy-h')), '', `the page keeps room for a call that ended ${at}`);
    await p.context().close();
  }
}

export const phonePeopleJourneys = {
  'Phone: a call is small along the top, so a chat can be written in, and is still a phone on its side': calls,
};
