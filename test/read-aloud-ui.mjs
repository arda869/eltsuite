// Read aloud in Collab, in a real browser with the AI voice stood in for: from the cursor, a few sentences at a time
// with the next part fetched ahead, Stop, the menu's own row, a sound that can't be had, and a phone.
// Run: node test/read-aloud-ui.mjs (READ_PORT, SHOTS=<folder>).
import assert from 'node:assert/strict';
import { collabDoc, P, until } from './collab-doc-kit.mjs';
import { HEARD } from './heard.mjs';
const LONG = 'The market opens at six. The first people there are the bakers, who have been awake since two. By seven the square is full of noise, and by eight it is hard to walk. ';
await collabDoc(Number(process.env.READ_PORT || 5954), async ({ d, setDoc, shot, menuPick, editor }) => {
  const bar = d.getByRole('region', { name: 'Read aloud' }), said = () => d.evaluate(() => window.__spoken.map((x) => x[0]));
  await d.evaluate(HEARD);
  await setDoc(P('Market day'), P(LONG.trim()), P(LONG.trim()), P(LONG.trim()));
  await editor((e) => { e.commands.focus('start'); });
  await menuPick('Tools', 'Read aloud');
  await bar.waitFor();
  // To the end, in order, with nothing said twice.
  await until(async () => (await said()).length >= 3 || (await said()).join(' | '), 'three parts are read');
  await bar.waitFor({ state: 'detached', timeout: 20000 });
  const all = await said();
  assert.equal(all.join(' '), `Market day. ${LONG.repeat(3).trim()}`);
  assert.ok(all[0].length <= 160 && all.every((x) => x.length <= 300), 'a few sentences at a time');
  assert.ok(await d.evaluate(() => window.__spokenWords.every((x) => x.passing === true)), 'nothing of a document is asked to be kept');
  // Slow to come: the bar says so, and Stop stops it before the rest is asked for.
  await d.evaluate(() => { localStorage.setItem('mockSpoken', '2500'); window.__spokenWords = []; });
  await setDoc(P('One. ' + LONG.trim()), P(LONG.trim()), P(LONG.trim()), P(LONG.trim()));
  await editor((e) => { e.commands.focus('start'); });
  await menuPick('Tools', 'Read aloud'); await bar.getByText('One moment…').waitFor(); await shot('read-aloud-getting');
  await bar.getByText('Reading to you.').waitFor(); await shot('read-aloud');
  await menuPick('Tools', 'Stop reading aloud'); await bar.waitFor({ state: 'detached' });
  assert.ok((await d.evaluate(() => window.__spokenWords.length)) <= 2, 'only what is heard and the part after it are sent');
  // Only the words chosen.
  await d.evaluate(() => { localStorage.removeItem('mockSpoken'); window.__spoken = []; });
  await editor((e) => { e.commands.setTextSelection({ from: 1, to: 5 }); });
  await menuPick('Tools', 'Read aloud'); await until(async () => (await said()).length === 1 || (await said()).join(' | '), 'the words chosen'); assert.deepEqual(await said(), ['One.']);
  // The sound can't be had: it says so, and tries again from there.
  await d.evaluate(() => { localStorage.setItem('mockSpoken', 'down'); window.__spoken = []; });
  await editor((e) => { e.commands.setTextSelection({ from: 6, to: 40 }); });
  await menuPick('Tools', 'Read aloud'); await bar.getByText('We couldn’t get the sound just now. Try again.').waitFor(); await shot('read-aloud-failed');
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(300); const b = await bar.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b)); await d.setViewportSize({ width: 1440, height: 900 });
  await d.evaluate(() => localStorage.removeItem('mockSpoken')); await bar.getByRole('button', { name: 'Try again' }).click();
  await until(async () => (await said()).length === 1 || (await said()).join(' | '), 'read after trying again');
  console.log('PASS read aloud: in parts and in order, stopped, the words chosen, a sound that can’t be had, a phone');
}, {});
