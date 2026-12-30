/** The page on the first device of “As a learner” (src/devices), once its lesson is there: a Playwright frame. */
export async function onDevice(page, n = 0, timeout = 90000) {
  const device = page.locator('.dv-device iframe').nth(n);
  await device.waitFor({ timeout });
  const frame = await (await device.elementHandle()).contentFrame();
  await frame.locator('h1.task-title, .deck-page').first().waitFor({ timeout });
  return frame;
}
