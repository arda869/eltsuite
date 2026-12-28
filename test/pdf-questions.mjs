// Questions put on a PDF's pages: their settings are in the pane, the file opens again whatever is in it,
// and learners never see the answers. Also the search, which moves only the pages, and a paragraph that
// grows too long for its place. Used by test/smoke.mjs.
import assert from 'node:assert/strict';
import { download, editTool, known, openBlock, openDoc, records, seedPdf, shot, textOf, tool } from './pdf-edit-journey.mjs';

export const MIA = 'learner-mia';
const box = (p) => p.locator('.pdf-box').last();
export async function addQuestion(p, name, x = 0.5, y = 0.62) {
  await tool(p, 'Add').click();
  await p.getByRole('menuitem', { name: 'Question', exact: true }).last().click();
  await p.getByRole('menuitem', { name, exact: true }).click();
  const r = await p.locator('.pdf-pagewrap').first().boundingBox();
  await p.mouse.click(r.x + x * r.width, r.y + y * r.height);
  await box(p).waitFor();
}
export const withMia = (p, role) => p.evaluate(async ({ uid, role }) => {
  const { doc, setDoc } = await import('/test/mock/firestore.ts');
  await setDoc(doc({}, 'users', uid), { role: 'learner', displayName: 'Mia Chan', email: 'mia@harbour.example' });
  const a = JSON.parse(localStorage.getItem('mockauth')); a[uid] = { uid, email: 'mia@harbour.example', displayName: 'Mia Chan' }; localStorage.setItem('mockauth', JSON.stringify(a));
  return { [uid]: { name: 'Mia Chan', email: 'mia@harbour.example', role } };
}, { uid: MIA, role });

export async function questionSettings(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'Questions on it');
  await openDoc(p, base, id);
  for (const [name, own, y] of [['Writing', 'Number of words', 0.62], ['Matching', '+ Add pair', 0.05], ['Put in order', 'Learners see the words shuffled and put them in order.', 0.13]]) {
    await addQuestion(p, name, 0.5, y);
    await p.locator('.pds-side').getByText(own, { exact: false }).first().waitFor();
    assert.equal(await p.locator('.pdf-box').locator('.el-panel, .match-edit, .mcq-prompt').filter({ visible: true }).count(), 0, `${name}: its form is not on the page`);
    await p.keyboard.press('Escape');
  }
  await shot(p, 'questions-settings');
  await p.waitForTimeout(600);
  await openDoc(p, base, id);
  assert.equal(await p.locator('.pdf-box').count(), 3, 'the file opens with every box in it');
  // Clicked again, its settings are back in the pane.
  await p.locator('.pdf-box').first().locator('.pf-paper, .ar-paper').filter({ visible: true }).first().click();
  await p.locator('.pds-side').getByText('Number of words').waitFor();
  // An item that can't be drawn says so in its place; the page and the other boxes are there.
  await p.evaluate(() => { const e = document.querySelector('.pdf-doc').editor; e.commands.insertContentAt(e.state.doc.firstChild.nodeSize - 1, { type: 'pdfBox', attrs: { page: 0, x: 0.1, y: 0.1, w: 0.3 }, content: [{ type: 'match', attrs: { id: 'm1', pairs: 7 } }] }); });
  await p.waitForTimeout(800);
  await openDoc(p, base, id);
  assert.equal(await p.locator('.pdf-box').count(), 4);
  // Choosing it doesn't close the file either.
  await p.evaluate(() => { const e = document.querySelector('.pdf-doc').editor; let at = -1; e.state.doc.descendants((n, pos) => { if (n.type.name === 'match' && n.attrs.pairs === 7) at = pos; }); e.commands.setNodeSelection(at); });
  await p.waitForTimeout(500);
  assert.equal(await p.locator('.pdf-box').count(), 4, 'the file stays open');
  await p.locator('.item-undrawn').first().waitFor();
  await shot(p, 'questions-undrawn');
  // What the broken item itself writes to the console is meant.
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/\.map is not a function|<(MatchView|Panel)>/.test(e)));
  return known(s);
}

export async function answersHidden(s, base) {
  const { p, ctx } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const members = await withMia(p, 'edit');
  const id = await seedPdf(p, 'worksheet', 'For Mia', members);
  await openDoc(p, base, id);
  await addQuestion(p, 'Gap');
  await p.keyboard.type('zebrafish'); await p.keyboard.press('Enter');
  await addQuestion(p, 'Put in order', 0.5, 0.72);
  await p.locator('.pds-side input[aria-label="The correct sentence"]').fill('Penguins walk very slowly today');
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  const look = async (role) => {
    await p.evaluate(async ({ id, uid, role }) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'sharedDocs', id), { [`members.${uid}.role`]: role }); }, { id, uid: MIA, role });
    const q = await ctx.newPage();
    await q.setViewportSize({ width: 1440, height: 900 });
    await q.addInitScript((u) => sessionStorage.setItem('mockuid', u), MIA);
    await openDoc(q, base, id);
    await q.locator('.pdf-box .ar-paper').nth(1).waitFor();
    // Everything drawn on the screen, the print engine's own part included, and what fields hold.
    const all = () => q.evaluate(() => { const out = []; const go = (n) => { if (n.nodeType === 3) out.push(n.data); if (n instanceof HTMLInputElement) out.push(n.value); if (n.nodeName === 'STYLE' || n.nodeName === 'SCRIPT') return; if (n.shadowRoot) go(n.shadowRoot); n.childNodes.forEach(go); }; go(document.body); return out.join(' '); });
    const seen = await all();
    assert.doesNotMatch(seen, /zebrafish/i, `${role}: the gap is empty`); assert.doesNotMatch(seen, /Penguins walk very slowly today/, `${role}: the sentence is shuffled`); assert.match(seen, /slowly/);
    // Clicking a question brings out nothing.
    for (const i of [0, 1]) { const b = await q.locator('.pdf-box').nth(i).boundingBox(); await q.mouse.click(b.x + 30, b.y + 12); await q.mouse.dblclick(b.x + 30, b.y + 12); await q.waitForTimeout(300); }
    assert.doesNotMatch(await all(), /zebrafish|Penguins walk very slowly today/i, `${role}: not when clicked either`);
    assert.equal(await tool(q, 'Add').count(), role === 'edit' ? 1 : 0);
    if (role === 'edit') { await tool(q, 'Add').click(); await q.getByRole('menuitem', { name: 'Shape', exact: true }).last().waitFor(); assert.equal(await q.getByRole('menuitem', { name: 'Question', exact: true }).count(), 0); await q.keyboard.press('Escape'); }
    await shot(q, 'answers-hidden-' + role);
    const file = await textOf(await download(q)); assert.doesNotMatch(file, /zebrafish|Penguins walk/i, 'nor in the download');
    await q.close();
  };
  await look('edit'); await look('view');
  // The teacher sees them as before; the copy for learners doesn't have them.
  await p.bringToFront();
  await p.locator('.gap-chip', { hasText: 'zebrafish' }).waitFor();
  await tool(p, 'Copies for learners').click();
  await p.locator('.cps canvas[data-drawn]').nth(1).waitFor({ timeout: 60000 });
  await shot(p, 'answers-copies');
  const save = async (name) => { await tool(p, 'Download').last().click(); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name }).click()]); const { readFile } = await import('node:fs/promises'); return textOf(new Uint8Array(await readFile(await f.path()))); };
  assert.doesNotMatch(await save('Download the learner’s copy'), /zebrafish|Penguins walk very/i);
  assert.match(await save('Download the teacher’s copy'), /zebrafish/i);
  assert.equal(await p.locator('.pds > .pdf-box').count(), 0, 'nothing is left behind on the page');
  return known(s);
}

export async function searchMovesPages(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1366, height: 768 });
  const id = await seedPdf(p, 'worksheet', 'Search it');
  await openDoc(p, base, id);
  // Something stands under the screen, as on a long page: the screen itself must still not move.
  const at = () => p.evaluate(() => ({ y: Math.round(document.querySelector('.pds-quick').getBoundingClientRect().top), off: [...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0 && !e.matches('.pdff-page, textarea, input')).map((e) => e.className) }));
  const was = await at();
  await p.keyboard.press('Control+f');
  await p.locator('.pdff-find-in').fill('sometimes cook');
  await p.waitForFunction(() => /1 of/.test(document.querySelector('.pdff-find-n')?.textContent || ''));
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  assert.deepEqual(await at(), was, 'the bars stay where they are');
  const [hit, page] = await Promise.all([p.locator('.pdf-hit-on').first().boundingBox(), p.locator('.pdff-page').boundingBox()]);
  assert.ok(hit.y > page.y && hit.y + hit.height < page.y + page.height, 'the words found are in view');
  await shot(p, 'search');
  return known(s);
}

export async function longerParagraph(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'A longer text');
  await openDoc(p, base, id);
  await editTool(p).click();
  await openBlock(p, 'Maria gets up');
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' After work she goes swimming, then she cooks dinner for the whole family and watches the news before bed.');
  await p.keyboard.press('Escape');
  await p.getByText('We made the letters a little smaller to fit the text on the page.').waitFor({ timeout: 30000 });
  for (let i = 0; i < 40 && !(await records(p, id))[0]?.fit; i++) await p.waitForTimeout(250);
  const [e] = await records(p, id);
  assert.ok(e.fit < 1 && e.fit >= 0.75, `a little smaller: ${e.fit}`);
  await p.waitForFunction(() => /beforebed/.test((document.querySelector('.pdf-words')?.textContent || '').replace(/\s+/g, '')), null, { timeout: 30000 });
  // On the page itself: the last line ends above the heading.
  const gap = await p.evaluate(() => { const t = [...document.querySelectorAll('.pdf-words span')], b = t.filter((x) => /bed\./.test(x.textContent)).at(-1).getBoundingClientRect(), h = t.find((x) => /Read the text/.test(x.textContent)).getBoundingClientRect(); return h.top - b.bottom; });
  assert.ok(gap > -3, `clear of the heading: ${gap}`);
  await shot(p, 'longer');
  // One Undo takes back the words and the size together.
  await p.getByRole('button', { name: /^Undo \(/ }).click();
  for (let i = 0; i < 40 && (await records(p, id)).length; i++) await p.waitForTimeout(250);
  assert.equal((await records(p, id)).length, 0);
  // Far too long: it says so, and the letters keep their size.
  await openBlock(p, 'Maria gets up');
  await p.keyboard.press('Control+End');
  await p.keyboard.insertText(' She has a long day and she writes about it in her diary every night.'.repeat(9));
  await p.keyboard.press('Escape');
  await p.getByText('This text is too long.', { exact: false }).waitFor({ timeout: 40000 });
  for (let i = 0; i < 40 && !(await records(p, id)).length; i++) await p.waitForTimeout(250);
  assert.equal((await records(p, id))[0].fit ?? 1, 1);

  return known(s);
}
