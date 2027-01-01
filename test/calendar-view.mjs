/** Another view of the calendar: on a phone from the button at the top right, on a larger screen from the row of views. */
export async function calendarView(p, name) {
  const top = p.locator('.ttb-top-view'), radio = p.getByRole('radio', { name, exact: true });
  const touch = await p.evaluate(() => navigator.maxTouchPoints > 0), press = (l) => (touch ? l.tap() : l.click());
  await p.locator('.ttb-top-view, .ttb-views').first().waitFor();
  if (await top.count()) { if ((await top.innerText()).trim() === name) return; await press(top); await press(radio); await p.locator('.ttb-views-sheet').waitFor({ state: 'detached' }); } else await press(radio);
}
