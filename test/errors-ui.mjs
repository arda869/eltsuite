// Something breaks for a teacher, and a super admin sees it, stops its emails and marks it as fixed. Run through smoke.mjs.
const need = (ok, words) => { if (!ok) throw Error(words); };
const kept = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('appErrors/')).map(([, v]) => v));
const until = async (p, test, words) => { for (let i = 0; i < 80; i++) { if (test(await kept(p))) return; await p.waitForTimeout(100); } throw Error(`${words}: ${JSON.stringify(await kept(p))}`); };

export async function errorsPage(s, BASE, axe, found) {
  const { p } = s;
  await p.evaluate(() => localStorage.setItem('mockfs', JSON.stringify({ ...JSON.parse(localStorage.mockfs), 'superAdmins/teacher@example.com': { name: 'Super', by: 'x', byName: 'The owner', at: 1 } })));
  await p.addInitScript(() => { window.__tellFaults = true; });
  await p.goto(`${BASE}/admin?tab=errors`);
  await p.getByText('Nothing to fix').waitFor();
  // A mistake in our code, with a learner's words in it; one from an add-on in the browser; no connection; and our server failing.
  await p.evaluate(() => {
    const ours = '\n at x (https://eltsuite.com/assets/LessonEditor-Ab12Cd34.js:12:3456)';
    const broken = Object.assign(new TypeError('Unexpected “Maria went home” in (reading \'title\')'), { stack: `TypeError: x${ours}` });
    window.dispatchEvent(new ErrorEvent('error', { error: broken }));
    window.dispatchEvent(new ErrorEvent('error', { error: Object.assign(new Error('from an add-on'), { stack: 'Error\n at y (chrome-extension://abc/content.js:1:2)' }) }));
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: Object.assign(new TypeError('Failed to fetch'), { stack: ours }) }));
  });
  await p.route('https://us-central1-demo.cloudfunctions.net/makeSomething', (r) => r.fulfill({ status: 500, body: '{}', headers: { 'access-control-allow-origin': '*' } }));
  await p.evaluate(() => fetch('https://us-central1-demo.cloudfunctions.net/makeSomething').then((r) => r.json()));
  await until(p, (l) => l.length === 2, 'The two errors weren’t kept');
  const all = JSON.stringify(await kept(p));
  need(!/Maria|add-on|Failed to fetch/.test(all), `Something was kept that shouldn’t be: ${all}`); need(/LessonEditor\.js:12:3456/.test(all) && /makeSomething/.test(all), `What helps us wasn’t kept: ${all}`);
  const row = p.locator('.hq-set', { hasText: 'Something stopped working: Super Admin' }), other = p.locator('.hq-set', { hasText: 'Our server couldn’t do something' });
  await row.waitFor(); await other.waitFor();
  await row.locator('summary').click(); await row.getByText('LessonEditor.js:12:3456').waitFor();
  await axe(p, 'Super Admin: Errors', found);
  // Copied as text, to send to whoever fixes them: what the records say, and nothing more.
  await p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
  await p.getByRole('button', { name: 'Copy these 2 errors' }).click(); await p.getByRole('button', { name: 'Copied' }).waitFor();
  const text = await p.evaluate(() => window.__copied); need(/LessonEditor\.js:12:3456/.test(text) && /makeSomething/.test(text) && !/Maria/.test(text), `The copied errors aren’t right: ${text}`);
  await row.getByRole('button', { name: 'Mark as fixed' }).click(); await row.waitFor({ state: 'detached' });
  await other.getByRole('button', { name: 'Stop emails' }).click(); await p.getByText('Nothing to fix').waitFor();
  await p.getByRole('button', { name: /^No emails/ }).or(p.getByRole('tab', { name: /^No emails/ })).or(p.getByRole('radio', { name: /^No emails/ })).first().click();
  await other.getByRole('button', { name: 'Move to “To fix”' }).click();
  await until(p, (l) => l.some((e) => e.state === 'open'), 'The error wasn’t moved back to “To fix”');
  // The overview says one is waiting, and leads here.
  await p.goto(`${BASE}/admin`); await p.getByText('error to fix').waitFor();
  return s;
}
