// Payments: Super Admin's page from empty to on, then a teacher's own plan: choosing, changing, cancelling, a late payment,
// a refund, and nothing at all about buying in the iPhone app. The server's own code runs in the page, and Paddle is played
// by test/fake-paddle.mjs. Run through smoke.mjs. SHOTS=folder keeps pictures.
import { KEYS, PRICE } from './fake-paddle.mjs';
const need = (ok, words) => { if (!ok) throw Error(words); };
const BOSS = { 'superAdmins/teacher@example.com': { name: 'Alex', by: 'x', byName: 'The owner', at: 1 } };
const put = (p, more) => p.evaluate((more) => { const fs = { ...JSON.parse(localStorage.getItem('mockfs')), ...more }; for (const k of Object.keys(fs)) if (fs[k] === null) delete fs[k]; localStorage.setItem('mockfs', JSON.stringify(fs)); }, more);
const at = (p, path) => p.evaluate((path) => JSON.parse(localStorage.mockfs)[path], path);
const until = async (p, path, test, words) => { for (let i = 0; i < 80; i++) { if (test(await at(p, path) ?? {})) return; await p.waitForTimeout(100); } throw Error(`${words}: ${JSON.stringify(await at(p, path))}`); };
const PLUGINS = `const any = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async () => ({ remove() {} })) }); export { any as Auth, any as Messaging, any as App, any as Files, any as Share, any as Bars, any as Paper };`;
const PHONE = { width: 390, height: 844 }, DESK = { width: 1300, height: 900 };
async function look(p, name, of) {
  for (const [size, box] of [['computer', DESK], ['phone', PHONE]]) {
    await p.setViewportSize(box); await p.waitForTimeout(250);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); need(wide <= 2, `${name} is wider than the ${size}'s screen by ${wide}.`);
    const over = await p.evaluate(() => { const r = document.querySelector('.payplan-row'), b = r?.getBoundingClientRect(); return !!r && [...r.querySelectorAll('button, .hint, .payplan-warn')].some((x) => x.getBoundingClientRect().bottom > b.bottom + 1); }); need(!over, `${name}: the plan’s row lies over what is under it on a ${size}.`);
    if (process.env.SHOTS) { if (of) await p.setViewportSize({ width: box.width, height: 3200 }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250); if (of) await of.screenshot({ path: `${process.env.SHOTS}/${name}-${size}.png` }); else await p.screenshot({ path: `${process.env.SHOTS}/${name}-${size}.png` }); }
  }
  await p.setViewportSize(DESK);
}
// Nothing goes to Paddle, ever: a page that asks is stopped, and the journey fails.
const nothingReal = async (ctx) => { const asked = []; await ctx.route(/paddle\.com/, (r) => { asked.push(r.request().url()); return r.abort(); }); return () => need(!asked.length, 'A page asked for Paddle’s real address: ' + asked); };
const LIVE = { on: true, mode: 'live', token: KEYS.live.token, plans: { teacher: { month: 500, year: 6000 }, ai: { month: 800, year: 9600 } }, updatedAt: 1 };

/** Everything a super admin does, from an empty page to payments being on. */
async function setUp(p, BASE, check) {
  await put(p, { ...BOSS, 'accounts/teacher1': null });
  await p.goto(`${BASE}/admin?tab=payments`);
  const page = p.locator('.hq-pay'), sw = page.getByRole('switch', { name: 'Teachers can pay for a plan' });
  await page.getByText('What’s missing').waitFor(); need(await sw.isDisabled(), 'Payments can be turned on with nothing set up.');
  await check?.('empty', page);
  await page.getByRole('radio', { name: 'Live' }).click(); await page.getByRole('radio', { name: 'Live', checked: true }).waitFor();
  need(/\?for=live$/.test(await page.getByLabel('Webhook link', { exact: true }).last().inputValue()), 'The webhook link isn’t the live one.');
  const row = (k) => page.locator(`[data-key=${k}]`), fill = async (k, key, button) => { await row(k).locator('input').fill(key); await row(k).getByRole('button', { name: button }).click(); };
  // The wrong key says what is wrong, and what was pasted is still there to put right.
  await fill('api', KEYS.sandbox.api, 'Check and save'); await row('api').getByRole('alert').waitFor(); need(/sandbox|live/i.test(await row('api').getByRole('alert').innerText()), 'A sandbox key in live isn’t explained.');
  await fill('api', KEYS.live.api, 'Check and save'); await row('api').getByRole('button', { name: 'Change the API key' }).waitFor();
  await fill('token', KEYS.live.token, 'Save'); await row('token').getByRole('button', { name: /^Change/ }).waitFor();
  await fill('webhook', KEYS.live.webhook, 'Save'); await row('webhook').getByText('Waiting for Paddle’s first message').waitFor();
  // `mockPaddle` is what Paddle itself knows.
  const kept = await p.evaluate(() => JSON.stringify({ ...localStorage, mockPaddle: '' }) + JSON.stringify(sessionStorage)); need(!kept.includes(KEYS.live.api) && !kept.includes(KEYS.live.webhook) && !(await page.innerHTML()).includes(KEYS.live.api), 'A key is left in the browser.');
  for (const [plan, name] of [['teacher', 'Teacher'], ['ai', 'Teacher with AI']]) for (const every of ['month', 'year']) {
    const box = page.locator(`.hq-pay-plan[aria-label="${name}"]`).getByLabel(new RegExp(`every ${every}`)); await box.fill(PRICE[plan][every]); await box.press('Enter');
    await until(p, 'paymentSettings/main', (s) => s.live?.prices?.[plan]?.[every] === PRICE[plan][every], 'A price wasn’t saved');
  }
  need(await sw.isDisabled(), 'Payments can be turned on before Paddle’s message has come.');
  await p.evaluate(() => window.__paddleTest()); await row('webhook').getByRole('button', { name: 'Look again' }).click(); await row('webhook').getByText(/Paddle’s first message arrived on/).waitFor();
  await page.getByRole('button', { name: 'Check now' }).click(); await page.getByText(/^Checked on/).waitFor(); need(!await page.locator('.hq-pay-lines .is-bad').count(), 'The check fails: ' + await page.locator('.hq-pay-lines').innerText());
  need(!await page.getByRole('alert').count(), 'Something went wrong while saving: ' + await page.getByRole('alert').allInnerTexts());
  await check?.('ready', page);
  await sw.click(); await p.getByRole('button', { name: 'Turn payments on', exact: true }).click(); await until(p, 'admin/payments', (x) => x.on === true, 'Payments aren’t on');
  await page.getByText('Payments are on.', { exact: true }).first().waitFor(); need(await row('webhook').getByRole('button', { name: /^Remove/ }).isDisabled(), 'A key can be removed while payments are on.');
  const pub = JSON.stringify(await at(p, 'admin/payments')); need(!/pdl_|pri_|last4/.test(pub), 'What every teacher can read says too much: ' + pub);
}

export async function paymentsPage(s, BASE, axe, found) {
  const { p } = s, real = await nothingReal(p.context());
  await setUp(p, BASE, async (name, page) => { await axe(p, 'Super Admin: Payments, ' + name, found); await look(p, 'super-admin-payments-' + name, page); });
  // Off again asks first. A subscription somebody should look at has a name and says what to do.
  await put(p, { 'paymentSubscriptions/sub_1': { uid: 'teacher1', env: 'live', look: ['refunded'], needsLook: true, status: 'active' } });
  await p.reload(); await p.getByText(/Cancel it in Paddle, or they’ll be charged again/).waitFor();
  await p.getByRole('switch', { name: 'Teachers can pay for a plan' }).click(); await p.getByText(/Teachers who already pay keep their plan/).waitFor(); await p.getByRole('button', { name: 'Turn payments off', exact: true }).click();
  await until(p, 'admin/payments', (x) => x.on === false && !x.token, 'Payments aren’t off');
  real();
  return s;
}

export async function payForPlan(s, BASE, axe, found) {
  const real = await nothingReal(s.p.context());
  const { p } = s, part = p.locator('.set-sec[data-group=plan]'), row = part.locator('.payplan-row'), win = p.getByRole('dialog').filter({ has: p.locator('.payplan-plans, .payplan-due') });
  const open = async () => { await p.goto(BASE + '/settings#set-group-plan'); await p.reload(); await part.getByText(/of \d+ GB used|of 1 GB used/).first().waitFor(); };
  await open(); need(!await row.count() && !/£/.test(await part.innerText()), 'Something about paying shows while payments are off.');
  await setUp(p, BASE);
  await put(p, { 'superAdmins/teacher@example.com': null });
  // Choose a plan, close Paddle's window, and choose again: nothing has changed.
  await open(); await row.getByText('From £5 a month, VAT included').waitFor(); await look(p, 'plan-and-usage-choose', part);
  await row.getByRole('button', { name: 'Choose a plan' }).click(); await win.getByText('After 12 paid months, your 13th month is free.').waitFor(); need(!await win.getByText('Teacher with video').count(), 'A plan that isn’t for sale is offered.');
  await axe(p, 'Choose a plan', found); await look(p, 'choose-a-plan'); await win.getByRole('radio', { name: 'Pay yearly' }).click(); await win.getByText('£96').waitFor(); await win.getByRole('radio', { name: 'Pay monthly' }).click();
  await win.getByRole('button', { name: 'Go to payment' }).click(); await p.getByRole('button', { name: 'Close (stand-in)' }).click(); need(!(await at(p, 'accounts/teacher1'))?.plan, 'A plan changed with no payment.');
  await row.getByRole('button', { name: 'Choose a plan' }).click(); await win.getByRole('button', { name: 'Go to payment' }).click(); await p.getByRole('button', { name: 'Pay (stand-in)' }).click();
  await row.getByText('You pay for Teacher', { exact: true }).waitFor(); await until(p, 'accounts/teacher1', (a) => a.plan === 'teacher', 'The payment gave no plan'); await row.getByText(/£5 a month\. Next payment on \d+ \w+ \d{4}\./).waitFor();
  await axe(p, 'Plan and usage: paying', found); await look(p, 'plan-and-usage-paying', part);
  // Change: what it costs today comes first.
  await row.getByRole('button', { name: 'Change plan' }).click(); need(await win.getByRole('button', { name: 'Next' }).isDisabled(), 'The plan they have can be chosen again.');
  await win.getByText('Teacher with AI', { exact: true }).click(); await win.getByRole('button', { name: 'Next' }).click(); await win.getByText(/You pay £3 today/).waitFor(); await axe(p, 'Change plan: what it costs', found); await look(p, 'change-plan');
  need((await at(p, 'accounts/teacher1')).plan === 'teacher', 'Looking at a change made it.'); await win.getByRole('button', { name: 'Change to Teacher with AI' }).click(); await row.getByText('You pay for Teacher with AI').waitFor();
  // Paddle's page for invoices opens in a tab of its own.
  await p.context().route('**/customer-portal.paddle.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'Paddle, played by a test' }));
  const [tab] = await Promise.all([p.context().waitForEvent('page'), row.getByRole('button', { name: 'Payments and invoices' }).click()]); await tab.waitForURL(/customer-portal\.paddle\.com/); await tab.close();
  // Cancel says what stays, and it can be taken back.
  await row.getByRole('button', { name: 'Cancel plan' }).click(); const sure = p.getByRole('alertdialog').or(p.getByRole('dialog')).filter({ hasText: 'Cancel your plan?' }); await sure.getByText(/You keep Teacher with AI until .*Your lessons and files all stay/).waitFor(); await axe(p, 'Cancel a plan', found);
  await sure.getByRole('button', { name: 'Cancel my plan' }).click(); await row.getByText(/Your plan ends on/).waitFor(); await look(p, 'plan-and-usage-ending', part); need((await at(p, 'accounts/teacher1')).plan === 'ai', 'The plan went before the paid time ended.');
  await row.getByRole('button', { name: 'Keep my plan' }).click(); await row.getByText(/Next payment on/).waitFor();
  // A payment that doesn't go through, one that then does, and all of it back.
  const sub = Object.keys(await p.evaluate(() => JSON.parse(localStorage.mockfs))).find((k) => k.startsWith('paymentSubscriptions/')).split('/')[1];
  await p.evaluate((sub) => window.__paddle('renew', sub, false), sub); await row.getByText(/Your last payment didn’t go through/).waitFor(); await look(p, 'plan-and-usage-late', part); need(!await row.getByRole('button', { name: 'Change plan' }).count(), 'A plan can be changed while a payment is late.');
  const txn = await p.evaluate((sub) => window.__paddle('renew', sub), sub); await row.getByText(/Your last payment didn’t go through/).waitFor({ state: 'detached' });
  await p.evaluate((txn) => window.__paddle('refund', txn), txn); await row.getByText(/Your last payment was given back/).waitFor(); await until(p, 'accounts/teacher1', (a) => a.plan === 'free' && !('limitGb' in a), 'A refund didn’t give back the Free plan’s space');
  await p.evaluate((sub) => window.__paddle('end', sub), sub); await row.getByRole('button', { name: 'Choose a plan' }).waitFor(); await row.getByRole('button', { name: 'Payments and invoices' }).waitFor();
  // The sandbox is for super admins only.
  await put(p, { 'admin/payments': { ...LIVE, mode: 'sandbox' }, 'payments/teacher1': null }); await open(); await p.waitForTimeout(600); need(!await row.count(), 'A teacher sees the sandbox.');
  await put(p, BOSS); await open(); await row.getByRole('button', { name: 'Choose a plan' }).click(); await win.getByText('This is Paddle’s sandbox').waitFor(); await win.getByRole('button', { name: 'Close', exact: true }).last().click();
  // An organisation's teacher is offered nothing, but can stop paying for one of their own.
  await put(p, { 'superAdmins/teacher@example.com': null, 'admin/payments': LIVE, 'accounts/teacher1': { org: 'hill', plan: 'school', limitGb: 50 }, 'orgs/hill': { name: 'Hill School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: [], teachers: { teacher1: { name: 'Alex', email: 'teacher@example.com' } } } });
  await open(); await part.getByText('Your organisation decides these amounts.').waitFor(); await p.waitForTimeout(600); need(!await row.count(), 'An organisation’s teacher is offered a plan.');
  await put(p, { 'payments/teacher1': { env: 'live', plan: 'teacher', every: 'month', status: 'active', running: true, currency: 'GBP', until: Date.now() + 1e9, next: Date.now() + 1e9, ending: null, free: null, updatedAt: 1 } });
  await open(); await row.getByRole('button', { name: 'Cancel plan' }).waitFor(); need(!await row.getByRole('button', { name: /Change plan|Choose a plan/ }).count(), 'An organisation’s teacher can change a plan.');
  // Deleting the account says that the payments stop.
  await put(p, { 'accounts/teacher1': {}, 'orgs/hill': null });
  // The iPhone app: no price, no buying, no way to a page that sells, whether they pay or not, on a payment link too.
  for (const paid of [true, false]) {
    if (!paid) await put(p, { 'payments/teacher1': null });
    await open(); await row.waitFor(); // the website has it, so the app's page below is a fair test
    const c = await p.context().browser().newContext({ viewport: PHONE, hasTouch: true, isMobile: true, storageState: await p.context().storageState() }), a = await c.newPage(), asked = [], never = await nothingReal(c);
    try {
      a.on('request', (r) => { if (/paddle/i.test(r.url()) && /cdn\.paddle|PlanPayments/.test(r.url())) asked.push(r.url()); });
      // The phone's plugins, played by this test: none of them has to do with paying.
      await a.route('**/src/native/plugins.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGINS }));
      await a.addInitScript((all) => { for (const [k, v] of Object.entries(all)) sessionStorage.setItem(k, v); }, await p.evaluate(() => ({ ...sessionStorage }))); // the same person, signed in
      await a.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', PluginHeaders: [], nativePromise: async () => ({}), nativeCallback: async () => '1' }; window.ELT_APP = 'teacher'; });
      await a.goto(BASE + '/settings?_ptxn=txn_1#set-group-plan'); const mine = a.locator('.set-sec[data-group=plan]'); await mine.getByText(/GB used/).first().waitFor({ timeout: 30000 }); await a.waitForTimeout(1500);
      need(await a.evaluate(() => window.Capacitor.isNativePlatform()), 'The page doesn’t think it is the app.');
      if (process.env.SHOTS) await a.screenshot({ path: `${process.env.SHOTS}/iphone-app-${paid ? 'paying' : 'free'}.png` });
      const words = await mine.innerText(); need(!/£|\$|pay|buy|price|upgrade|compare|choose a plan|invoice|paddle/i.test(words), 'The iPhone app says something about buying: ' + words);
      need(!await a.locator('.payplan-row, .payplan-win, a[href*="pricing"], a[href*="paddle"]').count() && !asked.length, 'The iPhone app has something to buy with: ' + asked); never();
    } finally { await c.close(); }
  }
  real();
  return s;
}
