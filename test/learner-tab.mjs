// Sign a tab in as a learner of the demo class and open a page there, for the Playwright journeys.
//
// The learner is the one the mock finds by first name (`/dev.html?as=Mia`). A learner's id, not the
// teacher's and not none, must still be the tab's after the page has loaded: signed out, it would open
// the public site. Under load the sign-in page can finish before it has found the learner, or the tab
// can come to the page signed out, so it signs in and opens the page again (up to four times).
// `before(page)` runs once signed in, before the page opens (for example to set the mock's faults).
// `ready(page)`, if given, waits for the page to show what the learner came for; if it doesn't in
// time, the learner signs in and opens the page again.
export async function learnerTab(page, base, name, path, { before, ready, tries = 4 } = {}) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    await page.goto(`${base}/dev.html?as=${name}`);
    const uid = await page.waitForFunction(async () => {
      if (!window.__mockReady) return false;
      await window.__mockReady;
      const u = sessionStorage.getItem('mockuid');
      return !!u && u !== 'teacher1' && u;
    }, null, { timeout: 30000 }).then((h) => h.jsonValue(), (e) => { last = `not signed in on the test page (${e.message.split('\n')[0]})`; return null; });
    if (!uid) { await page.waitForTimeout(1000); continue; }
    if (before) await before(page);
    if (!path) return uid;
    await page.goto(base + path);
    const kept = await page.waitForFunction(async (uid) => {
      if (!window.__mockReady) return false;
      await window.__mockReady;
      return sessionStorage.getItem('mockuid') === uid;
    }, uid, { timeout: 15000 }).then(() => true, (e) => { last = `signed out on ${path} (${e.message.split('\n')[0]})`; return false; });
    if (kept && !ready) return uid;
    if (kept && await ready(page).then(() => true, (e) => { last = `${path} did not open (${e.message.split('\n')[0]})`; return false; })) return uid;
    await page.waitForTimeout(1000);
  }
  throw Error(`${name} could not be signed in: ${last}; now on ${page.url()}`);
}
