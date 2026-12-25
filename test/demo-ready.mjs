// Opens the demo and waits until it stays put. A test server that has only just started reloads the page once,
// when it has finished getting its packages ready, and a test already at work would lose its page.
export async function demoReady(page, address) {
  await page.goto(address, { timeout: 120000 });
  const done = () => page.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
  for (let tries = 0; tries < 6; tries++) {
    try {
      await done();
      await page.evaluate(() => { window.__stayed = true; });
      await page.waitForLoadState('networkidle', { timeout: 60000 });
      await page.waitForTimeout(1000);
      if (await page.evaluate(() => !!window.__stayed && !!window.__mockDone)) return page.evaluate(() => JSON.parse(localStorage.mockdemo));
    } catch (e) { if (!/context was destroyed|navigation/i.test(e.message)) throw e; }
  }
  throw Error('The demo never settled: ' + address);
}
