// The call inside an online lesson (src/components/rooms): the teacher's pane and the learner's strip,
// groups, listening, comparing, and what happens when a part of it fails. Calls are the stand-in in
// src/lib/callStandIn.ts, which the real engine drives as it drives Daily.
const NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lee', 'Ken Ho', 'Ana Silva', 'Tom Baker', 'Yuki Mori'];
const need = (ok, what) => { if (!ok) throw new Error(what); };

// An online lesson with a task in two private versions, seven learners and the class's own groups.
export async function lesson(s, BASE) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  s.d = await p.evaluate((names) => {
    const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), C = 'classes/' + d.classId, R = `${C}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if ([R, C + '/groupSets/', C + '/answers/', C + '/presence/'].some((x) => k.startsWith(x))) delete fs[k];
    Object.assign(fs[C], { name: 'A1 Evening', learnerCount: names.length, video: { url: 'mock:/class', room: 'class', at: 1 } });
    Object.assign(fs[`${C}/items/${d.itemId}`], { title: 'Making plans', sections: [], type: 'lesson', mode: 'online' });
    const old = Object.keys(fs).filter((k) => k.startsWith(C + '/learners/')), base = fs[old[0]], ids = {};
    const byFirst = Object.fromEntries(old.map((k) => [fs[k].displayName.split(' ')[0], k.split('/').pop()]));
    names.forEach((n, i) => { const f = n.split(' ')[0], id = byFirst[f] || 'extra' + i; ids[f] = id; fs[`${C}/learners/${id}`] = { ...(fs[`${C}/learners/${id}`] || { ...base, uid: null, authUid: null }), displayName: n }; });
    for (const k of old) if (!Object.values(ids).includes(k.split('/').pop())) delete fs[k];
    const code = 'classCodes/' + fs[C].classCode; fs[code] = { ...fs[code], roster: names.map((n) => ({ id: ids[n.split(' ')[0]], name: n })) };
    fs[C + '/groupSets/set'] = { name: 'Last lesson', createdAt: 1, groups: [['Mia', 'Leo'], ['Sara', 'Ken'], ['Ana', 'Tom'], ['Yuki']].map((g, i) => ({ id: 'g' + (i + 1), name: 'Group ' + (i + 1), members: g.map((n) => ids[n]) })) };
    const text = (t) => ({ type: 'text', text: t }), para = (...c) => ({ type: 'paragraph', content: c });
    const sheet = (free) => ({ type: 'doc', content: [para(text('You are free on ' + free + '.')), para(text('We can meet on '), { type: 'gap', attrs: { id: 'q1', answers: [] } }, text('.'))] });
    const task = (id, order, title, content, more = {}) => (fs[R + id] = { kind: 'task', title, instructions: '', content, order, hidden: false, locked: false, ...more });
    task('warm', 0, 'Days', { type: 'doc', content: [para(text('Say the days.'))] });
    task('meet-a', 1, 'When can we meet?', sheet('Monday and Thursday'), { variants: ['meet-b'], family: 'meet-a', variant: 'A' });
    task('meet-b', 1.5, 'When can we meet?', sheet('Tuesday and Thursday'), { family: 'meet-a', variant: 'B' });
    task('look', 2, 'Look back', { type: 'doc', content: [para(text('What was easy?'))] });
    for (const t of ['meet-a', 'meet-b']) fs[R + t + '/private/key'] = { q1: { kind: 'gap', answers: ['Thursday'] } };
    for (let i = 1; i <= 6; i++) fs['callRooms/r-' + i] = { name: 'r-' + i, url: 'mock:/r-' + i, state: 'free', at: Date.now() };
    localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('ll.callNoise', '0');
    return { ...d, ids, C };
  }, NAMES);
  s.at = `${BASE}/class/${s.d.classId}/lesson/${s.d.itemId}?task=meet-a`;
  return s.d;
}
export const put = (q, patch) => q.evaluate(async (patch) => {
  const { doc, setDoc, deleteDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts');
  for (const [k, v] of Object.entries(patch)) { if (v === null) { await deleteDoc(doc(db, k)); continue; } const x = { ...v }; for (const f of ['at', 'updatedAt']) if (typeof x[f] === 'number') x[f] = { __ts: x[f] }; await setDoc(doc(db, k), x, { merge: true }); }
}, patch);
const read = (q) => q.evaluate(() => JSON.parse(localStorage.mockfs));
const stats = (q) => q.evaluate(() => window.__callStats);
const seat = (q, d, room, people) => q.evaluate(([ids, room, people]) => {
  const m = JSON.parse(localStorage.mockcalls || '{}'); m[room] ??= {};
  for (const [n, o] of Object.entries(people)) { for (const r of Object.keys(m)) delete m[r]['s-' + n]; if (o) m[room]['s-' + n] = { name: n, userData: { key: ids[n], role: 'learner' }, audio: !!o.audio, video: !!o.video, net: o.net, at: Date.now() }; }
  localStorage.setItem('mockcalls', JSON.stringify(m)); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls }));
}, [d.ids, room, people]);
// Learners who are in the lesson and in the call.
async function here(q, d, who) {
  await put(q, Object.fromEntries(Object.entries(who).flatMap(([n, r]) => [
    [`${d.C}/presence/u-${n}`, { name: n, learnerId: d.ids[n], itemId: d.itemId, taskId: 'meet-a', at: Date.now() + 600000 }],
    [`${d.C}/ready/u-${n}`, { learnerId: d.ids[n], voice: 'ok', mic: false, net: 'good', inCall: true, away: [], at: Date.now(), ...r }]])));
  await seat(q, d, 'mock:/class', Object.fromEntries(Object.keys(who).map((n) => [n, {}])));
}
export async function teach(p, at) {
  await p.goto(at);
  await p.locator('.task-list .task-row').first().waitFor();
  await p.locator('.mode-btn').click();
  const live = p.getByRole('menuitemradio', { name: /Teaching/ });
  if (await live.count()) await live.click();
  await p.locator('.live-panel').waitFor();
}
export async function call(p) {
  await p.getByRole('button', { name: 'Start video', exact: true }).click();
  await p.locator('.rm-host .rm-pane').waitFor();
}
export async function learner(s, BASE, name, phone = true) {
  // Opened from the teacher's tab, so both share one process: the stand-in database saves all of itself
  // at once, and two processes doing that at the same moment lose each other's changes. Firestore doesn't.
  const [l] = await Promise.all([s.ctx.waitForEvent('page'), s.p.evaluate(() => void window.open('about:blank'))]);
  await l.evaluate(() => sessionStorage.clear()); // a new tab starts as a copy of the teacher's
  await l.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await l.goto(`${BASE}/dev.html?as=${name}`);
  await l.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1'); // signed in as the learner
  return l;
}
// Any button, menu or notice about the video, wherever it is in a lesson.
const videoThings = (p) => p.locator('.rm-pane, .rm-strip, .lv-bar, .vc-join, .vc-soon, .ks').or(p.getByRole('button', { name: /video room|start video|join (the )?video|turn (on|off) your (camera|microphone)|share your screen/i }));

// The call follows the dark theme: its buttons and words stay easy to see (4.5:1) on what is behind them.
async function readsInDark(p, what) {
  const was = await p.evaluate(() => { const t = document.documentElement.dataset.theme ?? ''; document.documentElement.dataset.theme = 'dark'; return t; });
  await p.waitForTimeout(400);
  const bad = await p.evaluate(() => {
    const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgb = (layers) => { cx.clearRect(0, 0, 1, 1); for (const c of layers) { cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); } return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [...document.querySelectorAll('.rm-pane *, .rm-board *, .rm-stage *, .rm-strip *, .rm-help *')].filter((el) => (el.matches('.rm-ctl button') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) && !el.closest('.rm-tile, .live-panel .live-panel, :disabled') && el.checkVisibility({ opacityProperty: true })).flatMap((el) => {
      const behind = []; for (let e = el; e; e = e.parentElement) behind.unshift(getComputedStyle(e).backgroundColor);
      const a = light(rgb(behind)), b = light(rgb([...behind, getComputedStyle(el).color])), x = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return x < 4.5 ? [`${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40)} ${x.toFixed(2)}`] : [];
    });
  });
  await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, was);
  need(!bad.length, `${what} can’t be read in the dark theme: ${bad.slice(0, 6).join('; ')}`);
}

export const roomsJourneys = ({ session, axe, BASE, out }) => ({
  'Rooms: the call docks in an online lesson, with groups, listening and two answers to compare (SOW-012 to 014)': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at);
    await here(p, d, { Mia: {}, Leo: {}, Sara: {}, Ken: { voice: 'blocked' }, Ana: {}, Yuki: { net: 'weak' } });
    await put(p, { [`${d.C}/presence/u-Tom`]: { name: 'Tom', learnerId: d.ids.Tom, itemId: '', taskId: '', at: Date.now() - 864e5 } });
    await call(p);
    const pane = p.locator('.rm-pane');
    need(!(await p.locator('.ks').count()), 'The floating call window is still there beside the docked call');
    for (const t of ['People', 'Groups', 'Task', 'Tools']) await pane.getByRole('tab', { name: t, exact: true }).waitFor();
    await pane.getByText('Not here yet').waitFor(); await pane.getByText('Microphone blocked').waitFor(); await pane.getByText('Weak connection').waitFor(); await pane.getByRole('button', { name: /^Call/  }).waitFor();
    await axe(p, 'Rooms: people', out);
    // The live bar and the call side by side: one Live chip, one End the lesson, nothing of the call in the bar, nothing off the screen.
    for (const width of [1280, 390, 1440]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await p.locator(width === 390 ? '.rm-strip.teacher' : '.rm-host .rm-pane').waitFor();
      await p.waitForFunction(() => { const r = [...document.querySelectorAll('.suite-topbar *')].map((e) => e.getBoundingClientRect()); return !r.some((x) => x.width && x.height && x.right > innerWidth + 1); }, null, { timeout: 5000 }).catch(() => { throw new Error(`The live bar runs off the screen at ${width} px`); });
      need(await p.getByRole('button', { name: 'End the lesson', exact: true }).count() === 1, `There should be one End the lesson at ${width} px`);
      // A phone's teaching screen has End the lesson in its bar and no Live chip: the room is for the task.
      need(await p.locator('.live-chip').count() === (width === 390 ? 0 : 1), `There should be ${width === 390 ? 'no' : 'one'} Live chip at ${width} px`);
      need(!(await p.locator('.suite-topbar').getByRole('button', { name: /video|camera|microphone|leave|record/i }).count()), `The call's controls are in the live bar at ${width} px`);
    }
    // Words being typed stay, and the call isn't joined again, when the video comes first and back.
    // Empty notes are folded to their bar while teaching.
    await p.locator('.pn-closed').click();
    await p.getByText('Add notes').click(); await p.locator('.pn-body .ProseMirror').focus(); await p.keyboard.type('Remember the date');
    await pane.getByRole('button', { name: 'Video first' }).click(); await p.locator('.rm-stage').waitFor();
    await axe(p, 'Rooms: video first', out);
    await p.getByRole('button', { name: 'Open for me' }).click(); await p.locator('.rm-stage').waitFor({ state: 'detached' });
    await p.getByText('Remember the date').first().waitFor();
    need((await stats(p)).joins.length === 1, 'Changing the arrangement joined the call again');
    // Groups start from the class's own, say what is missing, and move nobody.
    await pane.getByRole('tab', { name: 'Groups', exact: true }).click();
    const list = pane.getByRole('tabpanel').or(pane).first();
    await list.getByText('Microphone blocked').waitFor(); await list.getByText('Weak connection').waitFor();
    await pane.getByText(/has no partner/).first().waitFor();
    await axe(p, 'Rooms: check the groups', out); await readsInDark(p, 'The groups to check');
    await pane.getByRole('button', { name: 'Move Yuki', exact: true }).click();
    await p.getByRole('menuitem', { name: /Group 3/ }).first().click();
    await pane.locator('.rm-row', { hasText: 'Yuki' }).waitFor();
    need(!Object.keys(await read(p)).some((k) => k.includes('/groupRooms/')), 'Somebody was moved before the groups started');
    await pane.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    let fs = await read(p); const rec = (n) => fs[`${d.C}/groupRooms/${d.ids[n]}`];
    need(rec('Mia').url === rec('Leo').url && rec('Mia').sheet === 0 && rec('Leo').sheet === 1, 'Mia and Leo do not have sheets A and B in one group');
    need(rec('Mia').url !== rec('Sara').url && rec('Ana').url === rec('Yuki').url, 'The groups are not the ones on the plan');
    need(!!fs[`${d.C}/live/state`].timer, 'The groups have no timer');
    // The answers are read against the key as they come.
    await put(p, { [`${d.C}/answers/meet-a_u-Mia`]: { learnerUid: 'u-Mia', learnerId: d.ids.Mia, itemId: d.itemId, taskId: 'meet-a', responses: { q1: 'Thursday' }, checked: false, updatedAt: Date.now() }, [`${d.C}/answers/meet-a_u-Sara`]: { learnerUid: 'u-Sara', learnerId: d.ids.Sara, itemId: d.itemId, taskId: 'meet-a', responses: { q1: 'Monday' }, checked: false, updatedAt: Date.now() } });
    await p.locator('.rm-board').getByText('Matches the answer key').waitFor(); await p.locator('.rm-board').getByText('Doesn’t match the answer key').waitFor();
    await axe(p, 'Rooms: groups working', out); await readsInDark(p, 'The groups at work');
    // Tom arrives: a suggestion, and only the teacher's press moves him.
    await here(p, d, { Tom: {} }); const tom = p.locator('.rm-board').getByText('Tom has just arrived.'); await tom.waitFor();
    need(!(await read(p))[`${d.C}/groupRooms/${d.ids.Tom}`], 'Tom was put in a group before the teacher chose');
    await p.getByRole('button', { name: /^Put Tom in Group/ }).click(); await tom.waitFor({ state: 'detached' });
    await p.waitForFunction((k) => !!JSON.parse(localStorage.mockfs)[k], `${d.C}/groupRooms/${d.ids.Tom}`);
    // Listen: microphone off, only that group is told, one room at a time, one call object.
    await p.getByRole('button', { name: 'Listen to Group 1' }).click(); await p.getByText('You’re listening to Group 1').waitFor();
    fs = await read(p); need(rec('Mia').listening?.mode === 'listen' && rec('Leo').listening && !rec('Sara').listening, 'The wrong group was told the teacher is listening');
    need(await p.evaluate(() => { const r = JSON.parse(localStorage.mockcalls)['mock:/r-1'] ?? {}; return Object.values(JSON.parse(localStorage.mockcalls)).flatMap(Object.values).filter((x) => x.userData?.role === 'teacher').every((x) => !x.audio); }), 'The teacher can be heard while listening');
    await p.locator('.rm-listen').getByText('You are free on Monday and Thursday.').waitFor(); await p.locator('.rm-listen').getByText('You are free on Tuesday and Thursday.').waitFor(); // both sheets, for the teacher only
    await axe(p, 'Rooms: listening', out);
    const hold = p.getByRole('button', { name: /Hold to talk/ }), mic = () => p.evaluate(() => Object.values(JSON.parse(localStorage.mockcalls)).flatMap(Object.values).find((x) => x.userData?.role === 'teacher')?.audio);
    await hold.hover(); await p.mouse.down(); await p.waitForTimeout(150); need(await mic(), 'Hold to talk didn’t turn the microphone on');
    await p.mouse.up(); await p.waitForTimeout(150); need(!(await mic()), 'Letting go didn’t turn the microphone off');
    await p.getByRole('button', { name: 'Stop listening' }).click(); await p.locator('.rm-board').waitFor();
    await p.getByRole('button', { name: 'Join Group 2' }).click(); await p.getByRole('button', { name: 'Leave the group' }).waitFor();
    fs = await read(p); need(!rec('Mia').listening && rec('Sara').listening?.mode === 'join', 'Group 1 still thinks the teacher is there');
    // Everyone back: the rooms are closed, so nothing goes on being paid for.
    await p.getByRole('button', { name: 'Leave the group' }).click();
    await p.getByRole('button', { name: 'Bring everyone back' }).click(); await p.locator('.rm-board').waitFor({ state: 'detached' });
    fs = await read(p); need(!Object.keys(fs).some((k) => k.includes('/groupRooms/')), 'Someone is still sent to a group');
    need(Object.entries(fs).filter(([k]) => k.startsWith('callRooms/') && fs[k].state === 'used').length === 0, 'A group’s room is still open');
    const st = await stats(p); need(st.made === 1 && st.joins.length === st.leaves.length + 1, 'More than one room or call object was open: ' + JSON.stringify(st));
    // Two answers, names hidden until the teacher shows them.
    await pane.getByRole('button', { name: /Thursday/ }).first().click(); await pane.getByRole('button', { name: /Monday/ }).first().click();
    await pane.getByRole('button', { name: 'Show these two to the class' }).click(); await p.locator('.rm-two').waitFor();
    need(!/Mia|Leo|Sara|Ken/.test(JSON.stringify((await read(p))[`${d.C}/live/state`].compare)), 'The names went to the class with the answers');
    await axe(p, 'Rooms: two answers', out); await readsInDark(p, 'The two answers');
    await p.getByRole('button', { name: 'Show the names' }).click(); await p.locator('.rm-two').getByText('Mia').waitFor();
    await p.getByRole('button', { name: 'Stop showing' }).click(); await p.locator('.rm-two').waitFor({ state: 'detached' });
    return s;
  },

  'Rooms: a learner on a phone, from a blocked microphone to a group and back (SOW-012 to 014)': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await call(p);
    const l = await learner(s, BASE, 'Mia');
    await l.evaluate(() => sessionStorage.setItem('mockmic', 'blocked'));
    await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`);
    await l.getByRole('button', { name: 'Join the video' }).click();
    const strip = l.locator('.rm-strip'); await strip.waitFor();
    const help = l.locator('.rm-help'); await help.getByText('Your microphone is blocked.').waitFor();
    await axe(l, 'Rooms: blocked microphone on a phone', out);
    await l.evaluate(() => sessionStorage.removeItem('mockmic')); await help.getByRole('button', { name: 'Try again' }).click(); await help.waitFor({ state: 'detached' });
    need((await strip.boundingBox()).height < 110, 'The strip takes too much of the phone');
    need(await l.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The page is wider than the phone');
    // Leo is seated beside her; the groups start, and she goes to her own sheet, by sound first.
    await here(p, d, { Leo: {} });
    await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    await strip.getByText('Group 1').waitFor(); await strip.getByText(/you and Leo/).waitFor();
    await l.getByText('You are free on Monday and Thursday.').waitFor();
    need(!(await l.getByText('Tuesday and Thursday').count()), 'She can see Leo’s sheet');
    need((await stats(l)).made === 1, 'Going to the group made a second call object');
    const url = (await read(p))[`${d.C}/groupRooms/${d.ids.Mia}`].url;
    // The strip names the group a moment before the call has finished moving.
    need(await l.waitForFunction((u) => Object.values(JSON.parse(localStorage.mockcalls)[u] ?? {}).some((x) => x.name.startsWith('Mia') && x.audio && !x.video), url, { timeout: 15000 }).then(() => true, () => false), 'She did not arrive with her microphone on and her camera off');
    await seat(p, d, url, { Leo: { audio: true } }); await seat(l, d, url, { Leo: { audio: true } });
    await axe(l, 'Rooms: a group on a phone', out);
    await p.getByRole('button', { name: 'Listen to Group 1' }).click(); await strip.getByText('is listening.').waitFor();
    await p.getByRole('button', { name: 'Stop listening' }).click(); await strip.getByText('is listening.').waitFor({ state: 'detached' });
    // Leo drops out: she is told to wait, and the teacher is told who is alone.
    await put(p, { [`${d.C}/ready/u-Leo`]: null, [`${d.C}/live/state`]: { timer: { endsAt: Date.now() + 55000, total: 480 } } });
    await seat(p, d, url, { Leo: null }); await seat(l, d, url, { Leo: null });
    await strip.getByText('Leo lost the connection.').waitFor({ timeout: 30000 }); await strip.getByText('1 minute left').waitFor();
    await p.locator('.rm-board').getByText('Lost connection').waitFor();
    await p.getByRole('button', { name: 'Bring everyone back' }).click(); await strip.getByText('A1 Evening').waitFor();
    need((await stats(l)).joins.join() === ['mock:/class', url, 'mock:/class'].join(), 'She did not go class, group, class: ' + (await stats(l)).joins);
    // On a computer the task keeps its place under the strip.
    await l.setViewportSize({ width: 1440, height: 900 }); await axe(l, 'Rooms: a learner on a computer', out);
    // The teacher's own phone: the strip, and the pane from it.
    await p.setViewportSize({ width: 390, height: 844 }); await p.locator('.rm-strip').waitFor();
    await p.getByRole('button', { name: 'People, groups and answers' }).click(); await p.locator('.rm-pane').waitFor();
    need(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The teacher’s page is wider than the phone');
    await axe(p, 'Rooms: the teacher’s phone', out);
    return s;
  },

  'Rooms: if a part of it fails, nobody loses the call': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await call(p);
    const l = await learner(s, BASE, 'Mia', false);
    await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await l.getByRole('button', { name: 'Join the video' }).click(); await l.locator('.rm-strip').waitFor();
    await here(p, d, { Leo: {} }); await p.locator('.rm-pane').getByText('Not here yet · 5').waitFor(); // the groups are made from who is here
    // The group's room won't open, for the learner or the teacher. Both are back with the class.
    await p.evaluate(() => localStorage.setItem('mockcallbad', 'mock:/r-1 mock:/r-2 mock:/r-3 mock:/r-4 mock:/r-5 mock:/r-6'));
    await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    await l.getByText('We couldn’t open your group’s room.').waitFor({ timeout: 30000 }); await l.locator('.rm-strip').getByText('joined').waitFor({ timeout: 500 }).catch(() => {});
    const inClass = (role) => p.evaluate((role) => Object.values(JSON.parse(localStorage.mockcalls)['mock:/class'] ?? {}).some((x) => x.userData?.role === role && !x.seed), role);
    await p.waitForFunction(() => Object.values(JSON.parse(localStorage.mockcalls)['mock:/class'] ?? {}).some((x) => String(x.name).startsWith('Mia')));
    await p.getByRole('button', { name: 'Listen to Group 1' }).click();
    await p.getByText('We couldn’t open that group’s room.').waitFor({ timeout: 30000 }); await p.getByRole('button', { name: 'Got it', exact: true }).click();
    await p.waitForFunction(() => Object.values(JSON.parse(localStorage.mockcalls)['mock:/class'] ?? {}).some((x) => x.userData?.role === 'teacher'));
    // The rooms work again: her own Try again takes her there.
    await p.evaluate(() => localStorage.removeItem('mockcallbad')); await l.getByRole('button', { name: 'Try again' }).click(); await l.locator('.rm-strip').getByText(/you and Leo/).waitFor();
    // No room left to take: the reason, and nobody has moved.
    await p.getByRole('button', { name: 'Bring everyone back' }).click(); await p.locator('.rm-board').waitFor({ state: 'detached' });
    await put(p, Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => ['callRooms/r-' + i, { state: 'used' }])));
    await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click();
    await p.getByText(/Everyone is still in the main room|call rooms are busy/).first().waitFor({ timeout: 30000 }); need(!Object.keys(await read(p)).some((k) => k.includes('/groupRooms/')), 'Somebody was moved to a room that isn’t there');
    await p.getByRole('button', { name: 'Got it', exact: true }).click();
    // The pane itself breaks: the call window takes over, in the same call, with its controls.
    const before = await stats(p); await put(p, { [`${d.C}/live/state`]: { compare: { taskId: 'meet-a', title: 'x', answers: null, at: Date.now() } } });
    await p.getByRole('button', { name: 'Leave the call' }).first().waitFor(); await p.locator('.rm-pane').waitFor({ state: 'detached' });
    await p.getByRole('button', { name: /microphone/i }).first().waitFor();
    need(JSON.stringify(await stats(p)) === JSON.stringify(before) && await inClass('teacher'), 'The teacher lost the call when the pane broke');
    need(!(await p.getByText('We couldn’t join the call').count()), 'An old message about the call is still there');
    // That break is this journey's own doing.
    s.errors = s.errors.filter((e) => !/map|null|LessonCall|LearnerCall|CompareCards|Safe|boundary|room|Starting a new call/i.test(e));
    return s;
  },

  'Rooms: video is only in online lessons (owner’s rule)': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), l = await learner(s, BASE, 'Mia', false), item = `${d.C}/items/${d.itemId}`;
    await teach(p, s.at); await p.getByRole('button', { name: 'Start video', exact: true }).waitFor();
    await put(p, { [`${d.C}/live/state`]: { video: true } });
    await l.goto(`${BASE}/learn/${d.itemId}`); await l.getByRole('button', { name: 'Join the video' }).waitFor();
    for (const [what, patch, live] of [['Face-to-face, with devices', { mode: 'devices' }, true], ['Self-practice', { type: 'practice', mode: 'online' }, true], ['An exam', { type: 'exam', mode: 'online' }, true], ['Face-to-face, with printouts', { type: 'lesson', mode: 'f2f' }, false]]) {
      await put(p, { [item]: { type: 'lesson', ...patch } });
      if (live) { await p.reload(); await p.locator('.task-list .task-row').first().waitFor(); await p.waitForTimeout(800); need(!(await videoThings(p).count()), what + ': the teacher has a video control'); }
      await l.goto(`${BASE}/learn/${d.itemId}`); await l.getByText('Making plans').first().waitFor(); await l.waitForTimeout(800);
      need(!(await videoThings(l).count()), what + ': the learner has a video control');
    }
    return s;
  },

  'Rooms: one super admin switch brings the earlier call window back, and the new screen again': async (b) => {
    const s = await session(b, { owner: true }), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await call(p);
    const a = await s.ctx.newPage(); await a.goto(`${BASE}/dev.html?as=teacher`); await a.waitForFunction(() => !!window.__mockReady); await a.goto(`${BASE}/admin?tab=apps`);
    const sw = a.getByRole('switch', { name: 'Call inside the lesson' }); await sw.waitFor(); need(await sw.getAttribute('aria-checked') === 'true', 'The new screen is not on to begin with');
    await axe(a, 'Rooms: the super admin switch', out);
    await sw.click(); await a.getByText('Calls that have already started will carry on.').waitFor();
    // The lesson that is open changes over by itself, in the same call, and the earlier group rooms work.
    await p.locator('.rm-pane').waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Leave the call' }).first().waitFor();
    need((await stats(p)).joins.length === 1, 'The switch dropped the call');
    await p.reload(); await p.locator('.live-panel').waitFor(); await p.getByRole('button', { name: 'Start video', exact: true }).click(); await p.getByRole('button', { name: 'Leave the call' }).first().waitFor();
    need(!(await p.locator('.rm-pane').count()), 'The new screen came back by itself');
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/learn/${d.itemId}`); await l.getByRole('button', { name: 'Join the video' }).click(); await l.getByRole('button', { name: 'Leave the call' }).first().waitFor(); need(!(await l.locator('.rm-strip').count()), 'The learner has the new strip with the switch off');
    // The earlier way of sending groups to rooms still works, and brings the learner back.
    await put(p, { [`${d.C}/live/state`]: { groupSetId: 'set' } });
    await p.getByRole('button', { name: 'Group rooms' }).click(); await p.getByRole('menuitem', { name: /Send each group to its own room/ }).click();
    const inRoom = (own) => l.waitForFunction((own) => { const m = JSON.parse(localStorage.mockcalls || '{}'); return Object.keys(m).some((r) => (r === 'mock:/class') !== own && Object.values(m[r]).some((x) => String(x.name).startsWith('Mia'))); }, own);
    await inRoom(true); await p.getByRole('button', { name: 'Group rooms open' }).click(); await p.getByRole('menuitem', { name: 'Bring everyone back' }).click(); await inRoom(false);
    const before = JSON.stringify((await stats(l)).joins);
    await sw.click(); await a.locator('[role=switch][aria-label="Call inside the lesson"][aria-checked="true"]').waitFor();
    await p.locator('.rm-pane').waitFor(); await l.locator('.rm-strip').waitFor(); need(JSON.stringify((await stats(l)).joins) === before, 'The switch dropped the learner');
    return s;
  },

  'Rooms: the pane in a window of its own, in the same call (SOW-015)': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await here(p, d, { Mia: {}, Leo: {} }); await call(p);
    const [w] = await Promise.all([s.ctx.waitForEvent('page'), p.getByRole('button', { name: 'Open in a separate window' }).click()]);
    await w.locator('.rm-pane').waitFor(); await w.getByRole('tab', { name: 'Groups', exact: true }).click(); await w.getByRole('button', { name: 'Start groups' }).waitFor();
    need(!(await p.locator('.rm-pane').count()), 'The pane is in both windows');
    await axe(w, 'Rooms: own window', out);
    // A task change in the lesson shows in the window, and its controls work on the same call.
    await w.getByRole('button', { name: 'Turn off your microphone' }).click(); await w.getByRole('button', { name: 'Turn on your microphone' }).waitFor();
    await w.close(); await p.locator('.rm-host .rm-pane').waitFor(); await p.getByRole('button', { name: 'Turn on your microphone' }).waitFor();
    const st = await stats(p); need(st.made === 1 && st.joins.length === 1 && !st.leaves.length, 'The window joined again: ' + JSON.stringify(st));
    return s;
  },
  'Class notebook during a video call: it opens beside the call, whose third tab is the page’s settings': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await here(p, d, { Mia: {}, Leo: {} }); await call(p);
    const pane = p.locator('.rm-pane');
    await pane.getByRole('tab', { name: 'Tools', exact: true }).click(); await p.getByRole('button', { name: /^Notebook/ }).first().click();
    await p.locator('.cnb-lesson .cnb-sheet').waitFor({ timeout: 60000 });
    need(!(await pane.getByRole('tab', { name: 'Task', exact: true }).count()), 'The task’s answers are offered while the notebook is open');
    await pane.getByRole('tab', { name: 'Page', exact: true }).click();
    await pane.getByRole('heading', { name: 'This page' }).waitFor();
    await pane.getByRole('button', { name: 'Ruled lines' }).click(); await p.locator('.cnb-sheet.is-ruled').waitFor();
    await axe(p, 'Class notebook: the page’s settings in a call', out);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/call-page.png` });
    await pane.getByRole('tab', { name: 'Tools', exact: true }).click(); await p.getByRole('button', { name: /^Notebook/ }).first().click();
    await pane.getByRole('tab', { name: 'Task', exact: true }).waitFor();
    need((await stats(p)).joins.length === 1, 'Opening the notebook joined the call again');
    return s;
  },
});
