// The iPhone app, with the phone played by this file: the site runs in a browser that has Capacitor's bridge on it.
// node test/native-app-ui.mjs (needs `npx vite --config test/vite.config.ts` at BASE)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5184', SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
const phone = () => {
  if (window !== window.top) return; // Capacitor's bridge is on the app's own page, not on a page inside it
  const said = (window.__phone = { calls: [], heard: {}, answers: {}, outside: [] });
  const names = { FirebaseAuthentication: ['signInWithGoogle', 'signInWithApple'], FirebaseMessaging: ['checkPermissions', 'requestPermissions', 'getToken', 'deleteToken'], App: ['getLaunchUrl'], Filesystem: ['writeFile', 'appendFile', 'rmdir'], Share: ['share'], SystemBars: ['setStyle'], Paper: ['print', 'clock'] };
  window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
  window.Capacitor = {
    isNativePlatform: () => true,
    PluginHeaders: Object.entries(names).map(([name, m]) => ({ name, methods: [...m.map((x) => ({ name: x, rtype: 'promise' })), { name: 'addListener' }, { name: 'removeListener', rtype: 'promise' }] })),
    nativePromise: async (plugin, method, options) => {
      said.calls.push([`${plugin}.${method}`, options]);
      const a = said.answers[method] ?? { checkPermissions: { receive: 'prompt' }, requestPermissions: { receive: 'granted' }, getToken: { token: 'phone-token' }, writeFile: { uri: 'file:///shared/x' } }[method];
      if (a?.fail) throw new Error(a.fail);
      return a;
    },
    nativeCallback: (plugin, method, options, then) => { said.heard[options.eventName] = then; return Promise.resolve('1'); },
  };
  window.open = (url) => { said.outside.push(String(url)); return null; };
};
const newPhone = async (on = true, app = 'teacher') => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await c.addInitScript(phone);
  await c.addInitScript((a) => { window.ELT_APP = a; }, app);
  // Google and Apple stay off until their keys are in place: here they are on.
  if (on) await c.route('**/src/lib/native.ts*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('appGoogle: false, appApple: false', 'appGoogle: true, appApple: true') }); });
  const p = await c.newPage();
  p.setDefaultTimeout(45000);
  // Above the home line, as on an iPhone. The site starts under the clock (App.swift).
  await (await c.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
  return p;
};
const calls = (p, name) => p.evaluate((n) => window.__phone.calls.filter((c) => c[0] === n).map((c) => c[1]), name);
const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const step = async (name, run) => { await run(); console.log('ok  ' + name); };

await step('the app opens on signing in, and never on the website’s pages or prices', async () => {
  const p = await newPhone(false);
  await p.goto(BASE + '/');
  await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal(await p.getByRole('button', { name: /Google|Apple/ }).count(), 0, 'what is not set up is not shown');
  assert.equal(await p.getByText('Pricing').count(), 0);
  await shot(p, 'start');
  await p.locator('form').getByRole('link', { name: 'I’m a learner' }).click();
  await p.waitForURL(BASE + '/join');
  await p.getByRole('heading', { name: 'This app is for teachers' }).waitFor();
  assert.equal(await p.getByRole('link', { name: 'Open ELT Suite Learner' }).getAttribute('href'), 'https://learn.eltsuite.com/join');
  await shot(p, 'teachers-app-learner');
  await p.getByRole('link', { name: 'I’m a teacher' }).click();
  await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  await p.goto(BASE + '/pricing');
  await p.waitForURL(BASE + '/');
  await p.goto(BASE + '/contact');
  await p.getByRole('heading', { name: 'We’d like to hear from you' }).waitFor();
  assert.equal(await p.getByText('£').count(), 0);
  await p.context().close();
});

await step('Google and Apple use the phone’s own window, and a new account still needs an invitation', async () => {
  const p = await newPhone();
  await p.goto(BASE + '/');
  const google = p.getByRole('button', { name: 'Continue with Google' }), apple = p.getByRole('button', { name: 'Continue with Apple' });
  await google.waitFor();
  await shot(p, 'signin');
  await p.evaluate(() => { window.__phone.answers.signInWithGoogle = { fail: 'The user canceled the sign-in flow.' }; });
  await google.click();
  await p.waitForFunction(() => window.__phone.calls.some((c) => c[0] === 'FirebaseAuthentication.signInWithGoogle'));
  await google.and(p.locator(':enabled')).waitFor();
  assert.equal(await p.locator('form [role=alert]').count(), 0, 'closing the window is not a problem');
  await p.evaluate(() => { window.__phone.answers.signInWithApple = { credential: { idToken: 'private@relay.example', nonce: 'n' }, user: { displayName: 'Ana Silva' } }; });
  // The rules refuse a profile without an invitation (firestore.rules, codeUsedNow): the stand-in is told to do the same.
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: 'users/', count: 9, code: 'permission-denied' }])));
  await apple.click();
  await p.getByText(/couldn’t set up your account without a valid invitation/).waitFor();
  await p.context().close();
});

const p = await newPhone();
await p.goto(BASE + '/dev.html?as=teacher&seed&colleagues');
await p.waitForFunction(() => window.__phone.heard.appUrlOpen && window.__phone.heard.notificationActionPerformed);
const there = (path) => p.waitForFunction((x) => location.pathname + location.search === x, path);

await step('links and notifications open their page in the app', async () => {
  await p.evaluate(() => window.__phone.heard.appUrlOpen({ url: 'https://eltsuite.com/timetable' }));
  await there('/timetable');
  await p.evaluate(() => window.__phone.heard.notificationActionPerformed({ notification: { data: { link: '/settings' } } }));
  await there('/settings');
  await p.evaluate(() => window.__phone.heard.appUrlOpen({ url: 'https://example.com/classes' }));
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => location.pathname), '/settings', 'somebody else’s link goes nowhere');
});

await step('the strip behind the clock follows the look', async () => {
  assert.deepEqual(await calls(p, 'Paper.clock'), [{ colour: '#f8f8f9' }]);
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await p.waitForFunction(() => window.__phone.calls.some((c) => c[0] === 'SystemBars.setStyle' && c[1].style === 'DARK'));
  assert.equal((await calls(p, 'Paper.clock')).at(-1).colour, '#1f1d1b');
  await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
});

await step('turning notifications on saves this phone, and turning them off takes it away', async () => {
  await p.goto(BASE + '/settings#set-messages');
  const flip = p.getByRole('switch', { name: 'Notifications on this device' });
  await flip.scrollIntoViewIfNeeded();
  await p.evaluate(() => { window.__phone.answers.checkPermissions = { receive: 'granted' }; });
  await flip.click();
  const saved = () => p.evaluate(async () => { const { doc, getDoc } = await import('/test/mock/firestore.ts'); const s = await getDoc(doc({}, 'pushTokens', 'phone-token')); return s.exists() ? s.data() : null; });
  await p.waitForFunction(() => localStorage.getItem('ll.push') === 'phone-token');
  const d = await saved();
  assert.deepEqual([d.platform, d.app], ['ios', 'teacher']);
  assert.ok(d.uid && d.key);
  assert.equal(await p.getByText('Add ELT Suite to your home screen').count(), 0, 'it is on the home screen already');
  await p.waitForFunction(() => document.querySelector('[role=switch][aria-label="Notifications on this device"]')?.getAttribute('aria-checked') === 'true');
  await flip.click();
  await p.waitForFunction(() => localStorage.getItem('ll.push') === null);
  assert.equal(await saved(), null);
  assert.equal((await calls(p, 'FirebaseMessaging.deleteToken')).length, 1);
});

await step('a download opens the share window', async () => {
  await p.evaluate(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['hello'])); a.download = 'Unit 3.csv'; a.click(); URL.revokeObjectURL(a.href); });
  await p.waitForFunction(() => window.__phone.calls.some((c) => c[0] === 'Share.share'));
  const [file] = await calls(p, 'Filesystem.writeFile');
  assert.deepEqual([file.path, atob(file.data)], ['shared/Unit 3.csv', 'hello']);
});

await step('a new tab becomes a page here, the phone’s browser, or a sheet to print', async () => {
  await p.evaluate(() => window.open('/classes', '_blank'));
  await there('/classes');
  await p.evaluate(() => window.open('https://example.com/a', '_blank', 'noopener'));
  assert.deepEqual(await p.evaluate(() => window.__phone.outside), ['https://example.com/a']);
  await p.evaluate(() => {
    const w = window.open('', '_blank');
    w.document.write('<!doctype html><html><head><title>Unit 3</title><style>@page{size:A5}</style></head><body><h1>Unit 3</h1><script>document.body.append("laid out"); window.print();</script></body></html>');
    w.document.close();
  });
  await p.waitForFunction(() => window.__phone.calls.some((c) => c[0] === 'Paper.print'));
  const [paper] = await calls(p, 'Paper.print');
  assert.deepEqual([paper.name, paper.width, paper.height], ['Unit 3', 420, 595]);
  assert.ok(paper.html.includes('laid out') && !paper.html.includes('<script'));
  await p.getByRole('dialog', { name: 'Preview' }).getByRole('button', { name: 'Close' }).click();
  assert.equal(await p.locator('.app-sheet').count(), 0);
});

await step('links we send people are the website’s, never the app’s own address', async () => {
  const links = await p.evaluate(async () => { const m = await import('/src/lib/site.ts'), s = await import('/src/lib/sharing.ts'); return [m.classJoinLink('AB12'), m.siteOrigin(), s.shareLink('x')]; });
  assert.deepEqual(links, ['https://learn.eltsuite.com/join?code=AB12', 'https://eltsuite.com', 'https://eltsuite.com/s/x']);
});

await step('Plan and usage, and Schwa, say no price and lead to none', async () => {
  await p.goto(BASE + '/settings#set-group-plan');
  await p.getByText('What uses space').first().waitFor();
  const none = async (where) => assert.deepEqual([await p.locator('a[href*="pricing"]').count(), (await p.locator('body').innerText()).includes('£')], [0, false], where);
  await none('Settings');
  // A teacher on their own has a plan, which the website compares with the others.
  const org = await p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'), at = f.doc({}, 'accounts', 'teacher1'), was = (await f.getDoc(at)).data(); await f.setDoc(at, { plan: 'video' }); return was; });
  await p.getByText('Teacher with video').first().waitFor();
  await none('Settings, on a plan');
  await shot(p, 'plan-and-usage');
  await p.evaluate(async (was) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'accounts', 'teacher1'), was ?? {}); }, org);
  await p.goto(BASE + '/');
  await p.locator('.sw-btn').tap();
  const sheet = p.locator('.sw-sheet');
  await sheet.getByRole('textbox').fill('How much does ELT Suite cost?');
  await sheet.getByRole('textbox').press('Enter');
  await sheet.getByText('Your plan, and what it gives you, is in Settings, under Plan and usage.').waitFor();
  await none('Schwa');
  await shot(p, 'schwa-plan');
});

await step('a link is shared with the phone’s own window, and nothing offers another tab', async () => {
  assert.equal(await p.evaluate(async () => (await import('/src/lib/useMedia.ts')).hasTabs()), false);
  await p.evaluate(() => { window.__phone.calls.length = 0; return navigator.share({ title: 'Unit 3', url: 'https://eltsuite.com/s/x' }); });
  assert.deepEqual(await calls(p, 'Share.share'), [{ title: 'Unit 3', url: 'https://eltsuite.com/s/x' }]);
  assert.equal(await p.evaluate(async () => { window.__phone.answers.share = { fail: 'Share canceled' }; try { await navigator.share({ url: 'https://eltsuite.com' }); } catch (e) { return e.name; } }), 'AbortError');
  assert.equal(await p.evaluate(async () => (await import('/src/lib/site.ts')).lessonLink('x')), 'https://eltsuite.com/learn/x');
});

await step('As a learner opens a device, and Back closes it', async () => {
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('button', { name: /^More/ }).first().click();
  await p.waitForTimeout(1500);
  await p.getByRole('menuitem', { name: 'As a learner' }).click();
  await p.frameLocator('.dv-one:not([hidden]) iframe').locator('h1.task-title').waitFor({ timeout: 90000 });
  await shot(p, 'as-a-learner');
  await p.goBack();
  await p.locator('.dv-phone').waitFor({ state: 'detached' });
});

await step('the learners’ app opens on a code, and tells a teacher which app they need', async () => {
  const l = await newPhone(false, 'learner');
  await l.goto(BASE + '/');
  await l.getByRole('heading', { name: 'What’s your code?' }).waitFor();
  await shot(l, 'learner-start');
  await l.getByRole('link', { name: 'I’m a teacher' }).click();
  await l.getByRole('heading', { name: 'This app is for learners' }).waitFor();
  assert.equal(await l.getByRole('link', { name: 'Open ELT Suite' }).getAttribute('href'), 'https://eltsuite.com/signin');
  await shot(l, 'learner-app-teacher');
  await l.getByRole('link', { name: 'I’m a learner' }).click();
  await l.getByRole('heading', { name: 'What’s your code?' }).waitFor();
  // Privacy and Contact are there, with nothing for teachers round them.
  await l.goto(BASE + '/privacy/learners');
  await l.getByRole('link', { name: 'Join a class' }).waitFor();
  for (const theirs of ['Sign in', 'Resource Hub', 'Pricing', 'Learner? Join a class', 'AI and your teaching']) assert.equal(await l.locator('.pub-header, .pub-footer').getByRole('link', { name: theirs, exact: true }).count(), 0, theirs);
  await shot(l, 'learner-app-privacy');
  const link = await l.evaluate(async () => (await import('/src/lib/site.ts')).siteOrigin());
  assert.equal(link, 'https://learn.eltsuite.com');
  // A teacher who has signed in: the same, with a way out.
  await l.goto(BASE + '/dev.html?as=teacher&seed');
  await l.getByText('You have a teacher account. Use the ELT Suite app to teach.').waitFor();
  assert.equal(await l.getByRole('navigation').count(), 0, 'nothing of the teachers’ side shows');
  await shot(l, 'learner-app-teacher-in');
  await l.getByRole('button', { name: 'Sign out' }).click();
  await l.getByRole('heading', { name: 'What’s your code?' }).waitFor();
  await l.context().close();
});

await step('a learner is at home in the learners’ app, and is told in the teachers’', async () => {
  const l = await newPhone(false, 'learner');
  await l.goto(BASE + '/dev.html?seed&as=Mia');
  await l.waitForFunction(() => window.__mockDone);
  await l.goto(BASE + '/');
  await l.getByRole('link', { name: /Messages/ }).first().waitFor();
  await shot(l, 'learner-home');
  await l.waitForFunction(() => window.__phone.heard.notificationActionPerformed);
  await l.evaluate(() => window.__phone.heard.notificationActionPerformed({ notification: { data: { link: '/messages' } } }));
  await l.waitForFunction(() => location.pathname === '/people');
  await l.evaluate(() => window.__phone.heard.appUrlOpen({ url: 'https://eltsuite.com/timetable' }));
  await l.waitForTimeout(200);
  assert.equal(await l.evaluate(() => location.pathname), '/people', 'a teachers’ page is for the teachers’ app');
  await l.context().close();
  const t = await newPhone(false);
  await t.goto(BASE + '/dev.html?seed&as=Mia');
  await t.waitForFunction(() => window.__mockDone);
  await t.goto(BASE + '/');
  await t.getByText('Learners use the ELT Suite Learner app. Your class code and PIN work there.').waitFor();
  await t.getByRole('button', { name: 'Sign out' }).waitFor();
  await shot(t, 'teachers-app-learner-in');
  await t.context().close();
});
await browser.close();
