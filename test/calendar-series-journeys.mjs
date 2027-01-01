// Calendar: a repeating session from one of its times on, the way into an online class's video, and the form. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const at = (s) => +new Date(s);
const sessions = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => /^sessions\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.slice(9), ...v })));
const lesson = (p, d, id) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].schedule?.at ?? null, `${d.C}/items/${id}`);
const phone = (p, on = true) => p.setViewportSize(on ? { width: 390, height: 844 } : { width: 1440, height: 900 });

export const calendarSeriesJourneys = {
  'Calendar: this one and the ones after, for removing, changing and dragging, and Every time says what is over already': async (s, BASE) => {
    const { p } = s;
    // Wednesdays since 17 February: three are over. The lesson of 17 March is in the class.
    const d = await world(s, "Object.assign(fs['sessions/w'], { start: +new Date('2027-02-17T18:00') }); fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [3], end: 'count', count: 12 }; fs[C + '/items/job'].schedule = { at: +new Date('2027-03-17T18:00') };");
    const was = await sessions(p), box = p.locator('.ttb-ev'), ask = p.locator('.ttb-scope'), card = p.locator('.ttb-card');
    const open = async (day) => { await p.goto(`${BASE}/timetable?day=${day}`); await box.first().waitFor(); await box.first().click(); await card.waitFor(); };
    const choices = async () => (await ask.getByRole('radio').locator('b').allInnerTexts()).map((t) => t.trim());
    const undo = async () => { await p.getByRole('button', { name: 'Undo', exact: true }).click(); await p.locator('.ttb-toast').waitFor({ state: 'detached' }); await p.waitForTimeout(200); assert.deepEqual(await sessions(p), was, 'Undo puts everything back'); assert.equal(await lesson(p, d, 'job'), at('2027-03-17T18:00')); };

    // The first time: from here on would be every time.
    await open('2027-02-17'); await card.getByRole('button', { name: 'Remove (Delete)' }).click(); await ask.waitFor();
    assert.deepEqual(await choices(), ['Only this one', 'Every time']); await ask.getByRole('button', { name: 'Cancel' }).click();

    await open('2027-03-17'); await card.getByRole('button', { name: 'Remove (Delete)' }).click(); await ask.waitFor();
    assert.deepEqual(await choices(), ['Only this one', 'This one and the ones after', 'Every time']);
    assert.ok(await ask.getByRole('radio', { name: /^Only this one/ }).isChecked(), 'the smallest choice is the one made');
    await ask.getByRole('radio', { name: /^Every time.*This also removes the 3 sessions already taught\.$/ }).waitFor();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Remove', exact: true }).click();
    await p.locator('.ttb-toast', { hasText: 'and the ones after' }).waitFor();
    let now = await sessions(p); assert.equal(now.length, 1); assert.deepEqual([now[0].start, now[0].repeat.count], [at('2027-02-17T18:00'), 4]);
    assert.equal(await lesson(p, d, 'job'), null); await box.first().waitFor({ state: 'detached' });
    await undo();

    // In the form: the later ones are longer and an hour later.
    await open('2027-03-17'); await card.getByRole('button', { name: 'Edit', exact: true }).click();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Change', exact: true }).click();
    const form = p.locator('.ttb-dialog'); await form.getByText('The sessions before Wed 17 Mar stay as they are.').waitFor();
    assert.equal(await form.getByLabel('How many times').inputValue(), '8');
    await form.locator('input[type=time]').fill('19:00'); await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' });
    now = await sessions(p); const [old, later] = [now.find((x) => x.id === 'w'), now.find((x) => x.id !== 'w')];
    assert.deepEqual([now.length, old.repeat.count, old.start, later.start, later.repeat.count, later.from], [2, 4, was[0].start, at('2027-03-17T19:00'), 8, 'w']);
    assert.equal(await lesson(p, d, 'job'), at('2027-03-17T19:00'), 'the lesson goes with its time');
    await undo();

    // Dragged an hour later.
    await p.goto(`${BASE}/timetable?day=2027-03-17`); await box.first().waitFor(); await p.waitForTimeout(700);
    const b = await box.first().boundingBox(); await p.mouse.move(b.x + 60, b.y + 14); await p.mouse.down(); await p.mouse.move(b.x + 60, b.y + 30, { steps: 4 }); await p.mouse.move(b.x + 60, b.y + 14 + 48, { steps: 6 }); await p.mouse.up();
    await ask.getByRole('radio', { name: /^Every time.*This also moves the 3 sessions already taught\.$/ }).waitFor();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Move', exact: true }).click();
    await p.locator('.ttb-toast', { hasText: 'and the ones after' }).waitFor();
    now = await sessions(p); assert.equal(now.length, 2); assert.equal(now.find((x) => x.id !== 'w').start, at('2027-03-17T19:00'));
    await undo();
  },
};
