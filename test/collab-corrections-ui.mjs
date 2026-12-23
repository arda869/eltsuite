// Automatic corrections in a Collab document, in a real browser with Firebase simulated: typing, Backspace and Undo,
// words kept as written, places that are left alone, suggesting, each switch and the teacher's own list.
// Run: node test/collab-corrections-ui.mjs (CORRECTIONS_PORT, SHOTS=<folder>, REUSE=1).
import assert from 'node:assert/strict';
import { collabDoc, P, T, until } from './collab-doc-kit.mjs';
await collabDoc(Number(process.env.CORRECTIONS_PORT || 5952), async ({ d, setDoc, shot, menuPick, editor, json }) => {
  const words = () => editor((e) => e.getText({ blockSeparator: '\n' }));
  const says = (want, what) => until(async () => (await words()) === want || JSON.stringify(await words()), what);
  const fresh = async (...c) => { await setDoc(...(c.length ? c : [{ type: 'paragraph' }])); await editor((e) => { e.commands.focus('end'); }); };
  const type = (t) => d.keyboard.type(t, { delay: 12 });

  await fresh(); await type('"hello there," she said - and then... go -> went. 1/2 of them left. '); await says('“Hello there,” she said – and then… go → went. ½ of them left. ', 'as you type');
  // Backspace straight after takes back the correction only; later it is an ordinary Backspace.
  await fresh(); await type('Wait...'); await says('Wait…', 'dots'); await d.keyboard.press('Backspace'); await says('Wait...', 'taken back'); await d.keyboard.press('Backspace'); await says('Wait..', 'an ordinary Backspace');
  await fresh(); await type('We use teh '); await says('We use the ', 'a typo'); await d.keyboard.press('Backspace'); await until(async () => /^We use teh ?$/.test(await words()), 'the typo is back');
  await fresh(); await type('Go -> '); await d.keyboard.press('Backspace'); await says('Go →', 'after another key, an ordinary Backspace');
  await fresh(); await type('Then go ->'); await d.keyboard.press('Control+z'); await says('Then go ->', 'undo takes back the correction only'); await d.keyboard.press('Control+z'); await until(async () => !(await words()).includes('>'), 'then the words');

  // A learner's mistake kept as written, a sentence marked with *, a list of words and a gap.
  await fresh(P('He go to school.')); await editor((e) => { e.commands.setTextSelection({ from: 1, to: 6 }); }); await menuPick('Format', 'Text', 'Keep as written');
  await until(async () => JSON.stringify(await json()).includes('"asWritten":true'), 'kept');
  assert.equal(await d.locator('.cd-host [data-as-written]').getAttribute('spellcheck'), 'false'); await shot('corrections-kept');
  await editor((e) => { e.commands.setTextSelection(4); }); await type("n't teh "); await until(async () => /n't teh /.test(await words()) || (await words()), 'nothing in it is corrected');
  await fresh(); await type("*he don't know teh answer. "); await says("*he don't know teh answer. ", 'a wrong sentence stays wrong');
  await fresh({ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }); await type('apple '); await until(async () => (await words()).includes('apple '), 'a word list keeps small letters');

  // The window: off is off, and a replacement of your own.
  await menuPick('Tools', 'Automatic corrections…');
  const win = d.getByRole('dialog', { name: 'Automatic corrections' }); await win.waitFor(); await shot('corrections-window');
  await win.getByRole('checkbox', { name: /^Curly quotes/ }).uncheck();
  await win.getByLabel('When you type, row 1').fill('pps'); await win.getByLabel('Change it to, row 1').fill('past perfect simple');
  await win.getByLabel('When you type, row 2').waitFor(); await win.getByRole('button', { name: 'Done' }).click(); await win.waitFor({ state: 'detached' });
  await fresh(); await type('Use the pps in "this" one'); await says('Use the past perfect simple in "this" one', 'your own list');
  await menuPick('Tools', 'Automatic corrections…'); assert.equal(await win.getByLabel('Change it to, row 1').inputValue(), 'past perfect simple'); await win.getByRole('checkbox', { name: /^Curly quotes/ }).check(); await win.getByRole('button', { name: 'Done' }).click();

  // Suggesting: what is put right is still a suggestion, and nobody else's words change.
  await fresh(P('They said ')); await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Suggesting/ }).first().click(); await editor((e) => { e.commands.focus('end'); }); await d.waitForTimeout(400); await editor((e) => { e.commands.focus('end'); });
  await type('"yes" - loudly'); await says('They said “yes” – loudly', 'in a suggestion');
  const runs = (await json()).content[0].content; assert.deepEqual(runs.map((r) => !!r.marks?.some((m) => m.type === 'suggestIns')), [false, true], JSON.stringify(runs));
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Editing/ }).first().click();
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(500); await d.getByRole('button', { name: /Menu/ }).first().click().catch(() => {}); await d.keyboard.press('Escape');
  assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= 391));
  console.log('PASS automatic corrections: typing, Backspace, Undo, kept as written, lists, your own list, switches, suggesting');
});
