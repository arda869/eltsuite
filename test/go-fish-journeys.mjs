// Go fish in the browser: a group of three plays a whole round (one with the 3D table, the others with the plain one,
// as on a device with no 3D), the teacher's pane, a game against the computer by speaking, by typing and by tapping,
// the teacher's own changes, and the cards on paper. Speech is a stand-in: what the learner "says" is `window.__say`.
import { HEARD } from './heard.mjs';
import assert from 'node:assert/strict';
import { tabs } from './tabs.mjs';

const NAMES = ['Mia', 'Leo', 'Sara'];
/** A browser with a stand-in for listening, which notes what is said aloud. `hears`: 'yes', 'refused' or 'no'. */
export const speech = hears => `(() => {
  window.__miniQuality = 0; ${HEARD}
  const Ear = ${hears === 'no'} ? undefined : class {
    static available = async () => 'available';
    start() { setTimeout(() => {
      if (${hears === 'refused'}) { this.onerror?.({ error: 'not-allowed' }); this.onend?.(); return; }
      const said = window.__say ?? [];
      if (said.length) this.onresult?.({ results: [Object.assign(said.map(transcript => ({ transcript })), { isFinal: true })] });
      setTimeout(() => this.onend?.(), 300);
    }, 60); }
    stop() { this.onend?.(); } abort() { this.onend?.(); }
  };
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: Ear }); Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: Ear });
})()`;
/** No 3D on this device. */
export const FLAT = 'window.__miniPlain = true';

export const stored = p => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
/** The demo lesson with one Go fish task, played by three learners in one group, or by each on their own. */
export async function lesson(s, way, kind = 'goFish', settings = {}) {
  s.ctx.setDefaultTimeout(60000);
  return s.p.evaluate(async ({ names, way, kind, settings }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`)), kept = names.map(n => roster.find(([, v]) => String(v.displayName).startsWith(n)));
    for (const [k] of roster) if (!kept.some(([x]) => x === k)) await fs.deleteDoc(fs.doc({}, k));
    d.uids = Object.fromEntries(kept.map(([, v], n) => [names[n], String(v.authUid)]));
    const node = newCommunicativeActivity(kind); node.attrs.id = 'fish'; node.attrs.settings = { ...node.attrs.settings, look: 'young', ...settings };
    // Enough tiles for three people.
    if (kind === 'dominoes') for (const [n, [title, match]] of [['big', 'small'], ['tall', 'short'], ['open', 'closed'], ['fast', 'slow'], ['young', 'old'], ['full', 'empty']].entries()) node.content.push({ ...node.content[0], attrs: { ...node.content[0].attrs, activityItemId: `more-${n}`, title, match } });
    d.task = await addTask(d.classId, d.itemId, 0, 'task', { title: 'Ask for what you need', instructions: '', content: { type: 'doc', content: [node] } });
    if (way === 'groups') await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/g1`), { name: 'Groups', groups: [{ id: 'g', name: 'Group 1', members: kept.map(([k]) => k.split('/').pop()) }] });
    if (way) await setTaskFlags(d.classId, d.itemId, d.task, way === 'groups' ? { interaction: 'groups', grouping: 'g1' } : { interaction: 'own' });
    return d;
  }, { names: NAMES, way, kind, settings });
}
export const openLesson = async (s, BASE, d) => { await s.p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`); await s.p.locator('.mode-btn').waitFor(); };
export const teach = async p => { await p.locator('.mode-btn').click(); await p.getByRole('menuitemradio', { name: /Teaching/ }).click(); };
export const learner = async (s, BASE, d, name, scripts, size = { width: 1280, height: 800 }) => { const p = await s.ctx.newPage(); for (const x of scripts) await p.addInitScript(x); await p.setViewportSize(size); await p.goto(`${BASE}/learn/${d.itemId}?as=${name}`); return p; };
const room = async p => Object.entries(await stored(p)).find(([k]) => /\/activities\/[^/]+\/rooms\//.test(k))?.[1];
const until = async (p, what, test, arg) => { for (let n = 0; n < 240; n++) { const r = await room(p); if (r?.state?.fish && test(r.state.fish, arg)) return r; await p.waitForTimeout(250); } throw Error('Still waiting: ' + what + '. ' + JSON.stringify((await room(p))?.state?.fish)?.slice(0, 600)); };
export const press = async (p, role, name, scope = p) => { await p.bringToFront(); const b = scope.getByRole(role, { name, exact: typeof name === 'string' }).first(); await b.waitFor(); await b.click(); };
/** Nothing in the game reaches past its frame, and the page does not scroll sideways. */
async function fits(p, name) {
  const out = await p.evaluate(() => { const box = document.querySelector('.gft, .gf').getBoundingClientRect(); return [...document.querySelectorAll('.gft-hand button, .gft-acts button, .gft-seats button, .gft-ask, .gft-choices button')].map(x => [x.getAttribute('aria-label') || x.textContent, x.getBoundingClientRect()]).filter(([, r]) => r.width && (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2)).map(([t]) => t).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ['the page scrolls sideways'] : []); });
  assert.deepEqual(out, [], name);
}

async function group(s, BASE, axe) {
  const d = await lesson(s, 'groups'); await s.p.addInitScript(() => { window.__miniQuality = 0; }); await openLesson(s, BASE, d);
  const P = { Mia: await learner(s, BASE, d, 'Mia', [speech('no')]), Leo: await learner(s, BASE, d, 'Leo', [speech('no'), FLAT]), Sara: await learner(s, BASE, d, 'Sara', [speech('no'), FLAT], { width: 390, height: 844 }) };
  // One page is in front at a time, and only that one draws its 3D table.
  tabs([s.p, ...Object.values(P)]); await s.p.bringToFront(); await teach(s.p);
  await until(s.p, 'the cards are dealt', f => f.step === 'ask');
  await P.Mia.bringToFront(); await P.Mia.locator('.gft[data-ready]').waitFor({ timeout: 120000 }); await P.Leo.locator('.gf-hand').waitFor();
  assert.equal(await P.Leo.locator('.gft').count(), 0, 'a device with no 3D has the plain table');
  assert.equal(await P.Mia.locator('.talk-btn').count(), 0, 'people asking each other need no microphone');
  const nameOf = Object.fromEntries(Object.entries(d.uids).map(([n, uid]) => [uid, n]));
  // Each learner's device holds their own cards, and the pictures of families they have a card of.
  const sealed = async () => { const all = await stored(s.p), state = (await room(s.p)).state; for (const [n, uid] of Object.entries(d.uids)) { const v = Object.entries(all).find(([k]) => k.endsWith(`/views/${uid}`))[1]; assert.deepEqual(Object.keys(v.state.fish.hands), [uid], `${n} is sent one hand`); assert.deepEqual(v.state.fish.hands[uid], state.fish.hands[uid]); assert.deepEqual(v.state.fish.log, []); } };
  await sealed();
  // The teacher sees them all, by family, in the right-hand pane.
  await s.p.bringToFront(); const pane = s.p.locator('.gf-pane'); await pane.waitFor();
  assert.equal(await pane.locator('.gf-pane-seats > li').count(), 3); assert.equal(await pane.locator('.gf-pane-turn').count(), 1);
  const looks = async (p, name) => { await p.bringToFront(); await axe(p, name); };
  await looks(s.p, 'Go fish: teaching, everyone’s cards'); await looks(P.Mia, 'Go fish: a learner at the 3D table'); await looks(P.Leo, 'Go fish: the plain table');
  await fits(P.Mia, 'everything fits on a computer');

  let swaps = 0, noes = 0;
  for (let n = 0; n < 60; n++) {
    const { state: { fish: f }, config } = await room(s.p); if (f.step === 'won') break;
    const items = config.items, of = id => items.find(i => i.id === id), fam = id => of(id).match, me = f.step === 'answer' ? f.ask.to : f.seats[f.turn].id, p = P[nameOf[me]], hand = f.hands[me], flat = p !== P.Mia;
    const hold = x => hand.filter(id => fam(id) === x).length;
    if (f.step === 'ask') {
      const need = items.filter(i => !hand.includes(i.id) && hold(i.match)).sort((a, b) => (hold(b.match) - hold(a.match)) * (swaps ? 1 : -1))[0], has = f.seats.find(x => f.hands[x.id].includes(need.id)).id, to = noes ? has : f.seats.find(x => x.id !== me && x.id !== has).id;
      const mine = of(hand.find(id => fam(id) === need.match)).title, box = p.locator(flat ? '.gf-hand' : '.gft-hand');
      const small = p.locator(flat ? '.gf-choices' : '.gft-choices').getByRole('button', { name: need.title, exact: true }), pick = async (timeout) => { if (await box.getByRole('button', { name: mine, exact: true }).first().getAttribute('aria-pressed') !== 'true') await press(p, 'button', mine, box); await small.waitFor({ timeout }); if (await small.getAttribute('aria-pressed', { timeout }) !== 'true') await small.click({ timeout }); };
      await pick(15000).catch(() => pick(60000)); /* a page that was behind the others may deal its new turn after the first press, and the card is chosen again */
      await press(p, 'button', `Ask ${nameOf[to]}`); await p.locator(flat ? '.gf-go' : '.gft-acts .mini-go').first().click(); if (to !== has) noes++;
    } else if (f.step === 'answer') {
      // The wrong answer is not taken: the learner is told to look again.
      const yes = hand.includes(f.ask.card), wrong = () => press(p, 'button', yes ? 'No, sorry.' : 'Yes, here you are.'), look = p.getByText('Look at your cards again.', { exact: false }).first(); await wrong(); await look.waitFor({ timeout: 15000 }).catch(async () => { await wrong(); await look.waitFor(); }); /* a page that was behind the others may still be drawing this question as it is pressed: once more */
      assert.equal((await room(s.p)).state.fish.n, f.n); await press(p, 'button', yes ? 'Yes, here you are.' : 'No, sorry.');
    } else if (f.step === 'please') await press(p, 'button', /^Can I have (it|them), please\?$/);
    else { const give = hand.filter(id => id !== f.last.card).sort((a, b) => hold(fam(a)) - hold(fam(b)))[0]; await press(p, 'button', of(give).title, p.locator(flat ? '.gf-hand' : '.gft-hand')); await press(p, 'button', 'Give this card'); swaps++; }
    const next = (await until(s.p, `the move after “${f.step}”`, (x, n) => x.n > n, f.n).catch(async e => { throw Error(`${await p.evaluate(() => [...document.querySelectorAll('[role="alert"], .gft-acts, .gf-go, .gf-tell, .gf-line')].map(x => `${x.textContent}${x.disabled ? ' (off)' : ''}`).join(' | '))}: ${e.message}`); })).state.fish;
    if (!['give', 'won'].includes(next.step)) for (const x of next.seats) assert.equal(next.hands[x.id].length, next.sizes[x.id], 'everyone keeps the same number of cards');
  }
  const f = (await room(s.p)).state.fish; assert.equal(f.step, 'won'); assert.ok(swaps >= 1 && noes, `swaps ${swaps}, noes ${noes}`); await sealed();
  const winner = nameOf[f.winner]; await P[winner].bringToFront(); await P[winner].getByText('You win this round').first().waitFor();
  const other = NAMES.find(n => n !== winner && n !== 'Mia') ?? 'Mia'; await P[other].bringToFront(); await P[other].getByText(`${winner} wins this round`).first().waitFor();
  await looks(P.Mia, 'Go fish: the end of a round');
  await press(P[winner], 'button', 'Deal again'); await until(s.p, 'a new round', x => x.round === 2 && x.step === 'ask');
  await s.p.bringToFront(); await pane.locator('.gf-wins').first().waitFor();
  // Somebody has gone: the teacher takes them out, and the others are dealt new cards.
  await pane.locator('.gf-pane-seats > li').filter({ hasText: 'Sara' }).getByRole('button', { name: 'Remove' }).click();
  await until(s.p, 'two at the table', x => x.seats.length === 2); await pane.getByRole('button', { name: 'Bring back' }).click(); await until(s.p, 'three again', x => x.seats.length === 3);
  return s;
}

/** One learner against the computer. */
async function alone(s, BASE, axe) {
  const d = await lesson(s, 'own'), p = await learner(s, BASE, d, 'Mia', [speech('yes')]), view = async () => Object.entries(await stored(p)).find(([k]) => k.includes('/rooms/solo-'))[1];
  await p.locator('.gft[data-ready], .ca button').first().waitFor({ timeout: 120000 }); const start = p.getByRole('button', { name: /^(Start|Play)/ }); if (!await p.locator('.gft').count() && await start.count()) await start.first().click();
  await p.locator('.gft[data-ready]').waitFor({ timeout: 120000 });
  const uid = d.uids.Mia, say = words => p.evaluate(w => { window.__say = w; }, words), wait = async (what, test) => { for (let n = 0; n < 240; n++) { const r = await view(); if (test(r.state.fish)) return r; await p.waitForTimeout(250); } throw Error('Still waiting: ' + what); };
  let r = await view(); assert.deepEqual(r.state.fish.seats.map(x => !!x.computer), [false, true, true, true]); assert.equal(await p.locator('.gft-seats li').count(), 3);
  await axe(p, 'Go fish: against the computer');
  // Pause stops the computer players, and carries on where it was.
  await press(p, 'button', 'Pause'); await p.getByRole('dialog', { name: 'Paused' }).waitFor(); await press(p, 'button', 'Carry on', p.getByRole('dialog', { name: 'Paused' }));
  const heard = () => p.evaluate(() => window.__spoken); let unsure = false, wrong = false, polite = false, typed = false, turns = 0, won = 0;
  for (let n = 0; n < 200; n++) {
    r = await view(); const f = r.state.fish, voices = await heard(), enough = turns >= 3 && polite && typed && wrong && voices.some(([t]) => /^Do you have /.test(t)) && new Set(voices.map(([, v]) => v)).size >= 2;
    if (enough) break;
    if (f.step === 'won') { won++; await press(p, 'button', 'Deal again'); await wait('a new round', x => x.round > f.round && x.step !== 'won'); continue; }
    const me = f.step === 'answer' ? f.ask.to : f.seats[f.turn].id, items = r.config.items, of = id => items.find(i => i.id === id), hand = f.hands[uid];
    if (me !== uid) { await wait('the computer moves by itself', x => x.n > f.n); continue; }
    if (f.step === 'ask') {
      turns++; const hold = x => hand.filter(id => of(id).match === x).length, need = items.filter(i => !hand.includes(i.id) && hold(i.match)).sort((a, b) => hold(b.match) - hold(a.match))[0], to = f.seats.find(x => f.hands[x.id].includes(need.id)), many = /s$/.test(need.title) || ['chocolate', 'milk', 'water', 'coffee', 'juice', 'toast', 'butter', 'jam', 'honey'].includes(need.title);
      const talk = p.locator('.gft-acts .talk-btn');
      if (!unsure) { // Words that could be nothing here: nothing is asked, and nothing is made up.
        unsure = true; await say(['good morning everybody']); await talk.click(); await p.getByText('We couldn’t match that to a card.', { exact: false }).first().waitFor(); assert.equal((await view()).state.fish.n, f.n);
      }
      if (turns >= 2 && !typed) { // Help, then typing instead.
        typed = true; await press(p, 'button', of(hand.find(id => of(id).match === need.match)).title, p.locator('.gft-hand')); const small = p.locator('.gft-choices').getByRole('button', { name: need.title, exact: true }); if (await small.getAttribute('aria-pressed') !== 'true') await small.click();
        await press(p, 'button', 'Help me'); await p.getByText('It starts like this:', { exact: false }).first().waitFor(); await press(p, 'button', 'Show me the question'); await p.locator('.gft-ask').getByText('Do you have', { exact: false }).waitFor();
        await press(p, 'button', `Ask ${to.name}`, p.locator('.gft-seats')); await press(p, 'button', 'Type instead'); await p.getByLabel('Type your question').fill(`Do you have ${need.title}?`); await press(p, 'button', 'Ask', p.locator('.gft-type'));
      } else {
        // Someone who typed keeps typing until they choose to speak again.
        const back = p.getByRole('button', { name: 'Speak instead' }); if (await back.count()) await back.click();
        await talk.waitFor(); await say([`${to.name}, do you have ${many ? 'any' : 'a'} ${need.title}?`]); await talk.click();
      }
      await wait('the question is asked', x => x.n > f.n);
    } else if (f.step === 'answer') {
      const yes = hand.includes(f.ask.card), talk = p.locator('.gft-acts .talk-btn'); await talk.waitFor();
      if (!wrong) { wrong = true; await say([yes ? 'no sorry' : 'yes here you are']); await talk.click(); await p.getByText('Look at your cards again.', { exact: false }).first().waitFor(); assert.equal((await view()).state.fish.n, f.n); }
      await say([yes ? 'yes here you are' : 'no sorry']); await p.locator('.gft-acts .talk-btn:not([disabled])[aria-pressed="false"]').click(); await wait('the answer is given', x => x.n > f.n);
    } else if (f.step === 'please') { polite = true; await say(['can I have it please']); await p.locator('.gft-acts .talk-btn').click(); await wait('the card crosses the table', x => x.n > f.n); }
    else { await press(p, 'button', of(hand.find(id => id !== f.last.card)).title, p.locator('.gft-hand')); await press(p, 'button', 'Give this card'); await wait('a card goes back', x => x.n > f.n); }
  }
  assert.ok(unsure && wrong && typed && polite, `turns ${turns}, unsure ${unsure}, wrong ${wrong}, typed ${typed}, polite ${polite}, rounds won ${won}`);
  const all = await heard(); assert.ok(all.some(([t]) => /^Do you have (a|an|any) /.test(t)), JSON.stringify(all.slice(0, 6))); assert.ok(new Set(all.map(([, v]) => v)).size >= 2, 'the computer players have different voices');
  assert.ok(await p.evaluate(() => performance.getEntriesByType('resource').every(x => !/recordingSpeech/.test(x.name))), 'a learner’s game makes no recordings');
  await p.close();

  // No permission for the microphone, and a browser that can't listen: typing is there at once, and so is tapping.
  for (const [who, hears] of [['Leo', 'refused'], ['Sara', 'no']]) {
    const q = await learner(s, BASE, d, who, [speech(hears)], who === 'Sara' ? { width: 390, height: 844 } : { width: 844, height: 390 });
    const own = async () => Object.entries(await stored(q)).find(([k, v]) => k.includes('/rooms/solo-') && v.state.people[0].id === d.uids[who])?.[1];
    await q.locator('.gft[data-ready]').waitFor({ timeout: 120000 }); await fits(q, `${who}’s screen holds everything`);
    let f = (await own()).state.fish; assert.equal(f.seats[f.turn].id, d.uids[who], 'the learner starts');
    if (hears === 'refused') { await q.locator('.gft-acts .talk-btn').click(); }
    await q.getByLabel('Type your question').waitFor(); await axe(q, `Go fish: ${hears === 'refused' ? 'microphone refused' : 'a browser that can’t listen'}`);
    const items = (await own()).config.items, hand = f.hands[d.uids[who]], need = items.find(i => !hand.includes(i.id) && hand.some(id => items.find(x => x.id === id).match === i.match));
    await q.getByLabel('Type your question').fill(`${f.seats[1].name}, have you got ${need.title}?`); await press(q, 'button', 'Ask', q.locator('.gft-type'));
    for (let n = 0; n < 60 && (await own()).state.fish.n === f.n; n++) await q.waitForTimeout(250); assert.ok((await own()).state.fish.n > f.n, 'typed and asked'); await q.close();
  }
  return s;
}

async function editing(s, BASE, axe) {
  const d = await lesson(s, ''), t = s.p; await openLesson(s, BASE, d); const sheet = t.locator('.gf-sheet').first(); await sheet.waitFor();
  assert.equal(await t.locator('[data-fish-card]').count(), 20);
  const pick = async (label, choice) => { await t.getByLabel(label, { exact: label === 'Look' }).first().click(); const all = t.getByRole('option'); await (typeof choice === 'number' ? all.nth(choice) : all.filter({ hasText: choice }).first()).click(); };
  // A click chooses a card: nothing moves, and its settings are on the right.
  const before = await sheet.boundingBox(); await t.locator('.ca-part[data-part="1:title"]').click(); await t.getByLabel('Learners ask for').waitFor(); const after = await sheet.boundingBox(); assert.ok(Math.abs(before.height - after.height) < 1 && Math.abs(before.width - after.width) < 1);
  await pick('Learners ask for', 1); await pick('Learners ask for', 0);
  // The word is typed on in its place, and the picture stays in sight above it.
  const [pic, box] = [await t.locator('[data-fish-card]').nth(1).locator('.gfc-pic').boundingBox(), await t.locator('.ca-part-edit').boundingBox()]; assert.ok(box.y >= pic.y + pic.height - 2, JSON.stringify([pic, box]));
  await axe(t, 'Go fish: editing a card');
  await t.locator('.ca-part[data-part="0:match"]').click(); const name = t.getByLabel('Family name'); await name.fill('Things from trees'); await name.press('Tab');
  await t.locator('.gf-set-name', { hasText: 'Things from trees' }).waitFor(); assert.equal(await t.locator('.gf-set-name').count(), 5, 'all four cards changed together');
  await t.getByRole('button', { name: 'Add a family' }).first().click(); await t.waitForFunction(() => document.querySelectorAll('[data-fish-card]').length === 24);
  await t.getByRole('button', { name: 'Remove this family' }).click(); await t.waitForFunction(() => document.querySelectorAll('[data-fish-card]').length === 20);
  await pick('What learners ask', 'Have you got'); await t.getByText('“Have you got', { exact: false }).first().waitFor();
  await pick('Look', 'Adult'); await pick('Use a ready set', 'Animals'); await t.locator('.gf-set-name', { hasText: 'Pets' }).waitFor();
  const kept = await (async () => { for (let n = 0; n < 60; n++) { const a = JSON.stringify(Object.entries(await stored(t)).filter(([k]) => k.includes(`/tasks/${d.task}`))).replaceAll('\\', ''); if (/"look":"adult"/.test(a) && /Pets/.test(a)) return a; await t.waitForTimeout(250); if (n === 59) return a; } })();
  assert.match(kept, /"look":"adult"/); assert.match(kept, /Pets/); assert.match(kept, /"fishForm":"got"/, 'the changes are kept with the lesson');
  await pick('Look', 'Simple'); for (let n = 0; ; n++) { if (/"look":"simple"/.test(JSON.stringify(await stored(t)).replaceAll('\\', ''))) break; assert.ok(n < 60, 'the simple look is kept with the lesson'); await t.waitForTimeout(250); }
  // On paper: cards to cut out, all pictures and no words, and how to play only in the teacher's notes.
  const paper = await t.evaluate(async () => {
    const { printActivity } = await import('/src/communicative/print.ts'), { configFromNode } = await import('/src/communicative/model.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts');
    const pieces = printActivity({ ...configFromNode(newCommunicativeActivity('goFish')), id: 'x' }), doc = new DOMParser().parseFromString(pieces[0].html, 'text/html');
    return { cards: doc.querySelectorAll('.pa-fish').length, big: doc.querySelectorAll('.pa-fish-main img').length, small: doc.querySelectorAll('.pa-fish-rest img').length, words: doc.body.textContent.trim(), cut: pieces[0].cutout, notes: pieces.slice(1).map(x => [x.teacher, x.html]) };
  });
  assert.deepEqual([paper.cards, paper.big, paper.small, paper.words, paper.cut], [20, 20, 60, '', true]); assert.equal(paper.notes.length, 1); assert.equal(paper.notes[0][0], true); assert.match(paper.notes[0][1], /Do you have/);
  return s;
}

const snaps = async (p, name) => { if (process.env.SET_GAME_SHOTS) { await p.bringToFront(); await p.screenshot({ path: `${process.env.SET_GAME_SHOTS}/${name}.png` }); } };
const whole = async (b, what) => assert.ok(await b.evaluate(x => { const r = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), `${what}: the whole name is on the button, on the screen`);
/** A player leaves a game of three: one wait, then the computer plays for them. Then another goes, and the last plays on with the computer. */
async function left(s, BASE, axe) {
  const d = await lesson(s, 'groups'); await openLesson(s, BASE, d);
  const P = { Mia: await learner(s, BASE, d, 'Mia', [speech('no'), FLAT]), Leo: await learner(s, BASE, d, 'Leo', [speech('yes')]), Sara: await learner(s, BASE, d, 'Sara', [speech('yes'), FLAT], { width: 390, height: 844 }) };
  tabs([s.p, ...Object.values(P)]); await s.p.bringToFront(); await teach(s.p); await until(s.p, 'the cards are dealt', f => f.step === 'ask');
  for (const p of Object.values(P)) { await p.bringToFront(); await p.locator('.gf-hand, .gft[data-ready]').first().waitFor({ timeout: 120000 }); }
  const nameOf = Object.fromEntries(Object.entries(d.uids).map(([n, uid]) => [uid, n])), seat = (f, n) => f.seats.find(x => x.who.includes(d.uids[n]));
  const go = async n => { const at = P[n].url(); await P[n].goto('about:blank'); return at; };
  /** One move by a person on the plain or the 3D table, or the computer's own. */
  const move = async () => {
    const { state: { fish: f }, config } = await room(s.p), x = f.step === 'answer' ? f.seats.find(y => y.id === f.ask.to) : f.seats[f.turn], of = id => config.items.find(i => i.id === id);
    // A lucky deal is won before she has had her turns: the cards are dealt again, and the computer still plays for her.
    if (f.step === 'won') { await press(P.Sara, 'button', 'Deal again'); const next = (await until(s.p, 'the next round', x => x.round > f.round && x.step !== 'won')).state.fish; assert.ok(seat(next, 'Mia').gone && seat(next, 'Mia').computer, 'the computer plays for her in the next round too'); return next; }
    if (!x.computer) {
      const p = P[nameOf[x.id]], hand = f.hands[x.id], at3 = p === P.Leo, box = p.locator(at3 ? '.gft-hand' : '.gf-hand');
      if (f.step === 'ask') { const need = config.items.find(i => !hand.includes(i.id) && hand.some(id => of(id).match === i.match)), mine = of(hand.find(id => of(id).match === need.match)).title, to = f.seats.find(y => y.id !== x.id);
        await press(p, 'button', mine, box); await press(p, 'button', need.title, p.locator(at3 ? '.gft-choices' : '.gf-choices')); await press(p, 'button', `Ask ${nameOf[to.id]}`);
        if (await p.getByRole('button', { name: 'Type instead' }).count()) return f; // with the computer it is said, and that is another journey
        await p.locator(at3 ? '.gft-acts .mini-go' : '.gf-go').first().click(); }
      else if (f.step === 'answer') await press(p, 'button', hand.includes(f.ask.card) ? 'Yes, here you are.' : 'No, sorry.');
      else if (f.step === 'please') await press(p, 'button', /^Can I have (it|them), please\?$/);
      else { await press(p, 'button', of(hand.find(id => id !== f.last.card)).title, box); await press(p, 'button', 'Give this card'); }
    }
    return (await until(s.p, `the move after “${f.step}” by ${x.name}`, (y, n) => y.n > n, f.n)).state.fish;
  };
  const first = (await room(s.p)).state.fish; assert.equal(first.seats[first.turn].id, d.uids.Mia); const mias = first.hands[d.uids.Mia], address = await go('Mia');
  await P.Sara.bringToFront(); const on = P.Sara.getByRole('button', { name: 'Carry on without Mia', exact: true }); assert.equal(await on.count(), 0); await on.waitFor({ timeout: 60000 }); await whole(on, 'a phone'); await axe(P.Sara, 'Go fish: somebody has gone'); await snaps(P.Sara, 'fish-left-phone');
  await P.Leo.bringToFront(); const on3 = P.Leo.getByRole('button', { name: 'Carry on without Mia', exact: true }); await on3.waitFor({ timeout: 60000 }); await whole(on3, 'the 3D table'); await fits(P.Leo, 'carrying on, on a computer'); await snaps(P.Leo, 'fish-left-computer');
  await on3.click(); let f = (await until(s.p, 'the computer plays for Mia', x => seat(x, 'Mia').gone)).state.fish; assert.deepEqual(f.hands[d.uids.Mia].length, mias.length);
  for (let n = 0, mia = 0; n < 40 && mia < 2; n++) { const was = f; f = await move(); if (was.step === 'ask' && was.seats[was.turn].id === d.uids.Mia) mia++; assert.equal(await on.count() + await on3.count(), 0, 'nobody waits for her again'); if (n === 39) assert.fail('she has her turns'); }
  assert.equal(await P.Leo.locator('.talk-btn').count(), 0, 'with somebody else here, people speak to each other'); await snaps(P.Sara, 'fish-computer-plays-phone'); await snaps(P.Leo, 'fish-computer-plays-computer');
  await s.p.bringToFront(); await s.p.locator('.gf-pane').getByText('The computer plays for them').waitFor(); await snaps(s.p, 'fish-left-teacher');
  // Mia comes back to her own hand.
  await P.Mia.goto(address); await P.Mia.bringToFront(); await P.Mia.locator('.gf-hand').waitFor(); await until(s.p, 'Mia is back', x => !seat(x, 'Mia').gone && !seat(x, 'Mia').computer);
  return s;
}
/** The games with no computer players: the others carry on, her turns are missed, and she has them again when she is back. */
const turns = (kind, size, { play, early, before, settings, after, over, next = 'Leo', name = kind } = {}) => async (s, BASE, axe) => {
  const d = await lesson(s, 'groups', kind, settings), at = async () => (await room(s.p))?.state, wait = async (what, test) => { for (let n = 0; n < 240; n++) { const x = await at(); if (x && test(x)) return x; await s.p.waitForTimeout(250); } throw Error(`${kind}, still waiting: ${what}. ${JSON.stringify(await at())?.slice(0, 500)}`); };
  await openLesson(s, BASE, d); const mia = await learner(s, BASE, d, 'Mia', []), leo = await learner(s, BASE, d, 'Leo', [], size); tabs([s.p, mia, leo]); await s.p.bringToFront(); await teach(s.p); await wait('it has started', x => x.phase === 'running');
  const address = mia.url(), all = { s, BASE, d, mia, leo, at, wait, size }; await mia.locator('.ca').first().waitFor(); if (early) await early(all); await mia.goto('about:blank'); if (before) await before(all); await leo.bringToFront();
  const on = leo.getByRole('button', { name: 'Carry on without Mia', exact: true }); await on.waitFor({ timeout: 60000 }); await snaps(leo, `${name}-left`); await whole(on, kind); await axe(leo, `${kind}: somebody has gone`); await on.click();
  const line = leo.getByText(kind === 'dominoes' ? 'The computer is playing for Mia.' : 'You’re playing without Mia for now.');
  const gone = await wait('nobody waits for Mia', x => x.gone?.includes(d.uids.Mia)); if (kind !== 'dominoes') { if (next) assert.equal(gone.people[gone.turn].id, d.uids[next]); } else if (!over) assert.notEqual(gone.people[gone.turn].id, d.uids.Mia);
  if (gone.phase === 'running') await line.waitFor(); else assert.ok(over && gone.correct, 'her tiles were the last ones'); await snaps(leo, `${name}-without`);
  if (play) await play(all);
  // A game that is over has nobody to be back: she sees what the others do.
  if (over) { await mia.goto(address); await mia.bringToFront(); await mia.getByText('The line is complete. Well done, everyone.').waitFor(); assert.equal(await mia.getByRole('button', { name: 'I’m back' }).count(), 0); return s; }
  await mia.goto(address); await wait('Mia is back', x => !x.gone?.length); await leo.bringToFront(); await line.waitFor({ state: 'detached' });
  if (after) await after(all);
  return s;
};
/** Snap: Leo and Sara turn the cards over, one after the other, and Mia's turn never comes. */
async function snapOn({ s, BASE, d, leo, at, wait }) {
  const sara = await learner(s, BASE, d, 'Sara', [], { width: 390, height: 844 }), P = { [d.uids.Leo]: leo, [d.uids.Sara]: sara }, seen = []; tabs([sara]);
  for (let n = 0; n < 4; n++) {
    const x = await at(), id = x.people[x.turn].id; seen.push(Object.keys(d.uids).find(k => d.uids[k] === id)); assert.ok(P[id], 'nobody waits for Mia again');
    await press(P[id], 'button', 'Turn over the next card'); await wait('the card is on the pile', y => y.snapTurned === x.snapTurned + 1);
    assert.equal(await P[id].getByRole('button', { name: /^Carry on without/ }).count(), 0);
  }
  assert.deepEqual(seen, ['Leo', 'Sara', 'Leo', 'Sara']); await sara.bringToFront(); await sara.getByText('You’re playing without Mia for now.').waitFor(); await snaps(sara, 'snap-without-phone');
}
const PHONE = { width: 390, height: 844 }, COMPUTER = { width: 1280, height: 800 };
/** Sara sits where Leo doesn't: on a phone beside his computer, or the other way round. */
const saraToo = async all => { all.sara ??= await learner(all.s, all.BASE, all.d, 'Sara', [], all.size.width < 760 ? COMPUTER : PHONE); tabs([all.sara]); return { Mia: all.mia, Leo: all.leo, Sara: all.sara }; };
const noWait = async p => assert.equal(await p.getByRole('button', { name: /^Carry on without/ }).count(), 0, 'nobody waits for Mia again');
/** Counters: whose turn it is chooses a space and says it, and the others in `votes` accept. */
async function moveCounter(all, name, votes) {
  const P = await saraToo(all), x = await all.wait(`it is ${name}’s turn`, y => y.people[y.turn].id === all.d.uids[name] && !y.counterMove), had = x.scores[all.d.uids[name]] ?? 0;
  await P[name].bringToFront(); await P[name].locator('.ct-space.target').first().click(); await all.wait('the move waits for the group', y => y.counterMove?.by === all.d.uids[name]);
  for (const v of votes) await press(P[v], 'button', 'Accept');
  return had;
}
const moved = (all, name, had) => all.wait(`${name}’s move counts`, y => !y.counterMove && y.scores[all.d.uids[name]] === had + 1);
/** Mia's turn never comes, and nobody waits for what she thinks of a move: with two left, one answer is enough. */
async function countersOn(all) {
  const names = Object.entries(all.d.uids), nameAt = y => names.find(([, uid]) => uid === y.people[y.turn].id)[0], seen = [];
  for (let n = 0; n < 4; n++) { const name = nameAt(await all.at()), other = name === 'Leo' ? 'Sara' : 'Leo'; seen.push(name); await moved(all, name, await moveCounter(all, name, [other])); for (const p of [all.leo, all.sara]) await noWait(p); }
  assert.deepEqual([...seen].sort(), ['Leo', 'Leo', 'Sara', 'Sara']); assert.notEqual(seen[0], seen[1]); await snaps(all.sara, `counters-on-${all.size.width < 760 ? 'computer' : 'phone'}`);
}
/** Mia moves, then Leo does, and Sara accepts: everybody is left waiting for Mia's answer. */
async function leosMove(all) { await moved(all, 'Mia', await moveCounter(all, 'Mia', ['Leo', 'Sara'])); all.had = await moveCounter(all, 'Leo', ['Sara']); }
const leoMoved = all => moved(all, 'Leo', all.had).then(() => countersOn(all));
/** Pass and write: this learner's line, as they type it. */
const writes = async (p, text) => { await p.bringToFront(); await p.getByPlaceholder('Write your line…').fill(text); await press(p, 'button', 'Pass it on'); };
const passes = async (all, names, round) => { const P = await saraToo(all); for (const n of names) await writes(P[n], `Line ${round + 1}, ${n}.`); };
/** Mia writes the first line, and the others the second too: now everybody waits for hers. */
const twoLines = async all => { await passes(all, ['Mia', 'Leo', 'Sara'], 0); await all.wait('the stories move on', x => x.round === 1); await all.mia.getByText('Pass and write · 2 of 4').waitFor(); };
const lineTwo = async all => { await passes(all, ['Leo', 'Sara'], 1); await all.leo.bringToFront(); await all.leo.locator('.pw-passed').waitFor(); };
/** The stories move on without her, and the story she held is written on by the next one. */
async function storyOn(all) {
  await all.wait('the stories move on', x => x.round === 2); for (const p of [all.leo, all.sara]) { await p.bringToFront(); await p.getByText('Pass and write · 3 of 4').waitFor(); await noWait(p); }
  await snaps(all.sara, `story-on-${all.size.width < 760 ? 'computer' : 'phone'}`); await passes(all, ['Leo', 'Sara'], 2); await all.wait('nobody waits for her again', x => x.round === 3);
}
/** Back for the last line, she has a story in front of her, and the teacher shows them all. */
async function storyEnds(all) {
  await all.mia.bringToFront(); await all.mia.getByText('Pass and write · 4 of 4').waitFor(); await passes(all, ['Leo', 'Sara'], 3); assert.equal((await all.at()).round, 3, 'they wait for her again'); await writes(all.mia, 'Line 4, Mia.'); const x = await all.wait('the stories are finished', y => y.round === 4);
  assert.deepEqual(x.stories.map(y => y.lines.length).sort(), [3, 3, 4]); await all.s.p.bringToFront(); await press(all.s.p, 'button', 'Show the stories');
  for (const p of [all.mia, all.leo, all.sara]) { await p.bringToFront(); assert.equal(await p.locator('.pw-story').first().waitFor().then(() => p.locator('.pw-story li').count()), 10, 'everybody reads every line'); } await snaps(all.leo, 'story-ends');
}
/** Dominoes: Leo and Sara put every tile of theirs that fits in the line, until it is finished or only Mia's is left to come. */
async function layTiles(all, enough = () => false) {
  const { s, BASE, d, leo, at, wait } = all; all.sara ??= await learner(s, BASE, d, 'Sara', [], { width: 390, height: 844 }); tabs([all.sara]);
  const { config } = await room(s.p), total = config.items.length, team = config.settings.dominoPlay === 'team', P = { [d.uids.Leo]: leo, [d.uids.Sara]: all.sara }, kept = x => JSON.stringify([x.line, x.turn, x.correct]);
  // Each tile answers the one before it, and the last one leads back to the first.
  const place = id => config.items.findIndex(i => i.id === id), fit = (x, id) => x.hands[id].flatMap(t => (place(t) === (place(x.line.at(-1)) + 1) % total ? [[t, 1]] : (place(t) + 1) % total === place(x.line[0]) ? [[t, 0]] : []))[0];
  for (let n = 0, x = await at(); ; n++) {
    assert.ok(n < total * 3, 'the line gets longer'); if (x.line.length === total || enough(x, n)) return x;
    const id = team ? Object.keys(P).find(p => fit(x, p)) : x.people[x.turn].id, p = P[id], [tile, end] = (id && fit(x, id)) ?? []; if (!p && !x.gone?.length) return x;
    assert.ok(p, 'nobody waits for Mia again'); await p.bringToFront();
    if (tile) { await p.locator('.dm-in-hand').nth(x.hands[id].indexOf(tile)).focus(); await p.keyboard.press('Enter'); await p.locator('.dm-end').nth(end).click(); }
    else await press(p, 'button', 'No tile fits · pass');
    const was = kept(x); x = await wait('the tile is in the line, or the turn has passed', y => kept(y) !== was);
  }
}
/** In turns: the computer plays one of Mia's tiles, and she comes back to those that are left, before the line is finished. */
async function someTiles(all) {
  const left = (await all.at()).hands[all.d.uids.Mia].length, x = await layTiles(all, (y, n) => n > 1 && y.hands[all.d.uids.Mia].length < left);
  assert.equal(x.phase, 'running'); assert.ok(x.hands[all.d.uids.Mia].length < left, 'the computer plays Mia’s tiles');
}
/** The computer puts Mia's tiles in, so the others can finish the line with theirs. */
async function finishLine(all) {
  const x = await layTiles(all); assert.equal(x.correct, true, 'the line is finished'); assert.deepEqual(Object.values(x.hands).flat(), [], 'every tile is in it, Mia’s too');
  await all.leo.bringToFront(); await all.leo.getByText('The line is complete. Well done, everyone.').waitFor(); await snaps(all.leo, 'dominoes-finished');
}

export const goFishJourneys = ({ session, BASE, axe, found }) => {
  const check = (p, name) => axe(p, name, found), run = play => async b => { const s = await session(b); await play(s, BASE, check); return s; };
  return {
    'Go fish: a group of three asks, swaps and wins, each hand is private, and the teacher sees them all': run(group),
    'Go fish: a player leaves, the others wait once, and the computer plays for them until they are back': run(left),
    'A board game on a phone: a player leaves, and the other carries on without them until they are back': run(turns('board', { width: 390, height: 844 })),
    'Pelmanism: a player leaves, and the other carries on without them until they are back': run(turns('memory', { width: 1280, height: 800 })),
    'Snap: a player leaves, and the others turn the cards over without them until they are back': run(turns('snap', { width: 1280, height: 800 }, { play: snapOn })),
    'Dominoes in turns: a player leaves, and the computer plays their tiles, until they are back': run(turns('dominoes', { width: 390, height: 844 }, { settings: { dominoPlay: 'hands' }, play: someTiles })),
    'Dominoes as a team: when only a tile of somebody who left fits, the computer plays it, and the line is finished': run(turns('dominoes', { width: 1280, height: 800 }, { settings: { dominoPlay: 'team' }, before: layTiles, play: finishLine, over: true, name: 'dominoes-team' })),
    'Counters: on a computer, a player leaves on their turn, and the others play and answer without them until they are back': run(turns('counters', COMPUTER, { play: countersOn })),
    'Counters: on a phone, a player leaves before they answer, and the move counts without them': run(turns('counters', PHONE, { settings: { counterOccupied: 'share' }, early: leosMove, play: leoMoved, next: 'Sara', name: 'counters-answer' })),
    'Pass and write: on a computer, a writer leaves, and the stories move on without them until they are back': run(turns('passWrite', COMPUTER, { settings: { passLines: 4 }, early: twoLines, before: lineTwo, play: storyOn, after: storyEnds, next: '' })),
    'Pass and write: on a phone, a writer leaves, and the stories move on without them until they are back': run(turns('passWrite', PHONE, { settings: { passLines: 4 }, early: twoLines, before: lineTwo, play: storyOn, after: storyEnds, next: '', name: 'passWrite-phone' })),
    'Go fish: on your own against the computer, by speaking, typing or tapping': run(alone),
    'Go fish: made and changed in the right-hand pane, and printed as cards to cut out': run(editing),
  };
};
