// What the checks of Collab's text features share (test/collab-text-*-ui.mjs): the app with Firebase simulated, a new
// document, and short ways to reach its menus, its pane, its text and its print.
// COLLAB_TEXT_PORT changes the port; SHOTS=<folder> takes pictures at 2x.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.COLLAB_TEXT_PORT || '5940', base = 'http://127.0.0.1:' + port, SHOTS = process.env.SHOTS;
export const T = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) });
export const P = (text, attrs = {}) => ({ type: 'paragraph', attrs, content: typeof text === 'string' ? (text ? [T(text)] : []) : text });
export const H = (level, text, attrs = {}) => ({ type: 'heading', attrs: { level, ...attrs }, content: [T(text)] });
export const LONG = 'Markets are places where people meet as well as shop. In many towns the weekly market is the busiest day of all, and stallholders know their regular customers by name. ';
export const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };

export async function withDocument(run) {
  const server = process.env.COLLAB_TEXT_LIVE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  let browser;
  try {
    for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
    browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true }), errors = [];
    // The print window prints nothing here: it stays open to be read.
    await ctx.addInitScript(() => { window.print = () => { window.__printed = true; }; });
    const d = await ctx.newPage();
    d.setDefaultTimeout(30000); d.setDefaultNavigationTimeout(180000); d.on('pageerror', (e) => errors.push(e.message));
    await d.goto(base + '/dev.html?seed&as=teacher');
    await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
    await d.waitForTimeout(500);
    await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
    await d.locator('text=+ New').first().click({ timeout: 120000 });
    await d.click('[role=menuitem]:has-text("Collab document")');
    await d.waitForURL(/\/doc\//);
    const ready = () => d.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 });
    await ready(); await d.waitForLoadState('networkidle').catch(() => {}); await d.reload(); await ready();
    await d.locator('.cd-host .ProseMirror').click(); await d.waitForTimeout(1200);
    const editor = (f, arg) => d.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
    const pane = d.locator('.cd-panes > .task-side');
    const kit = {
      d, ctx, base, editor, pane, errors, ready, text: pane.getByRole('group', { name: 'Text settings', exact: true }),
      shot: async (name, page = d) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } },
      set: async (content) => { await d.evaluate((c) => document.querySelector('.cd-host .ProseMirror').editor.commands.setContent({ type: 'doc', content: c }), content); await d.waitForTimeout(700); },
      menu: async (top, ...path) => {
        await d.getByRole('menuitem', { name: top, exact: true }).click();
        for (const [i, name] of path.entries()) {
          const menu = d.locator('.document-menu-popup').last();
          await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).click();
          if (i < path.length - 1) await d.locator('.document-submenu').nth(i).waitFor();
        }
      },
      // Puts the cursor (or a selection) in the text by its words.
      at: async (words, len = 0) => { await editor((e, [w, n]) => { let at = -1; e.state.doc.descendants((x, p) => { if (at < 0 && x.isTextblock) { const i = x.textContent.indexOf(w); if (i >= 0) { let left = i, pos = p + 1; x.forEach((c, off) => { if (left < 0) return; const l = c.isText ? c.text.length : 0; if (left <= l && c.isText) { pos = p + 1 + off + left; left = -1; } else left -= l; }); at = pos; } } }); if (at < 0) throw new Error('No “' + w + '” in the text'); e.chain().setTextSelection(n ? { from: at, to: at + n } : at).focus().run(); }, [words, len]); await d.waitForTimeout(150); },
      css: (selector, prop) => d.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [selector, prop]),
      print: async () => { const [w] = await Promise.all([ctx.waitForEvent('page'), kit.menu('File', 'Print').catch(() => kit.menu('File', 'Print (all tabs)'))]); await w.waitForFunction(() => window.__printed, null, { timeout: 60000 }).catch(() => {}); return w; },
      word: async () => { const [f] = await Promise.all([d.waitForEvent('download', { timeout: 90000 }), kit.menu('File', 'Download', 'Word document (.docx)')]); const { default: JSZip } = await import('jszip'); const { readFile } = await import('node:fs/promises'); return JSZip.loadAsync(await readFile(await f.path())); },
    };
    await run(kit);
    assert.deepEqual(errors, [], 'no errors on the page');
  } catch (e) {
    // A picture of where it stopped, when pictures are asked for.
    for (const [i, p] of (browser?.contexts()[0]?.pages() ?? []).entries()) if (SHOTS) await p.screenshot({ path: `${SHOTS}/failed-${i}.png` }).catch(() => {});
    throw e;
  } finally {
    await browser?.close().catch(() => {});
    if (server) try { process.kill(-server.pid); } catch { /* gone */ }
  }
}
