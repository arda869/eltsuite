// Settings, Help and Organisation admin: what testers tripped over. Run through smoke.mjs.
const need = (ok, words) => { if (!ok) throw Error(words); };
const sizes = { wide: { width: 1300, height: 900 }, phone: { width: 390, height: 844 } };
const change = (p, run, arg) => p.evaluate(([code, arg]) => { const fs = JSON.parse(localStorage.getItem('mockfs')); new Function('fs', 'arg', code)(fs, arg); localStorage.setItem('mockfs', JSON.stringify(fs)); }, [run, arg ?? null]);

export async function settingsFaults(s, BASE) {
  const { p } = s;
  // A phone: the whole word goes in, with the box and the cursor kept, and clearing it brings the list back.
  await p.setViewportSize(sizes.phone);
  await p.goto(BASE + '/settings');
  const box = p.getByLabel('Find a setting', { exact: true });
  await box.click(); await p.keyboard.type('text size', { delay: 30 });
  await p.getByRole('heading', { name: 'Results for “text size”' }).waitFor();
  need(await box.isVisible() && await box.inputValue() === 'text size' && await box.evaluate((el) => el === document.activeElement), 'On a phone the search box lost what was typed.');
  await p.locator('#set-text-size-and-reading').getByText('Clearer font').waitFor();
  need(!await p.locator('.stg-nav').isVisible(), 'The list of places stands between the box and what it found.');
  await p.getByRole('button', { name: 'Clear the search' }).click();
  await p.locator('.stg-nav').waitFor();
  // Space: the figure for lessons isn't there yet, then it is; and the words keep off the edge.
  await p.setViewportSize(sizes.wide);
  await p.goto(BASE + '/settings#set-group-storage');
  const card = p.locator('.st-card');
  await card.getByText('Not counted yet', { exact: true }).waitFor();
  await card.getByText('We count the space your lessons take a few times an hour.').waitFor();
  need(await card.evaluate((el) => el.querySelector('.ma-space-row').getBoundingClientRect().left - el.getBoundingClientRect().left) >= 12, 'The space box’s words touch its edge.');
  await p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'accounts/teacher1'), { lessonBytes: 0 }, { merge: true }); });
  await card.getByText('Not counted yet', { exact: true }).waitFor({ state: 'detached' });
  need(!await card.getByText('a few times an hour').count(), 'The note about counting stays once the lessons are counted.');
  // Two keys that are taken: which command has them, and still so when the wait for a second key is over.
  await p.goto(BASE + '/settings#set-group-keys');
  const home = p.locator('.kys-row').filter({ has: p.getByText('Home', { exact: true }) });
  await home.getByRole('button', { name: 'Change', exact: true }).click();
  await p.keyboard.press('g'); await p.keyboard.press('c');
  const why = home.getByRole('alert');
  await why.waitFor(); await p.waitForTimeout(1500);
  need(await why.innerText() === 'G then C is already used for “Classes”. Press other keys, or change “Classes” first.', 'A taken shortcut gives the wrong reason: ' + await why.innerText());
  await p.keyboard.press('g'); await p.keyboard.press('j');
  await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1'].keys?.['go-home'] === 'G J');
  // Help sends problems where the page really is, and that page knows who is signed in.
  await p.locator('[data-help-trigger]').first().click();
  const help = p.getByRole('dialog', { name: 'Help', exact: true });
  await help.getByRole('button', { name: 'Topics' }).click();
  await help.getByLabel('Find a help topic').fill('support report');
  await help.locator('summary', { hasText: 'Send a useful support report' }).click();
  need(!/Email support/i.test(await help.innerText()), 'Help names a link it doesn’t have.');
  await help.getByText(/Choose Contact us below, then Tell us about a problem\./).waitFor();
  await help.getByRole('link', { name: 'Contact us' }).click();
  await p.getByText('Tell us about a problem').waitFor();
  for (const size of [sizes.wide, sizes.phone]) {
    await p.setViewportSize(size);
    need(!await p.locator('.pub-header').getByText(/^(Sign in|Ask for an invitation|Learner\? Join a class)$/).filter({ visible: true }).count(), 'A public page offers sign-in to someone signed in.');
    need(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The public header is wider than the screen.');
    await p.locator('.pub-header').getByRole('link', { name: 'Go to Home' }).waitFor();
  }
  await p.setViewportSize(sizes.wide);
  await p.locator('.pub-header').getByRole('link', { name: 'Go to Home' }).click();
  await p.waitForURL(BASE + '/');
  // Signing out leads to the start page. A link followed while signed out still says why.
  await p.goto(BASE + '/settings#set-group-account');
  await p.evaluate(() => { window.__asked = false; new MutationObserver(() => { if (document.body.innerText.includes('You need to sign in to see this')) window.__asked = true; }).observe(document.body, { childList: true, subtree: true }); });
  await p.getByRole('button', { name: 'Sign out', exact: true }).click();
  await p.locator('.pub-design-home').waitFor();
  need(new URL(p.url()).pathname === '/' && !await p.evaluate(() => window.__asked), 'Signing out shows “You need to sign in to see this”.');
  await p.locator('.pub-header').getByRole('link', { name: 'Sign in', exact: true }).waitFor();
  await p.goto(BASE + '/settings');
  await p.getByRole('heading', { name: 'You need to sign in to see this.' }).waitFor();
  return s;
}

export async function instructionFocus(s, BASE) {
  const { p, demo } = s;
  await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  const field = p.locator('.frame-head .instr-editor').first();
  await field.waitFor();
  const look = () => field.evaluate((el) => { const c = getComputedStyle(el), r = el.getBoundingClientRect(); return { on: document.activeElement === el, line: c.outlineStyle, at: [r.x, r.y, r.width, r.height].map(Math.round).join() }; });
  await field.click();
  const clicked = await look();
  need(clicked.on && clicked.line === 'none', 'Clicking the instruction draws the keyboard’s outline.');
  // Tab goes from the title to the instruction (src/editor/headingKeys.ts).
  await p.locator('.frame-head .task-title').first().click(); await p.keyboard.press('Tab');
  const tabbed = await look();
  need(tabbed.on && tabbed.line === 'solid', 'Reached with Tab, the instruction shows no outline: ' + JSON.stringify(tabbed));
  need(tabbed.at === clicked.at, `The outline moves the instruction: ${clicked.at} to ${tabbed.at}`);
  await p.screenshot({ path: 'outputs/instruction-focus.png' });
  return s;
}

export async function schoolFaults(s, BASE) {
  const { p } = s;
  // Lena's school: Arda co-teaches her class B2 Evening, and is an admin too.
  await p.evaluate(async () => { await (await import('/test/mock/colleagues.ts')).seedColleagues(); });
  await change(p, `const o = fs['orgs/o1']; o.adminEmails = [...new Set([...(o.adminEmails ?? []), 'teacher@example.com'])]; o.brand = { ...(o.brand ?? {}), logo: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }; o.drives = { main: { name: 'General', quotaGb: 5 } };
    fs['sharedFolders/lib1'] = { owner: 't-lena', ownerName: 'Lena Park', name: 'B1 speaking', org: 'o1', drive: 'main', access: { all: 'view', tags: {}, people: {} }, own: false, members: { teacher1: { role: 'view' } }, memberIds: ['teacher1'] };
    fs['sharedDocs/libdoc'] = { owner: 't-lena', ownerName: 'Lena Park', kind: 'lesson', ltype: 'lesson', title: 'Weekend plans', docKey: 'libdoc', folder: 'lib1', members: { teacher1: { role: 'view', name: 'Arda' } }, memberIds: ['teacher1'], createdAt: { __ts: Date.now() }, updatedAt: { __ts: Date.now() } };`);
  await p.goto(`${BASE}/class/c-b2evening?tab=learners&add=1`);
  await p.locator('textarea').first().fill('Omar Aziz');
  await p.getByRole('button', { name: 'Add 1 learner' }).click();
  await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['classes/c-b2evening'].learnerCount === 1);
  // With no limit the figures come from the classes as they are, and People is named as teachers know it.
  await p.goto(`${BASE}/org-admin?tab=space`);
  const row = (name) => p.locator('.lim-row').filter({ has: p.getByText(name, { exact: true }) });
  // Lena's class has the one learner, and the demo class six.
  await row('Learners').getByText(/^7 learners/).waitFor();
  need(!/^0 /.test(await row('Classes').locator('.lim-n').innerText()), 'Plan and limits says 0 classes when the school has one.');
  await p.getByText('Apps included: Classes, Lessons, Calendar, My Files, People.').waitFor();
  await p.goto(`${BASE}/org-admin?tab=rules`);
  await p.getByRole('switch', { name: 'Chats in People' }).waitFor();
  await p.getByRole('switch', { name: 'Colleagues in People' }).click();
  await p.getByRole('button', { name: 'Turn Colleagues in People off' }).click();
  await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['orgs/o1'].policy?.apps?.colleagues === false);
  // A logo taken off comes back with Undo.
  await p.goto(`${BASE}/org-admin?tab=brand`);
  const logo = () => p.evaluate(() => JSON.parse(localStorage.mockfs)['orgs/o1'].brand.logo);
  const was = await logo();
  await p.locator('.hq-logo-slot.logo').getByRole('button', { name: 'Remove', exact: true }).click();
  await p.getByText('Removed the square logo.').waitFor();
  need(!await logo(), 'The logo was not removed.');
  await p.getByRole('button', { name: 'Undo', exact: true }).click();
  await p.waitForFunction((x) => JSON.parse(localStorage.mockfs)['orgs/o1'].brand.logo === x, was);
  // What an admin asks ELT Suite for says what it means.
  await p.goto(`${BASE}/org-admin?tab=teachers&t=t-lena`);
  await p.getByRole('button', { name: 'Ask ELT Suite' }).or(p.getByRole('link', { name: 'Ask ELT Suite' })).first().click();
  await p.getByText(/They keep their account, their files and their 1 class with 1 learner\./).waitFor();
  // Enter sends the invitation typed in the row, once.
  await p.goto(`${BASE}/org-admin?tab=invites&new=1`);
  await p.getByLabel('Name 1').fill('Sofia Rossi'); await p.keyboard.press('Enter');
  need(await p.getByLabel('Email 1').isVisible(), 'Enter closed the window before there was an email.');
  await p.getByLabel('Email 1').fill('sofia@school.example'); await p.keyboard.press('Enter');
  await p.getByText('1 invitation on the way.').waitFor();
  need(await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith('orgInvites/') && v.email === 'sofia@school.example').length) === 1, 'Enter did not send one invitation.');
  // The library's lesson has the same ways to copy it under Suggested files.
  await p.goto(`${BASE}/my-files`);
  await p.getByRole('button', { name: 'More for Weekend plans' }).click();
  for (const name of ['Copy to My Files', 'Copy to a class…']) await p.getByRole('menuitem', { name, exact: true }).waitFor();
  await p.getByRole('menuitem', { name: 'Copy to My Files', exact: true }).click();
  await p.getByText('Weekend plans is in My Files now.').waitFor();
  need(await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.owner === 'teacher1' && v.title === 'Weekend plans')), 'The copy isn’t in My Files.');
  // A teacher who can't make classes is told who does.
  await change(p, `fs['orgs/o1'].policy = { ...(fs['orgs/o1'].policy ?? {}), createClasses: false };`);
  await p.goto(`${BASE}/classes`);
  await p.getByText('Harbour School makes the classes for its teachers. Ask one of its admins when you need a new one.').waitFor();
  need(!await p.getByRole('button', { name: 'Make a class' }).count(), 'Make a class is offered where the school doesn’t allow it.');
  return s;
}
