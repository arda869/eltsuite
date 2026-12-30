// “Make a listening” and “Make a song” (src/media/make): the few steps every journey through them shares.

export const maker = (p, name) => p.getByRole('dialog', { name, exact: true });
export const main = (d, name) => d.getByRole('button', { name, exact: true });
export const line = (d, n) => d.getByRole('textbox', { name: `Line ${n}`, exact: true });
/** The button at the start of a line, with who says it: opens that line's settings. */
export const lineSettings = (d, n) => d.getByRole('button', { name: new RegExp(`^Settings for line ${n}, `) });
/** Words of their own in place of a draft: straight to the second step. */
export async function ownScript(d, text) {
  await d.getByRole('button', { name: 'I have my own script', exact: true }).click();
  await d.getByRole('textbox', { name: 'Your script', exact: true }).fill(text);
  await main(d, text.trim() ? 'Use this script' : 'Start with an empty script').click();
  await line(d, 1).waitFor();
}
export async function ownLyrics(d, text) {
  await d.getByRole('button', { name: 'I have my own lyrics', exact: true }).click();
  await d.getByRole('textbox', { name: 'Your lyrics', exact: true }).fill(text);
  await main(d, 'Use these lyrics').click();
  await d.getByRole('textbox', { name: 'Lyrics', exact: true }).waitFor();
}
export async function choose(p, d, name, option) {
  await d.getByRole('button', { name, exact: true }).click();
  // A list under its button, or on a phone a sheet.
  await p.locator('.sel-list:visible, .pho-sheet.pick').getByRole('option', { name: option, exact: true }).click();
}
export const more = (d, name = 'More settings') => d.getByRole('button', { name, exact: true }).click();
/** Every line has its voice and the last step is open. */
export const listening = (d) => d.getByRole('textbox', { name: 'Name', exact: true }).waitFor({ timeout: 60000 });
export const plays = async (p, d) => { await d.locator('.mp-play').click(); await p.waitForFunction(() => { const t = document.querySelector('.mks .mp-now')?.textContent ?? ''; return t && !/^0:00/.test(t); }); if (await d.getByRole('button', { name: /^Pause/ }).count()) await d.locator('.mp-play').click(); };
