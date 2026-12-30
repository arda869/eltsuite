// A recording a colleague shared: its page shows the whole player on a phone and a computer. A player with nothing under
// it to hold it open once shrank to its Play button.
export const sharedRecordingJourneys = {
  'A recording a colleague shared: its player fills its card, on a phone and a computer': async (s, base) => {
    const p = s.p;
    for (const [width, height] of [[390, 844], [320, 640], [1280, 800]]) {
      await p.setViewportSize({ width, height });
      await p.goto(base + '/dev.html?as=teacher&seed&colleagues');
      await p.waitForFunction(() => window.__mockDone && localStorage.mockdemo);
      await p.evaluate(() => { history.pushState({}, '', '/s/sh-songs'); dispatchEvent(new PopStateEvent('popstate')); });
      const player = p.locator('.shv .mp'), row = player.locator('.mp-row');
      await row.waitFor(); await player.locator('.mp-time').first().filter({ hasText: /\d:\d\d/ }).waitFor();
      if (await player.locator('.mp-error').count()) throw Error('The test’s sound doesn’t play, and its message holds the player open');
      const at = async (l) => l.boundingBox(), card = await at(p.locator('.shv .sp-media')), box = await at(player);
      if (box.width < Math.min(card.width - 48, 600)) throw Error(`At ${width} px the player is ${Math.round(box.width)} px wide in a card of ${Math.round(card.width)}`);
      const name = await at(player.locator('.mp-title')), time = await at(player.locator('.mp-time').first());
      if (name.width < 60) throw Error(`At ${width} px the recording’s name has no room`);
      if (name.x + name.width > time.x + 1) throw Error(`At ${width} px the recording’s name is under its length`);
    }
  },
};
