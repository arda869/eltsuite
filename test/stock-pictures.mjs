import { writeFileSync } from 'node:fs';
// Stock pictures in the picture window, against the stand-in library (test/mock/stock.ts). Nothing real is asked:
// any request to a stock service fails the journey.
const PUT = (p, path, value) => p.evaluate(async ([path, value]) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, ...path.split('/')), value, { merge: true }); }, [path, value]);
const KEYED = { services: { pixabay: { set: true, last4: '7f2c', checkedAt: Date.UTC(2026, 11, 27) }, pexels: { set: false, last4: '', checkedAt: null } }, updatedAt: 1 };
const guard = async (ctx, errors) => ctx.route(/^https?:\/\/([\w-]+\.)*(pixabay|pexels)\.com\//, (route) => { errors.push('A real stock service was asked: ' + route.request().url()); return route.abort(); });

// Pictures of the screens, twice the size, when SHOT_DIR is set.
const shot = async (p, name) => {
  if (!process.env.SHOT_DIR) return;
  const cdp = await p.context().newCDPSession(p), { width, height } = p.viewportSize();
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 2 } });
  writeFileSync(`${process.env.SHOT_DIR}/${name}.png`, Buffer.from(data, 'base64'));
  await cdp.detach();
};

export const stockJourneys = ({ session, BASE, blankTask, newFile, axe }) => {
  const lesson = (s) => `${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`;
  const openWindow = async (p) => {
    await p.locator('.lesson-tools-row .tb-add').first().click();
    const gallery = p.getByRole('dialog', { name: 'Add to task' });
    await gallery.getByRole('searchbox', { name: 'Search items to add' }).fill('picture');
    await gallery.getByRole('option', { name: 'Add picture', exact: true }).first().click();
    const win = p.getByRole('dialog', { name: 'Add pictures' });
    await win.waitFor();
    return win;
  };
  const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
  return {
    'Stock pictures: search, add one with its credit, in the lesson and in My Files': async (b) => {
      const s = await session(b), p = s.p;
      await guard(s.ctx, s.errors);
      await p.setViewportSize({ width: 1440, height: 900 });
      await p.goto(lesson(s));
      await p.locator('.task-insert').last().waitFor();
      await blankTask(p);
      // No library has a key: the window is as it was.
      let win = await openWindow(p);
      await win.getByRole('tab', { name: 'Wikimedia Commons', exact: true }).waitFor();
      if (await win.getByRole('tab', { name: 'Stock pictures' }).count()) throw Error('Stock pictures show with no key');
      // The moment one has, the tab is there, after Wikimedia Commons.
      await PUT(p, 'admin/stock', KEYED);
      const tab = win.getByRole('tab', { name: 'Stock pictures', exact: true });
      await tab.waitFor();
      const tabs = (await win.getByRole('tab').allInnerTexts()).map((x) => x.trim().split('\n')[0]);
      if (tabs.at(-1) !== 'Stock pictures' || tabs.at(-2) !== 'Wikimedia Commons') throw Error('The order of the tabs: ' + tabs);
      await tab.click();
      const box = win.getByLabel('Search stock pictures');
      const tiles = win.locator('.inline-image-list button');
      // A pause in the typing searches by itself, and the window says so where the pictures will be.
      await p.evaluate(() => localStorage.setItem('mockStockSearch', 'slow'));
      await box.pressSequentially('village', { delay: 40 });
      await win.getByText('Searching for “village”…', { exact: true }).waitFor();
      if (await win.locator('.ps-blank').count() !== 8) throw Error('Searching must show where the pictures will be');
      await shot(p, 'stock-0-searching-1440');
      await tiles.nth(29).waitFor();
      if (await win.locator('.ps-blank, .ps-spin').count()) throw Error('The search is over, and still looks busy');
      if (await p.evaluate(() => window.__stockAsked.length) !== 1) throw Error('One pause must be one search');
      await p.evaluate(() => localStorage.removeItem('mockStockSearch'));
      await box.fill('rain');
      await box.press('Enter');
      await win.locator('.inline-image-list[aria-busy]').waitFor({ state: 'detached' });
      await tiles.nth(29).waitFor();
      await win.getByText('From Pixabay. Safe search is on.').waitFor();
      if (!/^By [A-Z][a-z]+ [A-Z][a-z]+\. From Pixabay$/.test(await tiles.first().locator('small').innerText())) throw Error('A result must name its maker and Pixabay');
      // An even grid: every tile the same size, in straight columns.
      const boxes = await tiles.evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)].join('x')));
      if (new Set(boxes).size !== 1) throw Error('Uneven results: ' + [...new Set(boxes)]);
      await axe(p, 'Stock pictures, results at 1440');
      await shot(p, 'stock-1-results-1440');
      // Show more, from the keyboard: seven more, and the keyboard is on the first of them.
      const more = win.getByRole('button', { name: 'Show more', exact: true });
      await more.focus();
      await p.keyboard.press('Enter');
      await tiles.nth(36).waitFor();
      if (await tiles.evaluateAll((all) => all.indexOf(document.activeElement)) !== 30) throw Error('Show more must leave the keyboard on the first new picture');
      if (await more.count()) throw Error('Show more stays when there is nothing more');
      // Drawings asks again, for drawings.
      await win.getByRole('radio', { name: 'Drawings', exact: true }).click();
      await p.waitForFunction(() => window.__stockAsked.at(-1).kind === 'drawing');
      await p.waitForFunction(() => document.querySelectorAll('.inline-image-list button').length === 30 && !document.querySelector('.inline-image-list[aria-busy]'));
      // What leaves the browser: the words, the page and the kind.
      const asked = await p.evaluate(() => window.__stockAsked);
      for (const a of asked) if (Object.keys(a).sort().join() !== 'kind,name,page,words') throw Error('The search sends more than it needs: ' + JSON.stringify(a));
      // The lines for nothing found, a busy library and one that can't be reached.
      await box.fill('zzz'); await box.press('Enter');
      await win.getByText('No stock for “zzz”. Try another word.', { exact: true }).waitFor();
      for (const [mode, line] of [['busy', 'Stock search is busy. Try again in a few minutes. Your own files are still here.'], ['down', 'We couldn’t reach the stock library. Check your connection and try again.']]) {
        await p.evaluate((m) => localStorage.setItem('mockStockSearch', m), mode);
        await box.press('Enter');
        await win.getByRole('alert').filter({ hasText: line }).waitFor();
      }
      await axe(p, 'Stock pictures, an error');
      await shot(p, 'stock-2-error-1440');
      await p.evaluate(() => localStorage.removeItem('mockStockSearch'));
      await win.getByRole('radio', { name: 'All', exact: true }).click();
      await box.fill('rain'); await box.press('Enter');
      await tiles.nth(29).waitFor();
      // No room, then a picture that can't be fetched: the window stays, with its results, and says so.
      for (const [mode, line] of [['space', 'We couldn’t add this picture. You may not have enough space left.'], ['down', 'We couldn’t add this picture. Try another one.']]) {
        await p.evaluate((m) => localStorage.setItem('mockStockCopy', m), mode);
        await tiles.nth(1).click();
        await win.getByRole('alert').filter({ hasText: line }).waitFor();
      }
      await p.evaluate(() => localStorage.removeItem('mockStockCopy'));
      if (await p.locator('.pic-node').count()) throw Error('A picture was added when it could not be');
      // Added with the keyboard: in the lesson with its credit, and in My Files with it too.
      await tiles.nth(1).focus();
      await p.keyboard.press('Enter');
      await win.waitFor({ state: 'detached' });
      await p.locator('.pic-node img').first().waitFor();
      const CREDIT = '“Hills, evening, sun” by Ben Hale, Pixabay Content License, via Pixabay. Source: https://pixabay.com/photos/stand-in-1/';
      await p.waitForFunction((credit) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return Object.entries(fs).some(([k, v]) => k.includes('/tasks/') && JSON.stringify(v).includes(JSON.stringify(credit).slice(1, -1))); }, CREDIT);
      await p.waitForFunction((credit) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return Object.entries(fs).some(([k, v]) => /^users\/teacher1\/archive\//.test(k) && v.credit === credit && v.name === 'Hills, evening, sun' && v.size > 0 && v.home); }, CREDIT);
      // Nothing saved points at a file of the library's: only the page named in the credit.
      const addresses = [...JSON.stringify(await stored(p)).matchAll(/https:\/\/[\w.-]*(?:pixabay|pexels)\.com\/[^\s"\\]*/g)].map((m) => m[0]);
      if (!addresses.length || addresses.some((x) => x !== 'https://pixabay.com/photos/stand-in-1/')) throw Error('Saved addresses: ' + [...new Set(addresses)]);
      await p.locator('.save-state.saved').waitFor({ state: 'attached' });
      await p.reload();
      await p.waitForFunction(() => { const i = document.querySelector('.pic-node img'); return i?.complete && i.naturalWidth > 0; });
      if (process.env.SHOT_DIR) await p.waitForTimeout(2500); // the opening screen fades
      await shot(p, 'stock-4-in-lesson-1440');
      // Taken from My Files again, it keeps its credit.
      win = await openWindow(p);
      await win.getByRole('tab', { name: 'My Files', exact: true }).click();
      await win.getByLabel('Search My Files').fill('Hills');
      await win.locator('.fb-item', { hasText: 'Hills, evening, sun' }).first().click();
      const addIt = win.getByRole('button', { name: 'Add picture', exact: true });
      if (await addIt.count()) await addIt.click();
      await win.waitFor({ state: 'detached' });
      await p.waitForFunction((credit) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return Object.entries(fs).some(([k, v]) => k.includes('/tasks/') && JSON.stringify(v).split(JSON.stringify(credit).slice(1, -1)).length === 3); }, CREDIT);
      return s;
    },
    'Stock pictures: on a phone, off by an organisation’s rule, and never for learners': async (b) => {
      const s = await session(b), p = s.p;
      await guard(s.ctx, s.errors);
      await PUT(p, 'admin/stock', KEYED);
      await PUT(p, 'accounts/teacher1', { org: 'stock-org' });
      await PUT(p, 'orgs/stock-org', { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } }, policy: {} });
      await p.goto(lesson(s));
      await p.locator('.task-insert').last().waitFor();
      await blankTask(p);
      // The window at a phone's width, in a Collab document: a phone shows lessons but doesn't build them.
      const d = await newFile(s, 'Collab document');
      await d.getByRole('menuitem', { name: 'Insert', exact: true }).click();
      await d.getByRole('menuitem', { name: 'Picture…', exact: true }).click();
      const win = d.getByRole('dialog', { name: 'Add pictures' });
      await win.getByRole('tab', { name: 'Stock pictures', exact: true }).click();
      await d.setViewportSize({ width: 390, height: 844 });
      await win.getByLabel('Search stock pictures').fill('village');
      await win.getByRole('button', { name: 'Search', exact: true }).click();
      await win.locator('.inline-image-list button').nth(29).waitFor();
      const wide = await d.evaluate(() => ({ page: document.documentElement.scrollWidth, window: innerWidth, body: (({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector('.aw-body')) }));
      if (wide.page > wide.window + 1 || wide.body > 1) throw Error('The results run off a phone screen: ' + JSON.stringify(wide));
      await axe(d, 'Stock pictures, results at 390');
      await shot(d, 'stock-3-results-390');
      await d.close();
      // Its admins turn it off in Rules: the tab goes, and the server refuses as well.
      await p.goto(`${BASE}/org-admin?tab=rules`);
      const rule = p.getByRole('switch', { name: 'Stock pictures and videos', exact: true });
      await rule.waitFor();
      if (await rule.getAttribute('aria-checked') !== 'true') throw Error('Stock should be on until an organisation turns it off');
      await rule.scrollIntoViewIfNeeded();
      await shot(p, 'stock-5-rule-1440');
      await rule.click();
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['orgs/stock-org'].policy?.stock === false, null, { timeout: 10000 }).catch(async () => {
        throw Error('The rule was not saved: ' + await rule.getAttribute('aria-checked') + ' ' + JSON.stringify((await stored(p))['orgs/stock-org']) + ' ' + JSON.stringify(s.errors));
      });
      await p.goto(lesson(s));
      await p.locator('.task-insert').last().waitFor();
      const again = await openWindow(p);
      await again.getByRole('tab', { name: 'Wikimedia Commons', exact: true }).waitFor();
      await p.waitForTimeout(500);
      if (await again.getByRole('tab', { name: 'Stock pictures' }).count()) throw Error('The organisation’s rule did not take stock away');
      const ask = (pg) => pg.evaluate(async () => { const { httpsCallable } = await import('/test/mock/functions.ts'); try { await httpsCallable({}, 'stockSearch')({ words: 'rain', page: 1, kind: 'all' }); return 'answered'; } catch (e) { return e.code; } });
      if (await ask(p) !== 'functions/permission-denied') throw Error('The callable answered although the rule is off');
      const l = await session(b, { as: 'Mia' });
      await PUT(l.p, 'admin/stock', KEYED);
      if (await ask(l.p) !== 'functions/permission-denied') throw Error('The callable answered a learner');
      s.errors.push(...l.errors);
      await l.ctx.close();
      return s;
    },
    'Stock videos: find one in the Media Editor, add it, and its credit is in the finished video’s details': async (b) => {
      const s = await session(b), p = s.p;
      await guard(s.ctx, s.errors);
      await p.setViewportSize({ width: 1440, height: 900 });
      const openAdd = async () => {
        await p.getByRole('button', { name: 'Choose from My Files', exact: true }).click();
        const win = p.getByRole('dialog', { name: 'Add a video, picture or sound' });
        await win.waitFor();
        return win;
      };
      await p.evaluate(() => sessionStorage.setItem('ll.anyway.Media Editor', '1')); // so the 390 px look keeps the window
      await p.goto(`${BASE}/media/video/new`);
      let win = await openAdd();
      if (await win.getByText('Stock videos and pictures', { exact: true }).count()) throw Error('Stock shows with no key');
      await PUT(p, 'admin/stock', KEYED);
      await win.getByText('Stock videos and pictures', { exact: true }).click();
      const kinds = (await win.getByRole('radio').allInnerTexts()).map((x) => x.trim()).join();
      if (kinds !== 'Videos,Photos,Drawings') throw Error('What it can look for: ' + kinds);
      const box = win.getByLabel('Search stock videos and pictures');
      await box.fill('rain');
      await box.press('Enter');
      const tiles = win.locator('.inline-image-list button');
      await tiles.nth(11).waitFor();
      if (await tiles.first().locator('.ps-time').innerText() !== '0:08') throw Error('A video says how long it is');
      await axe(p, 'Stock videos, results at 1440');
      await shot(p, 'stock-6-videos-1440');
      await p.setViewportSize({ width: 390, height: 844 });
      await axe(p, 'Stock videos, results at 390');
      await shot(p, 'stock-7-videos-390');
      await p.setViewportSize({ width: 1440, height: 900 });
      // No room: the reason shows, the window stays and nothing is added.
      await p.evaluate(() => localStorage.setItem('mockStockCopy', 'space'));
      await tiles.first().click();
      await win.getByRole('alert').filter({ hasText: 'You may not have enough space left' }).waitFor();
      await p.evaluate(() => localStorage.removeItem('mockStockCopy'));
      await tiles.first().click();
      await win.waitFor({ state: 'detached', timeout: 30000 }).catch(async () => {
        const kept = Object.entries(await stored(p)).filter(([k]) => k.startsWith('videoAssets/')).map(([k, v]) => [k, v.ready, v.size]);
        throw Error('The window stayed open: ' + JSON.stringify([await win.locator('.pic-search').innerText().then((x) => x.slice(0, 300)), await p.evaluate(() => window.__stockAsked.slice(-2)), kept, s.errors]));
      });
      await p.locator('.sx-tl .sx-clip').first().waitFor();
      await p.locator('.vx-credit', { hasText: 'via Pixabay. Source: https://pixabay.com/videos/stand-in-300/' }).waitFor();
      await shot(p, 'stock-8-clip-1440');
      const kept = await p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^videoAssets\/stock_[^/]+$/.test(k) && v.ready));
      if (kept.length !== 1 || !kept[0][1].credit.includes('Pixabay Content License')) throw Error('One file, with its credit: ' + JSON.stringify(kept));
      // The finished video has the credit in its details, and it can be copied.
      await p.getByLabel('Video name').fill('Rainy day');
      await p.getByRole('button', { name: 'Finish', exact: true }).click();
      const w = p.getByRole('dialog', { name: 'Finish the video' });
      await w.waitFor();
      if (!await w.getByLabel(/Add to My Files/).isChecked()) await w.getByLabel(/Add to My Files/).click();
      if (await w.getByLabel(/Download a copy/).isChecked()) await w.getByLabel(/Download a copy/).click();
      await w.getByRole('button', { name: 'Make the video' }).click();
      await p.locator('.ed-note', { hasText: 'Your video is ready.' }).waitFor({ timeout: 90000 });
      const made = await p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^users\/teacher1\/archive\/[^/]+$/.test(k) && v.videoProject).map(([, v]) => v));
      const film = made.find((v) => v.name === 'Rainy day');
      if (film?.credits?.length !== 1 || film.credits[0] !== kept[0][1].credit) throw Error('The finished video’s credits: ' + JSON.stringify(film?.credits));
      await p.goto(`${BASE}/my-files?show=files`);
      const row = p.locator('[data-sel]').filter({ hasText: 'Rainy day' }).first();
      await row.click();
      if (!await p.locator('.ma-credits').count()) await p.getByRole('button', { name: 'Details', exact: true }).click();
      await p.locator('.ma-credits li', { hasText: 'via Pixabay' }).waitFor();
      await p.getByRole('button', { name: 'Copy the credits', exact: true }).waitFor();
      await p.locator('.ma-credits').scrollIntoViewIfNeeded();
      await axe(p, 'A finished video’s credits');
      await shot(p, 'stock-9-credits-1440');
      // A recording has none of this.
      await p.goto(`${BASE}/media/recording/new`);
      await p.locator('.rs-art').first().waitFor();
      if (await p.getByText(/stock/i).count()) throw Error('Recording mode must not offer stock');
      return s;
    },
  };
};
