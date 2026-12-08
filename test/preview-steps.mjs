// Before screenshots for the December design work (PR #408): the real lesson editor in Classes, every window
// opened from AI tools, More and the task toolbar, class settings, new class, and Resource Hub (Discover,
// an activity, Adapt, the editor). Desktop 1440 × 900, then the editor and the Hub on a phone.
export default async function steps({ p, shot, say, demo, BASE }) {
  const t0 = Date.now();
  const late = () => Date.now() - t0 > 18 * 60 * 1000;
  const { classId, itemId } = demo;
  const safe = (s) => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40).toLowerCase() || 'x';
  const SKIP = /delete|remove|sign out|leave|end |archive|reset|clear|discard|print|download|export|share|publish|send|start teaching|teach live|video|copy link|install/i;
  const wait = (ms) => p.waitForTimeout(ms);
  const open = async (path) => { await p.goto(BASE + path, { timeout: 30000 }); await wait(2500); };
  const close = async () => {
    await p.keyboard.press('Escape').catch(() => {}); await wait(250);
    for (const sel of ['.win-x', 'button[aria-label="Close"]', 'dialog[open] button:has-text("Close")']) {
      const b = p.locator(sel).first();
      if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 1500 }).catch(() => {}); await wait(250); }
    }
  };
  const dialogOpen = () => p.evaluate(() => !!document.querySelector('dialog[open], .scrim, [role=dialog], .win'));
  const step = async (name, fn) => { if (late()) return say('OUT OF TIME', name); try { await fn(); } catch (e) { say('STEP', name, 'failed:', e.message.split('\n')[0]); await close(); } };
  const editor = `/class/${classId}/lesson/${itemId}`;

  await step('editor', async () => {
    await open(editor);
    await shot('classes-editor');
    const paper = p.locator('button[title*="aper" i], button[aria-label*="aper" i]').first();
    if (await paper.isVisible().catch(() => false)) { await paper.click(); await wait(1500); await shot('classes-editor-paper'); await paper.click().catch(() => {}); await wait(800); }
  });

  // Everything in AI tools and More.
  for (const [menu, opener] of [['ai-tools', 'details.lesson-support-tools > summary'], ['more', 'button[aria-label^="More"]']]) {
    await step(menu, async () => {
      await open(editor);
      await p.locator(opener).first().click(); await wait(600);
      await shot(`menu-${menu}`);
      const items = await p.evaluate((m) => {
        const root = m === 'ai-tools' ? document.querySelector('details.lesson-support-tools') : document.querySelector('[role=menu]') ?? document.body;
        return [...(root?.querySelectorAll('button, [role=menuitem]') ?? [])].map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter((t) => t && t.length < 80);
      }, menu);
      say(menu, 'items:', items.join(' | '));
      for (const label of items) {
        if (late() || SKIP.test(label)) continue;
        await open(editor);
        await p.locator(opener).first().click(); await wait(500);
        const b = p.getByRole('button', { name: label, exact: true }).or(p.getByRole('menuitem', { name: label, exact: true })).first();
        if (!(await b.isVisible().catch(() => false))) continue;
        await b.click({ timeout: 3000 }).catch(() => {}); await wait(1500);
        if (await dialogOpen()) await shot(`${menu}-${safe(label)}`);
        await close();
      }
    });
  }

  // The task toolbar: every button that opens a window.
  await step('toolbar', async () => {
    await open(editor);
    const titles = await p.evaluate(() => [...document.querySelectorAll('button[title]')].filter((b) => b.closest('[role=toolbar], .tb, .toolbar, .editor-toolbar')).map((b) => b.title).filter((t) => t && !/^(bold|italic|underline|strike|undo|redo|heading|bullet|numbered|align|colour|color|highlight|indent|outdent)/i.test(t)));
    say('toolbar titles:', titles.join(' | '));
    for (const t of [...new Set(titles)]) {
      if (late() || SKIP.test(t)) continue;
      await open(editor);
      const b = p.locator(`button[title="${t.replace(/"/g, '\\"')}"]`).first();
      if (!(await b.isVisible().catch(() => false))) continue;
      await b.click({ timeout: 3000 }).catch(() => {}); await wait(1200);
      if (await dialogOpen()) await shot(`toolbar-${safe(t)}`);
      else await shot(`toolbar-${safe(t)}-popover`);
      await close();
    }
  });

  await step('class settings', async () => {
    await open(`/class/${classId}`);
    await shot('class-page');
    await p.getByRole('button', { name: /class settings/i }).first().click({ timeout: 4000 }); await wait(1200);
    await shot('class-settings');
    for (const sec of ['How it looks', 'Online meeting', 'Live lessons', 'People', 'Writing']) {
      const h = p.getByText(sec, { exact: true }).first();
      if (await h.isVisible().catch(() => false)) { await h.scrollIntoViewIfNeeded(); await wait(300); await shot(`class-settings-${safe(sec)}`); }
    }
    await close();
  });

  await step('new class', async () => {
    await open('/classes');
    await p.getByRole('button', { name: /new class|make a class/i }).first().click({ timeout: 4000 }); await wait(1200);
    await shot('new-class');
    await close();
  });

  await step('hub', async () => {
    await open('/resource-hub');
    await shot('hub-discover');
    await p.screenshot({ path: 'preview-out/hub-discover-full.png', fullPage: true });
    const card = p.locator('a[href*="/resource-hub/"], [data-resource-id], .rh-card').first();
    await card.click({ timeout: 5000 }); await wait(2500);
    await shot('hub-detail');
    const adapt = p.getByRole('button', { name: /adapt/i }).first();
    if (await adapt.isVisible().catch(() => false)) { await adapt.click(); await wait(1500); await shot('hub-adapt'); await close(); }
  });

  await step('hub editor', async () => {
    await open('/resource-hub/admin');
    await shot('hub-admin');
    const first = p.locator('a[href^="/resource-hub/admin/"]').first();
    if (await first.isVisible().catch(() => false)) { await first.click(); await wait(3000); await shot('hub-editor'); }
  });

  await step('phone', async () => {
    await p.setViewportSize({ width: 390, height: 844 });
    await open(editor); await shot('phone-classes-editor');
    await open('/resource-hub'); await shot('phone-hub-discover');
    await p.setViewportSize({ width: 1440, height: 900 });
  });
  say('done in', Math.round((Date.now() - t0) / 1000), 's');
}
