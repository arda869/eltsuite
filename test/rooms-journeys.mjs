// The call inside an online lesson (src/components/rooms): the teacher's pane and the learner's strip,
// groups, listening, comparing, and what happens when a part of it fails. Calls are the stand-in in
// src/lib/callStandIn.ts, which the real engine drives as it drives Daily.
import { device } from './phone-teacher.mjs';
const NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lee', 'Ken Ho', 'Ana Silva', 'Tom Baker', 'Yuki Mori'];
export const need = (ok, what) => { if (!ok) throw new Error(what); };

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
export const read = (q) => q.evaluate(() => JSON.parse(localStorage.mockfs));
const stats = (q) => q.evaluate(() => window.__callStats);
const seat = (q, d, room, people) => q.evaluate(([ids, room, people]) => {
  const m = JSON.parse(localStorage.mockcalls || '{}'); m[room] ??= {};
  for (const [n, o] of Object.entries(people)) { for (const r of Object.keys(m)) delete m[r]['s-' + n]; if (o) m[room]['s-' + n] = { name: n, userData: { key: ids[n], role: 'learner' }, audio: !!o.audio, video: !!o.video, net: o.net, at: Date.now() }; }
  localStorage.setItem('mockcalls', JSON.stringify(m)); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls }));
}, [d.ids, room, people]);
// Learners who are in the lesson and in the call.
export async function here(q, d, who) {
  await put(q, Object.fromEntries(Object.entries(who).flatMap(([n, r]) => [
    [`${d.C}/presence/u-${n}`, { name: n, learnerId: d.ids[n], itemId: d.itemId, taskId: 'meet-a', at: Date.now() + 600000 }],
    [`${d.C}/ready/u-${n}`, { learnerId: d.ids[n], voice: 'ok', mic: false, net: 'good', inCall: true, away: [], at: Date.now(), ...r }]])));
  await seat(q, d, 'mock:/class', Object.fromEntries(Object.keys(who).map((n) => [n, {}])));
}
// An online lesson shows the teacher themselves first. how: the button they press there; null when there is no such window.
export async function teach(p, at, how = 'Start without video') {
  await p.goto(at);
  await p.locator('.task-list .task-row').first().waitFor();
  await p.locator('.mode-btn').click();
  const live = p.getByRole('menuitemradio', { name: /Teaching/ });
  if (await live.count()) await live.click();
  if (how) await p.getByRole('dialog', { name: 'Start teaching' }).getByRole('button', { name: how, exact: true }).click();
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
// The teacher's way out of the video alone: in the menu, with its question.
async function leaveVideo(p) {
  await p.locator('.rm-pane .rm-ctl').last().getByRole('button', { name: 'More' }).click(); await p.getByRole('menuitem', { name: 'Leave the video' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Leave the video' }).click();
}
// A learner sees themselves first, then joins.
export async function joinVideo(l, { cam = true } = {}) {
  await l.getByRole('button', { name: 'Join the video' }).click();
  const w = l.getByRole('dialog', { name: 'Join the video' });
  if (!cam) await w.getByRole('button', { name: 'Turn off your camera' }).click();
  await w.getByRole('button', { name: 'Join', exact: true }).click();
}
// This person's own seat, wherever it is: the room, the microphone and the camera.
const seatOf = (q, name) => q.evaluate((name) => Object.entries(JSON.parse(localStorage.mockcalls || '{}')).flatMap(([room, x]) => Object.entries(x).filter(([id, y]) => !id.startsWith('s-') && String(y.name).startsWith(name)).map(([, y]) => ({ room, mic: !!y.audio, cam: !!y.video })))[0] ?? null, name);
const until = async (f, what, ms = 12000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await f()) return; throw new Error(what); };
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
    await pane.getByRole('button', { name: /^See everyone large/ }).click(); await p.locator('.rm-stage').waitFor();
    await axe(p, 'Rooms: video first', out);
    await p.getByRole('button', { name: 'Open the task just for me' }).click(); await p.locator('.rm-stage').waitFor({ state: 'detached' });
    await p.getByText('Remember the date').first().waitFor();
    need((await stats(p)).joins.length === 1, 'Changing the arrangement joined the call again');
    // Groups start from the class's own, say what is missing, and move nobody.
    await pane.getByRole('tab', { name: 'Groups', exact: true }).click();
    const list = pane.getByRole('tabpanel').or(pane).first();
    await list.getByText('Microphone blocked').waitFor(); await list.getByText('Weak connection').waitFor();
    await pane.getByText('Ana and Yuki are each alone.').waitFor(); await pane.getByRole('button', { name: 'Put Ana and Yuki together' }).waitFor();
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
    const st = await stats(p); need(st.made - st.destroyed === 1 && st.joins.length === st.leaves.length + 1, 'More than one room or call object was open: ' + JSON.stringify(st));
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
    await joinVideo(l);
    const strip = l.locator('.rm-strip'); await strip.waitFor();
    const help = l.locator('.rm-help'); await help.getByText('Your microphone is blocked.').waitFor();
    await axe(l, 'Rooms: blocked microphone on a phone', out);
    await l.evaluate(() => sessionStorage.removeItem('mockmic')); await help.getByRole('button', { name: 'Try again' }).click(); await help.waitFor({ state: 'detached' });
    need((await strip.boundingBox()).height < 110, 'The strip takes too much of the phone');
    need(await l.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The page is wider than the phone');
    const { made: madeBefore, destroyed } = await stats(l); need(madeBefore - destroyed === 1, 'The preview and the call should be one call object');
    // Leo is seated beside her; the groups start, and she goes to her own sheet, by sound first.
    await here(p, d, { Leo: {} });
    await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    await strip.getByText('Group 1').waitFor(); await strip.getByText(/you and Leo/).waitFor();
    await l.getByText('You are free on Monday and Thursday.').waitFor();
    need(!(await l.getByText('Tuesday and Thursday').count()), 'She can see Leo’s sheet');
    need((await stats(l)).made === madeBefore, 'Going to the group made a second call object');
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
    await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await joinVideo(l); await l.locator('.rm-strip').waitFor();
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
    await p.reload(); await p.locator('.live-panel').waitFor(); await p.getByRole('button', { name: 'Go back to the video', exact: true }).click(); await p.getByRole('button', { name: 'Leave the call' }).first().waitFor();
    need(!(await p.locator('.rm-pane').count()), 'The new screen came back by itself');
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/learn/${d.itemId}`); await joinVideo(l); await l.getByRole('button', { name: 'Leave the call' }).first().waitFor(); need(!(await l.locator('.rm-strip').count()), 'The learner has the new strip with the switch off');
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
    const st = await stats(p); need(st.made - st.destroyed === 1 && st.joins.length === 1 && !st.leaves.length, 'The window joined again: ' + JSON.stringify(st));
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

  'Rooms: People turns one microphone off, hands and “stuck” count in groups, and the teacher’s microphone comes back': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    const sign = (n, x) => p.evaluate(async ([c, n, id, x]) => { const { ref, update } = await import('/test/mock/database.ts'); await update(ref({}, `sessions/${c}/signals/u-${n}`), { name: n, learnerId: id, ...x }); }, [d.classId, n, d.ids[n], x]);
    await teach(p, s.at); await here(p, d, { Mia: {}, Leo: {}, Sara: {}, Ken: { voice: 'blocked' }, Ana: {}, Yuki: { net: 'weak' } }); await call(p);
    const pane = p.locator('.rm-pane'), row = (n) => pane.locator('.rm-body .rm-row', { hasText: n });
    await seat(p, d, 'mock:/class', Object.fromEntries(['Mia', 'Leo', 'Sara', 'Ken', 'Ana', 'Yuki'].map((n) => [n, { audio: n === 'Mia' }])));
    // One number for who is here, the same as in the bar. The bar shows news of who is here twice a second at most (usePresence).
    const n = async () => (await p.locator('.live-chip-here').innerText()).match(/\d+/)[0];
    await until(async () => await n() === '6', 'The bar doesn’t count 6').catch(async (e) => { throw new Error(`${e.message} but ${await n()}`); });
    await pane.locator('.cv-line', { hasText: '6 here' }).waitFor();
    // Everyone is listed, with one button for the microphone that says what it does; a problem says what is happening.
    await row('Ken').getByText('Microphone blocked. Ken can see how to fix this.').waitFor(); await row('Yuki').getByText('Weak connection').waitFor();
    await pane.getByText('Mia’s microphone is on. The others are off while you explain.').waitFor();
    await row('Leo').getByRole('button', { name: 'Ask Leo to turn on their microphone' }).waitFor();
    const off = row('Mia').getByRole('button', { name: 'Turn off Mia’s microphone' }); need((await off.boundingBox()).height >= 36, 'The microphone button is too small'); await off.click();
    await row('Mia').getByRole('button', { name: 'Ask Mia to turn on their microphone' }).waitFor(); await pane.getByText('Microphones are off while you explain').waitFor();
    await sign('Sara', { stuck: true, stuckAt: Date.now() }); await row('Sara').getByText('Stuck').waitFor(); await pane.getByRole('img', { name: 'Someone needs you' }).waitFor();
    await sign('Leo', { hand: true, handAt: Date.now() }); await row('Leo').getByText('Hand up').waitFor();
    need(/Leo[^]*Sara[^]*Ken/.test(await pane.locator('section', { hasText: 'In the call' }).last().innerText()), 'Hands, “stuck” and problems should come first');
    await axe(p, 'Rooms: everyone in People', out); await readsInDark(p, 'People');
    // The class looks at the teacher: every tab says so.
    await pane.getByRole('button', { name: /^See everyone large/ }).click(); await p.locator('.rm-stage').waitFor(); await p.getByRole('button', { name: 'Open the task just for me' }).click();
    for (const t of ['Groups', 'Task', 'People']) { await pane.getByRole('tab', { name: t, exact: true }).click(); await pane.locator('.rm-see').getByText('Learners see you in a large window').waitFor(); }
    await pane.locator('.rm-see').getByRole('button', { name: 'Show the task' }).click(); await pane.locator('.rm-see').waitFor({ state: 'detached' });
    // The warning stands over the button, outside the list that scrolls.
    await put(p, { [`${d.C}/ready/u-Sara`]: { learnerId: d.ids.Sara, voice: 'blocked', mic: false, net: 'good', inCall: true, away: [], at: Date.now() } }); // she and Ken both
    await pane.getByRole('tab', { name: 'Groups', exact: true }).click();
    const note = pane.locator('.rm-foot .rm-note', { hasText: 'Ana and Yuki are each alone.' }); await note.waitFor(); await pane.locator('.rm-foot').getByText('And 1 more group to look at').waitFor(); need((await pane.locator('.rm-body').boundingBox()).height > 80, 'The groups are squeezed out'); const at = await note.boundingBox(), go = await pane.getByRole('button', { name: 'Start groups' }).boundingBox();
    need(at.y + at.height <= go.y && at.y > 0, 'The warning isn’t over Start groups');
    await put(p, { [`${d.C}/ready/u-Sara`]: { learnerId: d.ids.Sara, voice: 'ok', mic: false, net: 'good', inCall: true, away: [], at: Date.now() } }); await pane.locator('.rm-foot').getByText(/more group/).waitFor({ state: 'detached' });
    need(await p.getByRole('button', { name: 'Turn off your microphone' }).count(), 'The teacher’s microphone should be on before the groups');
    await pane.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    const board = p.locator('.rm-board'), group = (k) => board.locator(`[aria-label="Group ${k}"]`);
    await group(1).getByText('Hand up').waitFor(); await group(1).getByText('Needs you').waitFor(); await group(2).getByText('Stuck').waitFor(); await group(2).getByText('Needs you').waitFor();
    await board.getByText('Ana and Yuki are each alone.').waitFor(); await group(3).getByText('Only one learner').waitFor();
    await sign('Leo', { hand: false }); await group(1).getByText('No answer yet').waitFor();
    await p.getByRole('button', { name: 'Turn on your microphone' }).first().waitFor();
    // Too quick a press says how it works.
    await p.getByRole('button', { name: 'Listen to Group 1' }).click(); const hold = p.getByRole('button', { name: /Hold to talk/ }); await hold.click(); await p.getByRole('button', { name: 'Keep pressing while you talk' }).waitFor(); await hold.waitFor();
    await p.setViewportSize({ width: 390, height: 844 }); const strip = p.locator('.rm-strip.teacher'); await strip.getByText('Sara is stuck').waitFor(); await sign('Sara', { stuck: false }); await strip.getByText('Listening', { exact: true }).waitFor(); await p.setViewportSize({ width: 1440, height: 900 });
    await p.getByRole('button', { name: 'Bring everyone back' }).first().click(); await p.getByRole('button', { name: 'Turn off your microphone' }).first().waitFor({ timeout: 20000 });
    await until(async () => { const x = await seatOf(p, 'Teacher') ?? await p.evaluate(() => Object.values(JSON.parse(localStorage.mockcalls)['mock:/class']).find((y) => y.userData?.role === 'teacher')); return !!x && (x.mic ?? x.audio); }, 'The teacher’s microphone didn’t come back on');
    return s;
  },

  'Rooms: a learner sees themselves before joining, on a phone and a computer, and joins as they chose': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await call(p);
    const l = await learner(s, BASE, 'Mia'), look = l.getByRole('dialog', { name: 'Join the video' }), ask = l.getByRole('button', { name: 'Join the video' });
    // Worked with a finger, so the phone's Back closes a window (lib/backStep.ts).
    await l.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer: ?coarse|hover: ?none/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } : real(q)); });
    await l.evaluate(() => localStorage.setItem('mockdevices', JSON.stringify([['m1', 'Headset', 'audioinput'], ['c1', 'Front camera', 'videoinput']].map(([deviceId, label, kind]) => ({ deviceId, label, kind })))));
    await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await ask.click(); await look.locator('video').waitFor();
    // The camera is on; the class's microphones are off, so hers starts off and it says so. Nobody sees her yet.
    await look.getByRole('button', { name: 'Turn off your camera' }).waitFor(); await look.getByRole('button', { name: 'Turn on your microphone' }).waitFor(); await look.getByText('Microphones are off now.').waitFor();
    need(!(await seatOf(l, 'Mia')) && !(await stats(l)).joins.length, 'She is in the call before pressing Join');
    // Measured once the window has opened: it comes in from 98% of its size.
    const fit = async (what) => { const m = await l.evaluate(async () => { const el = document.querySelector('.kp-window'); await Promise.all(el.getAnimations().map((a) => a.finished)); const w = el.getBoundingClientRect(), g = document.querySelector('.kp-go').getBoundingClientRect(), b = document.querySelector('.kp-window .wn-body'); return { size: `${Math.round(w.width)}×${Math.round(w.height)}`, top: w.top, low: w.bottom <= innerHeight + 1, go: innerHeight - g.bottom, tall: g.height, scrolls: b.scrollHeight - b.clientHeight }; }); need(m.top >= 0 && m.low && m.scrolls <= 1 && Math.round(m.tall) >= 44, `${what}: the preview doesn’t fit (${JSON.stringify(m)})`); return m; };
    const usual = await fit('Phone'); need(usual.go < 90, 'Join is out of a thumb’s reach'); await axe(l, 'Rooms: the preview on a phone', out);
    const sheet = l.locator('.pho-sheet:not([data-leaving] *)');
    await look.getByRole('button', { name: 'More' }).click(); await sheet.getByRole('button', { name: 'Microphone Headset' }).waitFor(); await sheet.getByRole('button', { name: 'Camera Front camera' }).waitFor(); await axe(l, 'Rooms: the preview’s More on a phone', out);
    await sheet.getByRole('button', { name: 'Background None' }).click(); await sheet.getByRole('heading', { name: 'Background' }).waitFor(); await sheet.locator('.ks-bg.is-blur').click(); await axe(l, 'Rooms: the backgrounds on a phone', out); await l.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
    // Closing it, or the phone's Back, joins nothing and lets the camera go.
    const gone = async (how) => { await look.waitFor({ state: 'detached' }); await until(async () => { const x = await stats(l); return x.destroyed === x.made; }, how + ': the camera is still on'); need(!(await stats(l)).joins.length && await ask.isVisible(), how + ' joined the call'); };
    await look.getByRole('button', { name: 'Close' }).click(); await gone('Close');
    await ask.click(); await look.locator('video').waitFor(); await l.goBack(); await gone('Back');
    // What is chosen is what she joins with: microphone on, camera off.
    await ask.click(); await look.locator('video').waitFor(); await look.getByRole('button', { name: 'Turn on your microphone' }).click(); await look.getByRole('button', { name: 'Turn off your camera' }).click(); await look.getByText('Your camera is off').waitFor();
    // What fades as it closes is as tall as the window was, though the note about microphones has gone.
    await look.getByText('Microphones are off now.').waitFor({ state: 'detached' });
    const tall = await l.evaluate(() => { new MutationObserver(() => { const w = document.querySelector('[data-leaving] .kp-window'); if (w) window.__faded ??= w.offsetHeight; }).observe(document.body, { childList: true, subtree: true }); return document.querySelector('.kp-window').offsetHeight; });
    await look.getByRole('button', { name: 'Join', exact: true }).click(); await l.locator('.rm-strip').waitFor();
    const faded = await l.evaluate(() => window.__faded); need(faded === tall, `The window changes its height as it closes: ${tall}, then ${faded}`);
    await until(async () => { const x = await seatOf(l, 'Mia'); return x?.mic && !x.cam; }, 'She didn’t join with her microphone on and her camera off');
    const st = await stats(l); need(st.made - st.destroyed === 1 && st.joins.length === 1, 'The preview and the call are two call objects: ' + JSON.stringify(st));
    // “Hand up” is at the foot with its word, and only there; Leave has the place in the strip.
    need(await l.getByRole('button', { name: /hand/i }).count() === 1 && await l.locator('.signal-bar').getByText('Hand up').isVisible(), 'There should be one Hand up, at the foot of the screen');
    // Into a group and back: never the preview again.
    await here(p, d, { Leo: {} }); await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    await l.locator('.rm-strip').getByText('Group 1').waitFor(); await p.getByRole('button', { name: 'Bring everyone back' }).click(); await l.locator('.rm-strip').getByText('A1 Evening').waitFor(); need(!(await look.count()), 'The preview came back with the groups');
    await l.locator('.rm-strip').getByRole('button', { name: 'Leave the call' }).click(); await ask.waitFor();
    // Blocked: how to allow it, and she can still join.
    await l.evaluate(() => (sessionStorage.setItem('mockcam', 'blocked'), sessionStorage.setItem('mockmic', 'blocked'))); await ask.click();
    await look.getByText('Your camera and microphone are blocked.').waitFor(); const stopped = await fit('Blocked'); need(stopped.size === usual.size, `The window changes its size when the camera is blocked: ${usual.size}, then ${stopped.size}`); await axe(l, 'Rooms: the preview, blocked', out);
    await l.evaluate(() => sessionStorage.removeItem('mockcam')); await look.getByRole('button', { name: 'Try again' }).click(); await look.locator('video').waitFor(); await look.getByText('Your microphone is blocked.').waitFor();
    await look.getByRole('button', { name: 'Join', exact: true }).click(); await until(async () => (await seatOf(l, 'Mia'))?.cam, 'She couldn’t join with a blocked microphone');
    await l.evaluate(() => sessionStorage.removeItem('mockmic'));
    await l.locator('.rm-help').getByRole('button', { name: 'Try again' }).click(); await l.locator('.rm-strip').getByRole('button', { name: 'Leave the call' }).click();
    await l.setViewportSize({ width: 1440, height: 900 }); await ask.click(); await look.locator('video').waitFor(); await fit('Computer'); await axe(l, 'Rooms: the preview on a computer', out);
    await l.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await l.waitForTimeout(300); await axe(l, 'Rooms: the preview in the dark theme', out);
    return s;
  },

  'Rooms: a background before joining and in the call, and nobody’s room is seen before they know': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), at = `${BASE}/learn/${d.itemId}?task=meet-a`;
    // Every picture anyone's camera sent, as the room had it: whose room was seen?
    await s.ctx.addInitScript(() => { const set = Storage.prototype.setItem; window.__bare = []; Storage.prototype.setItem = function (k, v) { if (k === 'mockcalls') for (const x of Object.values(JSON.parse(v)).flatMap((r) => Object.values(r))) if (x.video && x.userData && !x.bg) window.__bare.push(x.name); return set.call(this, k, v); }; });
    const bare = async (q) => q.evaluate(() => [...new Set(window.__bare)].join()), bg = (q, who) => q.evaluate((who) => Object.values(JSON.parse(localStorage.mockcalls || '{}')).flatMap((r) => Object.values(r)).find((x) => x.userData?.role === who)?.bg, who);
    const seen = (q, who) => q.evaluate((who) => !!Object.values(JSON.parse(localStorage.mockcalls || '{}')).flatMap((r) => Object.values(r)).find((x) => x.userData?.role === who)?.video, who);
    const names = ['None', 'Blur', 'Reading corner', 'Terraced street', 'Garden window', 'Hills and sun', 'Evening in', 'Classroom', 'Sunrise', 'Valley', 'Waves', 'Your own picture'];
    const list = async (q) => { const g = q.getByRole('group', { name: 'Background', exact: true }); await g.waitFor(); const has = await g.getByRole('menuitemradio').allInnerTexts(); need(has.join() === names.join(), 'The backgrounds are ' + has); const r = await q.getByRole('group', { name: 'Rooms', exact: true }).getByRole('menuitemradio').allInnerTexts(); need(r.join() === 'Study,Bright classroom,Quiet library,Sunny kitchen,Living room,Garden room', 'The rooms are ' + r); return g; };
    // The teacher had one of the old ones, on a slow computer, and goes straight in.
    await p.evaluate(() => { localStorage.setItem('ll.callBg', 'study'); localStorage.setItem('mockbg', 'slow'); });
    await teach(p, s.at); await call(p); await until(() => seen(p, 'teacher'), 'The teacher’s camera never came on'); need(/^data:image/.test(await bg(p, 'teacher')) && !(await bare(p)), 'The teacher’s room was seen: ' + await bare(p));
    await p.evaluate(() => { localStorage.removeItem('mockbg'); localStorage.setItem('ll.callBg', 'none'); });
    // A learner, before joining: the small pictures come with the menu, not before it.
    const l = await learner(s, BASE, 'Mia'), look = l.getByRole('dialog', { name: 'Join the video' }), ask = l.getByRole('button', { name: 'Join the video' }), got = [];
    l.on('request', (r) => /\/backgrounds\//.test(r.url()) && got.push(r.url()));
    await l.goto(at); await ask.click(); await look.locator('video').waitFor(); need(!got.length, 'Backgrounds were fetched before the menu opened: ' + got);
    // On a phone More is a sheet, and the backgrounds are the next one.
    const sheet = l.locator('.pho-sheet:not([data-leaving] *)'), behind = async () => { await sheet.getByRole('button', { name: /^Background/ }).click(); return list(sheet); };
    const more = look.getByRole('button', { name: 'More' }); await more.click(); let g = await behind(); await l.waitForFunction(() => [...document.querySelectorAll('.ks-bg-p')].filter((x) => x.style.backgroundImage).length === 15); need(got.every((u) => u.includes('/small/')) && got.length === 12, 'The menu fetched ' + got);
    await axe(l, 'Rooms: the backgrounds on a phone', out);
    await g.getByRole('menuitemradio', { name: 'Evening in' }).click(); await g.locator('[aria-checked=true]').getByText('Evening in').waitFor();
    // Choosing and pressing Join at once, on a slow phone.
    await l.evaluate(() => { localStorage.setItem('mockbg', 'slow'); window.__bare = []; }); await g.getByRole('menuitemradio', { name: 'None' }).click(); await g.getByRole('menuitemradio', { name: 'Waves' }).click(); await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); await look.getByRole('button', { name: 'Join', exact: true }).click();
    await l.locator('.rm-strip').waitFor(); await until(() => seen(l, 'learner'), 'Her camera never came on'); need(!(await bare(l)).includes('Mia'), 'Her room was seen'); await l.evaluate(() => localStorage.removeItem('mockbg'));
    // The same list in the call.
    await l.locator('.rm-strip').getByRole('button', { name: 'More' }).click(); g = await behind(); await g.locator('[aria-checked=true]').getByText('Waves').waitFor(); await g.getByRole('menuitemradio', { name: 'Garden window' }).click(); await g.locator('[aria-checked=true]').getByText('Garden window').waitFor(); need(await l.evaluate(() => localStorage['ll.callBg']) === 'garden-window', 'The choice isn’t remembered');
    await l.getByRole('menuitemradio', { name: 'Quiet library' }).click(); await l.locator('.ks-bg[aria-checked=true]').getByText('Quiet library').waitFor(); need(got.filter((u) => u.includes('/rooms/') && !u.includes('/small/')).length === 1, 'Only the room she chose should be fetched whole');
    // One background after another, and another camera: still nobody saw her room.
    await until(() => seen(l, 'learner'), 'Her camera didn’t come back after a change of background'); await l.evaluate(async () => (await import('/src/lib/callEngine.ts')).useDevice('videoinput', 'c2')); await until(() => seen(l, 'learner'), 'Her camera didn’t come back after a change of camera'); need(/^data:image/.test(await bg(l, 'learner')) && !(await bare(l)).includes('Mia'), 'Her room was seen while something changed');
    await l.keyboard.press('Escape'); await l.locator('.rm-strip').getByRole('button', { name: 'Leave the call' }).click(); await ask.waitFor();
    // A device where backgrounds don't work: said before joining, and then it is up to her.
    await l.evaluate(() => localStorage.setItem('mockbg', 'fails')); await ask.click(); await look.getByText('Your background doesn’t work on this device. People will see your room when your camera is on.').waitFor(); await axe(l, 'Rooms: no background', out);
    await look.getByRole('button', { name: 'Join', exact: true }).click(); await until(() => seen(l, 'learner'), 'She was told, and her camera should be on'); await l.locator('.rm-strip').getByRole('button', { name: 'Leave the call' }).click();
    // The teacher, straight in there: the camera stays off until they say.
    const pane = p.locator('.rm-pane'), mine = () => p.evaluate(async () => (await import('/src/lib/callEngine.ts')).engineState());
    await p.evaluate(async () => { const e = await import('/src/lib/callEngine.ts'); window.__bare = []; await e.setBackground('blur'); }); need(!(await seen(p, 'teacher')) && !(await bare(p)), 'The teacher’s room was seen when the background failed: ' + await bare(p));
    await p.evaluate(async () => { const e = await import('/src/lib/callEngine.ts'); e.toggleCam(); e.toggleCam(); }); // on, as they say, and off
    await pane.getByText('Your background doesn’t work on this device.').or(p.getByText('People will see your room')).first().waitFor(); await p.evaluate(() => localStorage.removeItem('mockbg'));
    // The teacher's own picture comes from the picture window, over the lesson, and stays after the menu has gone.
    await pane.getByRole('button', { name: 'More', exact: true }).first().click(); g = await list(p); await axe(p, 'Rooms: the backgrounds in a call', out); await g.getByRole('menuitemradio', { name: 'Your own picture' }).click();
    const own = p.getByRole('dialog', { name: 'A picture for your background' }); await own.waitFor(); need(!(await p.locator('.ks-menu').count()), 'The menu is still open behind the window');
    await own.locator('input[type=file]').first().setInputFiles('public/backgrounds/evening-in.jpg'); await own.waitFor({ state: 'detached' }); await until(async () => (await mine()).bg === 'own', 'Their own picture isn’t behind them');
    return s;
  },

  'Rooms: End the lesson ends the video for everyone, in groups, from another tab and after a lost connection': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), at = `${BASE}/learn/${d.itemId}?task=meet-a`;
    const nobody = async (q, who, what) => { await until(async () => { const x = await stats(q); return x.made === x.destroyed && !(await seatOf(q, who)); }, `${what} is still in the call`); await q.waitForTimeout(400); need(!(await q.locator('.ks, .rm-strip, .ks-edge').count()), `${what} has a call window left behind`); };
    await teach(p, s.at); await call(p);
    const l = await learner(s, BASE, 'Mia'), k = await learner(s, BASE, 'Leo', false);
    for (const q of [l, k]) { await q.goto(at); await joinVideo(q); await q.locator('.rm-strip').waitFor(); }
    // Leaving the video is only the teacher's own: learners stay.
    await leaveVideo(p); await p.locator('.rm-host').waitFor({ state: 'detached' });
    await l.waitForTimeout(800); need(await seatOf(l, 'Mia') && await seatOf(k, 'Leo'), 'The teacher left and took the learners along');
    await call(p); await p.getByRole('tab', { name: 'Groups', exact: true }).click(); await p.getByRole('button', { name: 'Start groups' }).click(); await p.locator('.rm-board').waitFor({ timeout: 30000 });
    await until(async () => /r-/.test((await seatOf(l, 'Mia'))?.room) && /r-/.test((await seatOf(k, 'Leo'))?.room), 'They didn’t go to their group');
    const joins = (await stats(l)).joins.length;
    await p.getByRole('button', { name: 'End the lesson', exact: true }).click(); const sure = p.getByRole('alertdialog').or(p.getByRole('dialog')).last();
    await sure.getByText('The video ends for everyone too.').waitFor(); await axe(p, 'Rooms: the question at the end', out); await sure.getByRole('button', { name: 'End the lesson' }).click();
    await nobody(p, 'Teacher', 'The teacher'); await nobody(l, 'Mia', 'Mia'); await nobody(k, 'Leo', 'Leo');
    need((await stats(l)).joins.length === joins, 'She was put back in the class’s room before the end');
    await l.getByText(/The lesson is over/).first().waitFor({ timeout: 20000 });
    await until(async () => !Object.keys(await read(p)).some((x) => x.includes('/groupRooms/')), 'Somebody is still sent to a group');
    need(!(await p.evaluate(() => Object.values(JSON.parse(localStorage.mockcalls)).flatMap(Object.values).filter((x) => /teacher/.test(x.userData?.role)).length)), 'The teacher’s seat is still taken');
    await l.reload(); await l.waitForTimeout(1500); need(!(await l.getByRole('button', { name: /Join the video/ }).count()) && !(await seatOf(l, 'Mia')), 'She is back in the call after a reload');
    // The next lesson: ended by somebody else, while Leo's preview is open and the teacher is in the call.
    const live = `${d.C}/live/state`;
    await teach(p, s.at); await call(p); await l.goto(at); await joinVideo(l); await l.locator('.rm-strip').waitFor(); await k.goto(at); await k.getByRole('button', { name: 'Join the video' }).click(); await k.locator('.kp-window video').waitFor();
    await l.evaluate(() => (location.hash = 'x')); // she is on another part of the page
    await put(k, { [live]: { teaching: false, sync: false } });
    await nobody(p, 'Teacher', 'The teacher, ended elsewhere'); await nobody(l, 'Mia', 'Mia, ended elsewhere'); await k.locator('.kp-window').waitFor({ state: 'detached' }); await nobody(k, 'Leo', 'Leo, from the preview');
    return s;
  },

  'Rooms: starting an online lesson starts its video, and one button ends both': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE), start = p.getByRole('dialog', { name: 'Start teaching' }), C = d.C, item = `${C}/items/${d.itemId}`;
    const live = async () => (await read(p))[`${C}/live/state`], on = (yes, what) => until(async () => !!(await live())?.teaching === yes, what);
    const open = () => p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`);
    const press = async () => { await p.locator('.task-list .task-row').first().waitFor(); await p.locator('.mode-btn').click(); const menu = p.getByRole('menuitemradio', { name: /Teaching/ }); if (await menu.count()) await menu.click(); };
    const end = async () => { await p.getByRole('button', { name: 'End the lesson', exact: true }).click(); await p.waitForTimeout(400); const sure = p.getByRole('dialog').or(p.getByRole('alertdialog')).getByRole('button', { name: 'End the lesson' }); if (await sure.count()) await sure.first().click(); await on(false, 'The lesson didn’t end'); };
    const teacherIn = () => p.evaluate(() => Object.values(JSON.parse(localStorage.mockcalls || '{}')).flatMap(Object.values).find((x) => x.userData?.role === 'teacher') ?? null);
    // Every way in asks the same: themselves first, camera and microphone on. Closing it starts nothing.
    await open(); await start.locator('video').waitFor(); await start.getByRole('button', { name: 'Turn off your camera' }).waitFor(); await start.getByRole('button', { name: 'Turn off your microphone' }).waitFor();
    await axe(p, 'Rooms: starting to teach', out); need(!(await live())?.teaching && !(await stats(p)).joins.length, 'The lesson or the call started before the teacher pressed');
    const box = () => p.locator('.kp-window').evaluate(async (w) => { await Promise.all(w.getAnimations().map((a) => a.finished)); const r = w.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)].join(); }), was = await box();
    await start.getByRole('button', { name: 'Turn off your camera' }).click(); await start.getByText('Your camera is off').waitFor(); need(await box() === was, 'The window changes its size');
    await start.getByRole('button', { name: 'Close' }).click(); await start.waitFor({ state: 'detached' }); await p.waitForTimeout(500);
    need(!(await live())?.teaching, 'Closing the window started the lesson'); await until(async () => { const x = await stats(p); return x.made === x.destroyed; }, 'The camera is still on after closing');
    // One press: the lesson and the video. Learners are told once.
    const l = await learner(s, BASE, 'Mia'); await l.goto(`${BASE}/`); await l.locator('.lh-hero').waitFor(); await l.getByRole('button', { name: 'Later', exact: true }).click();
    await press(); await start.locator('video').waitFor(); await start.getByRole('button', { name: 'Start teaching', exact: true }).click();
    await p.locator('.rm-host .rm-pane').waitFor(); await on(true, 'The lesson didn’t start'); need((await live()).video === true, 'Learners weren’t told that there is video');
    await until(async () => { const x = await teacherIn(); return x?.audio && x.video; }, 'The teacher isn’t in the video with camera and microphone');
    need(!(await p.locator('.rm-ctl .leave').count()) && !(await p.getByRole('button', { name: 'Leave the call' }).count()), 'The teacher has a second red button beside End the lesson');
    // A learner: one Join from the news, and one on Home. Without video, the lesson alone, with the way in still there.
    const news = l.getByRole('button', { name: 'Join', exact: true }), look = l.getByRole('dialog', { name: 'Join the lesson' }); await news.waitFor(); need(await news.count() === 1, 'She is told twice');
    await news.click(); await look.locator('video').waitFor(); await axe(l, 'Rooms: a learner joins the lesson', out); need(!/\/learn\//.test(l.url()), 'She is in the lesson before pressing Join'); await look.getByRole('button', { name: 'Join without video' }).click();
    await l.waitForURL(new RegExp('/learn/' + d.itemId)); await l.getByRole('button', { name: 'Join the video' }).waitFor(); need(!(await stats(l)).joins.length, 'She is in the call without choosing it');
    await l.goto(`${BASE}/`); await l.getByRole('link', { name: 'Join lesson' }).click(); await look.locator('video').waitFor(); await look.getByRole('button', { name: 'Join', exact: true }).click();
    await l.waitForURL(new RegExp('/learn/' + d.itemId)); await until(() => seatOf(l, 'Mia'), 'She isn’t in the call');
    await l.locator('.rm-strip').getByRole('button', { name: 'Leave the call' }).waitFor(); // hers leaves the call only
    // The page loads again in the middle: the lesson is still on, the learner still in, and one press goes back.
    await p.reload(); await p.locator('.live-panel').waitFor(); need((await live()).teaching && !(await start.count()), 'A reload stopped the lesson, or asks to start it again'); need(await seatOf(l, 'Mia'), 'The reload took the learner out of the video');
    await p.getByRole('button', { name: 'Go back to the video' }).click(); await p.locator('.rm-host .rm-pane').waitFor();
    // Leaving the video alone is in the menu; the way back is there after.
    await leaveVideo(p); await p.getByRole('button', { name: 'Start video', exact: true }).waitFor(); need((await live()).teaching && await seatOf(l, 'Mia'), 'Leaving the video ended the lesson or took the learner out');
    await call(p); await p.setViewportSize({ width: 390, height: 844 }); await p.locator('.rm-strip.teacher').waitFor(); need(!(await p.locator('.rm-ctl .leave').count()), 'The teacher’s phone has a red leave button'); await p.setViewportSize({ width: 1440, height: 900 }); await p.locator('.rm-host .rm-pane').waitFor();
    await end(); await until(async () => !(await seatOf(l, 'Mia')) && !(await teacherIn()), 'Somebody is still in the video after End the lesson');
    // Without video, the lesson alone; the teacher not in the video, a learner goes straight to the lesson.
    await l.goto(`${BASE}/`); await l.locator('.lh-hero').waitFor();
    await open(); await start.getByRole('button', { name: 'Start without video' }).click(); await on(true, 'The lesson didn’t start without video'); await p.getByRole('button', { name: 'Start video', exact: true }).waitFor(); need(!(await stats(p)).joins.length && !(await live()).video, 'The video started when it wasn’t wanted');
    await l.getByRole('link', { name: 'Join lesson' }).click(); await l.waitForURL(new RegExp('/learn/' + d.itemId)); need(!(await look.count()), 'She is asked about video when there is none'); await l.goto('about:blank'); await end();
    // Started on the computer, in the video, then opened on a phone: teaching goes on, nothing asks to start it again, and one press is back in the video.
    await open(); await start.getByRole('button', { name: 'Start teaching', exact: true }).click(); await p.locator('.rm-host .rm-pane').waitFor(); await on(true, 'The lesson didn’t start');
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/`); await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.getByRole('group', { name: 'Teaching', exact: true }).waitFor(); await p.waitForTimeout(600); need(!(await p.getByRole('dialog').count()), 'Coming back to a lesson that is on asks something first');
    if (!(await p.locator('.rm-strip.teacher').count())) await p.getByRole('button', { name: 'Go back to the video' }).click();
    await p.locator('.rm-strip.teacher').waitFor(); need(!(await p.locator('.ks').count()), 'The large call window covers the lesson on a phone');
    await p.locator('.pt-end').click(); await p.waitForTimeout(400); const yes = p.getByRole('alertdialog').or(p.getByRole('dialog')).getByRole('button', { name: 'End the lesson' }); if (await yes.count()) await yes.first().click(); await on(false, 'End on the phone didn’t end the lesson'); await until(async () => !(await teacherIn()), 'The teacher is still in the video'); await p.setViewportSize({ width: 1440, height: 900 });
    // In the class's own room already: no window, and the same call carries on into the lesson.
    await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.waitForFunction(() => !!window.__openCall); await p.evaluate((id) => window.__openCall({ url: 'mock:/class', title: 'A1 Evening', kind: 'video', classId: id }), d.classId); await until(async () => (await stats(p))?.joins.length === 1, 'The class’s room didn’t open'); await p.waitForTimeout(500); need(!(await live())?.teaching, 'The class’s room started a lesson');
    await press(); await p.locator('.rm-host .rm-pane').waitFor(); const same = await stats(p); need(same.joins.length === 1 && !same.leaves.length && !(await start.count()), 'The call in the class’s room was started again: ' + JSON.stringify(same)); await end();
    // A blocked camera and microphone: it says how to allow them, and the lesson and the video still start.
    await p.evaluate(() => (sessionStorage.setItem('mockmic', 'blocked'), sessionStorage.setItem('mockcam', 'blocked'))); await open(); await start.getByRole('alert').getByText('You can still start teaching.').waitFor(); need(await box() === was, 'The window changes its size when the camera is blocked'); await axe(p, 'Rooms: starting to teach, blocked', out);
    await start.getByRole('button', { name: 'Start teaching', exact: true }).click(); await p.locator('.rm-host .rm-pane').waitFor(); await on(true, 'A blocked camera stopped the lesson'); const x = await teacherIn(); need(x && !x.audio && !x.video, 'The microphone or camera is on though it is blocked'); await end();
    await p.evaluate(() => (sessionStorage.removeItem('mockmic'), sessionStorage.removeItem('mockcam')));
    // The video won't open: the lesson is on, says so, and offers it again.
    await p.evaluate(() => localStorage.setItem('mockcallbad', 'mock:/class')); await open(); await start.getByRole('button', { name: 'Start teaching', exact: true }).click(); await on(true, 'The lesson waited for the video');
    const sorry = p.locator('.rm-pane .rm-note[role=alert]'); await sorry.waitFor({ timeout: 40000 }); await p.evaluate(() => localStorage.removeItem('mockcallbad')); await sorry.getByRole('button', { name: 'Start video' }).click(); await until(teacherIn, 'Start video didn’t try again'); await end(); s.errors = s.errors.filter((e) => !/no-room/.test(e)); // the video this journey broke
    // No room yet, one paused for the month, a lesson face to face: no window, and the lesson starts.
    for (const [what, patch] of [['No room yet', { [C]: { video: null } }], ['A paused room', { [C]: { video: { url: 'mock:/class', room: 'class', at: 1, paused: true } } }], ['Face to face', { [C]: { video: { url: 'mock:/class', room: 'class', at: 1, paused: false } }, [item]: { mode: 'devices' } }]]) {
      await put(p, patch); await open(); await on(true, what + ': the lesson didn’t start'); await p.locator('.live-panel').waitFor(); need(!(await start.count()) && !(await teacherIn()), what + ': the video was offered'); await end();
    }
    return s;
  },

  'Teaching starts on a computer or a tablet: no way in on a phone starts a lesson, upright or on its side': async (b) => {
    const s = await session(b), d = await lesson(s, BASE), at = `${BASE}/class/${d.classId}/lesson/${d.itemId}`;
    const file = await s.p.evaluate(async ({ d }) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts'), { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { addTask, FILE_LESSON } = await import('/src/lib/tasks.ts');
      await setDoc(doc({}, 'sessions', 'on-now'), { owner: 'teacher1', ownerName: 'Arda', kind: 'class', classId: d.classId, title: 'A1 Evening', mins: 60, weeks: 1, live: null, at: 1, itemId: d.itemId, start: Date.now() - 3e5, online: true });
      const id = await newSharedDoc({ uid: 'teacher1', name: 'Test teacher' }, 'lesson', 'A file', '', { mode: 'online' });
      await setDoc(doc({}, 'sharedDocs', id), { standaloneLesson: true }, { merge: true });
      await addTask((FILE_LESSON ?? 'file:') + id, id, 0, 'task', { title: 'In a file', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A line' }] }] } });
      return id;
    }, { d });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      const f = await device(s, width, height), big = width > height, say = f.getByRole('alertdialog').or(f.getByRole('dialog')).filter({ hasText: 'You need a computer or a tablet to teach live.' });
      const nothing = async (what) => { await f.waitForTimeout(500); const fs = await read(f), on = Object.entries(fs).filter(([k, v]) => (/\/live\/state$/.test(k) && v.teaching) || (/^classes\/[^/]+$/.test(k) && v.session)).map(([k]) => k); need(!on.length, `${what} started a lesson: ${on}`); need(!(await stats(f))?.joins.length, `${what} started a call`); };
      const said = async (what) => { await say.waitFor(); await nothing(what); need(!(await f.locator('.kp-window').count()), `${what} shows the camera`); if (what === 'The lesson’s menu') await axe(f, 'Teach live on a phone' + (big ? ', on its side' : ''), out); await say.getByRole('button', { name: 'Got it' }).click(); await say.waitFor({ state: 'detached' }); await nothing(what); };
      const none = async (what) => { need(!(await f.getByRole('button', { name: /^(Teach live|Start teaching)$/ }).or(f.getByRole('link', { name: 'Teach live', exact: true })).count()), `${what} offers to teach live`); };
      const opens = async (what, press) => { await none(what); await press(); await f.waitForURL(new RegExp('/lesson/' + d.itemId)); await f.locator('.frame-body').first().waitFor(); await f.waitForTimeout(600); need(!(await say.count()) && !(await f.locator('.kp-window').count()), `${what}: opening the lesson asks something`); await nothing(what); };
      // The lesson itself: nothing in its bar, one row in its menu, which says why.
      await f.goto(at); await f.locator('.frame-body').first().waitFor(); await none('The lesson’s bar'); await axe(f, 'A lesson on a teacher’s phone', out);
      const more = f.getByRole('button', { name: /^More: / }); await more.click(); const list = f.locator('.pho-sheet .pt-more-list');
      // The class's names open in the same sheet, and its first row stays where a finger can press it.
      await list.getByText('View as a learner…').click(); await list.locator('.va-list button').first().waitFor(); await f.waitForTimeout(400);
      const room = await list.evaluate((l) => { const sheet = l.parentElement; sheet.scrollTo(0, 0); return l.getBoundingClientRect().top - sheet.querySelector('header').getBoundingClientRect().bottom; }); need(room >= -1, `The sheet’s first row is behind its title (${room} px)`);
      await f.getByRole('button', { name: 'Teach live', exact: true }).or(f.getByRole('menuitem', { name: 'Teach live', exact: true })).click(); await said('The lesson’s menu');
      // Its links, with everything they can carry: the lesson opens behind the window.
      for (const q of ['?teach=1', '?teach=1&video=no', '?task=meet-a&teach=1&race=1']) { await f.goto(at + q); await said(q); await f.locator('.frame-body').first().waitFor(); need(!/teach=1/.test(f.url()), `${q} stays in the address`); }
      // The places with a lesson in them open it.
      await f.goto(`${BASE}/`); await f.locator('.hm-desk, .hm-now, main').first().waitFor(); await opens('Home', () => f.getByRole('link', { name: 'Open the lesson', exact: true }).first().click());
      await f.goto(`${BASE}/classes`); await opens('Classes', () => f.getByRole('link', { name: 'Open the lesson', exact: true }).first().click());
      await f.goto(`${BASE}/class/${d.classId}`); await opens('The class page', () => f.locator('.ch-next').getByRole('link', { name: 'Open the lesson', exact: true }).click());
      await f.goto(`${BASE}/timetable`); if (!(await f.locator('.ttb-srow').count())) await f.getByRole('radio', { name: 'Schedule', exact: true }).click().catch(() => {}); await f.locator('.ttb-srow').first().click(); await f.locator('.ttb-card').waitFor(); await opens('Calendar', () => f.locator('.ttb-card').getByRole('button', { name: 'Open the lesson', exact: true }).click());
      // A lesson file, taught with a code, and anything that asks for one.
      await f.goto(`${BASE}/doc/${file}?teach=1`); await said('A lesson file’s link'); await f.locator('.frame-body').first().waitFor();
      need(await f.evaluate(async (id) => (await import('/src/lib/lessonSession.ts')).startLessonSession(id), file) === '', 'A lesson with a code started'); await said('A lesson with a code');
      await f.context().close();
    }
    return s;
  },

  'Rooms: a missing learner answers the teacher’s call and is in the lesson, with the class’s microphone setting': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await teach(p, s.at); await call(p);
    const l = await learner(s, BASE, 'Mia'); await l.goto(`${BASE}/`); await l.locator('.shell').first().waitFor();
    await p.locator('.rm-pane').getByRole('button', { name: 'Call Mia' }).click();
    const ring = l.getByRole('alertdialog', { name: /is calling$/ }); await ring.getByText('A1 Evening').waitFor(); await axe(l, 'Calls: a class calling on a phone', out); await ring.getByRole('button', { name: 'Not now' }).waitFor();
    await ring.getByRole('button', { name: 'Join' }).click();
    const look = l.getByRole('dialog', { name: 'Join the lesson' }); await look.getByText('Microphones are off now.').waitFor(); await look.getByRole('button', { name: 'Join', exact: true }).click(); await l.waitForURL(new RegExp('/learn/' + d.itemId));
    await l.locator('.rm-strip').waitFor(); await until(async () => { const x = await seatOf(l, 'Mia'); return x?.room === 'mock:/class' && !x.mic && x.cam; }, 'She isn’t in the class’s room with her microphone off and her camera on');
    return s;
  },

  'Calls: who is calling, what happened, the people in it, and a small call on a phone': async (b) => {
    const s = await session(b), { p } = s;
    await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${BASE}/people`); await p.waitForFunction(() => !!window.__openCall);
    const me = 'teacher1', chat = 'chats/one', now = () => Date.now(), url = 'mock:/one';
    const people = (list) => p.evaluate(([url, list]) => { const m = JSON.parse(localStorage.mockcalls || '{}'); m[url] ??= {}; for (const k of Object.keys(m[url])) if (k.startsWith('s-')) delete m[url][k]; for (const x of list) m[url]['s-' + x.name] = { at: Date.now(), audio: true, video: true, userData: { role: 'learner', key: x.key ?? x.name }, ...x }; localStorage.mockcalls = JSON.stringify(m); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls })); }, [url, list]);
    const ring = (by, at = now()) => put(p, { [chat]: { kind: 'dm', members: [me, 'mia'], names: { [me]: 'Arda', mia: 'Mia Chan' }, roles: { [me]: 'teacher', mia: 'learner' }, createdBy: me, lastAt: now(), call: { url, room: 'x', kind: 'video', by, byName: by === me ? 'Arda' : 'Mia Chan', at, ended: null, declined: [] } } });
    const dial = () => p.evaluate((url) => window.__openCall({ url, title: 'Mia Chan', kind: 'video', chatId: 'one' }), url), ks = p.locator('.ks');
    await ring('mia'); const card = p.getByRole('alertdialog', { name: 'Mia Chan is calling' }); await card.getByText('Video call').waitFor();
    for (const theme of ['light', 'dark']) { await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme); await p.waitForTimeout(300); await axe(p, `Calls: a person calling (${theme})`, out); }
    await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await card.getByRole('button', { name: 'Decline' }).click(); await card.waitFor({ state: 'detached' });
    // Calling Mia: no clock until she is here; then what happened.
    await ring(me); await dial(); await ks.getByText('Calling Mia…').waitFor(); need(!/\d:\d\d/.test(await ks.innerText()), 'The clock runs before anyone answers');
    await axe(p, 'Calls: calling one person', out);
    await put(p, { [chat]: { call: { url, room: 'x', kind: 'video', by: me, byName: 'Arda', at: now(), ended: null, declined: ['mia'] } } }); await ks.getByText('Mia can’t talk now').first().waitFor();
    await ring(me, now() - 60000); await ks.getByText('Mia didn’t answer').first().waitFor();
    await people([{ name: 'Mia Chan', key: 'mia' }]); await p.waitForFunction(() => /2 people · 0:0\d/.test(document.querySelector('.ks').innerText));
    need(!(await ks.getByRole('button', { name: 'Raise your hand' }).count()), 'Two people don’t need a hand'); need(await ks.getByRole('button', { name: 'Turn off your microphone' }).getAttribute('aria-pressed') === null, 'The microphone says its state twice');
    // She leaves: it says so and closes by itself. Not if she comes back, or if Stay is pressed.
    const left = ks.getByText('Mia has left the call.'); await people([]); await left.waitFor(); await people([{ name: 'Mia Chan', key: 'mia' }]); await left.waitFor({ state: 'detached' }); await p.waitForTimeout(16000); need(await ks.count(), 'The call closed though Mia came back');
    await people([]); await axe(p, 'Calls: the other person has left', out); await ks.getByRole('button', { name: 'Stay' }).click(); await p.waitForTimeout(16000); need(await ks.count(), 'The call closed after Stay');
    await people([{ name: 'Mia Chan', key: 'mia' }]); await ks.getByText(/2 people/).waitFor(); await people([]); await left.waitFor(); await ks.waitFor({ state: 'detached', timeout: 20000 }); await until(async () => !!(await read(p))[chat].call.ended, 'The call is still on after it closed');
    await ring(me); await dial(); await people([{ name: 'Mia Chan', key: 'mia' }]); await ks.getByText(/2 people/).waitFor();
    // A group: one button each for the microphone and the camera, and a weak connection in words.
    await people([{ name: 'Mia Chan' }, { name: 'Leo Wong', audio: false }, { name: 'Sara Lopez', video: false }, { name: 'Ana Silva', net: 'bad' }]); await ks.getByRole('button', { name: 'Raise your hand' }).waitFor(); await ks.locator('.ks-tile').getByText('Weak connection').waitFor();
    await ks.getByRole('button', { name: 'People', exact: true }).click(); const list = ks.getByLabel('People in the call'), leo = list.locator('li', { hasText: 'Leo Wong' }); await list.getByText('Weak connection').waitFor();
    need(await leo.getByRole('button').count() === 2 && !(await leo.getByRole('img', { name: /Microphone|Camera/ }).count()), 'Each person should have one microphone and one camera'); await leo.getByRole('button', { name: 'Ask Leo Wong to turn on their microphone' }).waitFor();
    await leo.getByRole('button', { name: 'Turn off Leo Wong’s camera' }).click(); await leo.getByRole('button', { name: 'Ask Leo Wong to turn on their camera' }).waitFor(); await axe(p, 'Calls: people in a call', out);
    await list.getByRole('button', { name: 'Close' }).click(); await ks.getByRole('button', { name: 'More', exact: true }).click(); await ks.getByRole('menuitem', { name: 'Open in a separate tab' }).waitFor(); await p.keyboard.press('Escape');
    // On a phone: whole heads in two columns, one button at the top, and the small call along the top, with the page under it.
    await ks.getByRole('button', { name: 'Shrink to the corner' }).click(); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(600);
    const mini = p.locator('.ks-mini'), open = mini.getByRole('button', { name: /^Open the call/ }); await axe(p, 'Calls: the small call on a phone', out);
    const box = await mini.boundingBox(), bar = await p.evaluate(() => Math.min(innerHeight, ...[...document.querySelectorAll('.pho-bar')].map((x) => x.getBoundingClientRect().top))); need(bar < 844 && box.y === 0 && box.width === 390, `The small call isn’t along the top (${JSON.stringify(box)})`); need(await p.evaluate((low) => document.querySelector('.topbar, .pho-top, main').getBoundingClientRect().top >= low - 1, box.height), 'The small call covers the page');
    await open.click(); await p.locator('.ks-full').waitFor(); need(await p.locator('.ks-head button').count() === 1, 'A phone should have one button at the top');
    const tiles = await p.locator('.ks-grid > .ks-tile').evaluateAll((x) => x.map((e) => e.getBoundingClientRect()).map((r) => r.height / r.width)); need(tiles.length === 5 && tiles.every((x) => x > 0.9 && x < 1.35), 'The tiles have the wrong shape: ' + tiles); await axe(p, 'Calls: a group on a phone', out);
    // By voice: the person, their name and the time, with no small “You”; a camera turned on shows the tiles again.
    await p.locator('.ks .ks-leave').click(); await p.locator('.ks').waitFor({ state: 'detached' });
    await p.evaluate(() => { const m = JSON.parse(localStorage.mockcalls); m['mock:/voice'] = { 's-mia': { name: 'Mia Chan', at: Date.now(), audio: false, video: false, userData: { role: 'learner', key: 'mia' } } }; localStorage.mockcalls = JSON.stringify(m); window.__openCall({ url: 'mock:/voice', title: 'Mia Chan', kind: 'audio' }); });
    const voice = p.locator('.ks-voice'); await voice.getByText('Mia Chan').waitFor(); await voice.getByText(/^0:0\d$/).waitFor(); await voice.getByText('Mia’s microphone is off').waitFor(); need(!(await p.locator('.ks-pip').count()), 'A voice call shows a small “You”');
    await axe(p, 'Calls: a voice call on a phone', out); await p.locator('.ks').getByRole('button', { name: 'Turn on your camera' }).click(); await p.locator('.ks-tile video').first().waitFor();
    return s;
  },
});
export { seat };
