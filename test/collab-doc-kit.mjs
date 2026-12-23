// Opens a new Collab document in a real browser with Firebase simulated (test/mock), for the browser
// tests of its Word features. The caller gives the port; a server of our own is started and stopped.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

export const T = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) });
export const P = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? T(x) : x)) });
export const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };

export async function collabDoc(port, run, opts = {}) {
  const base = 'http://127.0.0.1:' + port, SHOTS = process.env.SHOTS, up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
  assert.ok(process.env.REUSE || !(await up()), `port ${port} is free`);
  const server = process.env.REUSE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  let browser;
  try {
    for (let i = 0; i < 240 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
    browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: opts.args });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true }), errors = globalThis.__errors = [];
    const d = await ctx.newPage();
    d.setDefaultTimeout(Number(process.env.SLOW) || 30000); d.setDefaultNavigationTimeout(180000); d.on('pageerror', (e) => errors.push(process.env.STACK ? e.stack : e.message));
    const shot = async (name, clip) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await d.waitForTimeout(500); await d.screenshot({ path: `${SHOTS}/${name}.png`, ...(clip ? { clip } : {}) }); } };
    const menuPick = async (top, ...path) => {
      await d.getByRole('menuitem', { name: top, exact: true }).click();
      for (const [i, name] of path.entries()) {
        const menu = d.locator('.document-menu-popup').last();
        await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).click();
        if (i < path.length - 1) await d.locator('.document-submenu').nth(i).waitFor();
      }
    };
    await d.goto(base + '/dev.html?seed&as=teacher');
    await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
    await d.waitForTimeout(500);
    await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
    await d.locator('text=+ New').first().click({ timeout: 120000 });
    await d.click('[role=menuitem]:has-text("Collab document")');
    await d.waitForURL(/\/doc\//);
    const ready = () => d.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 });
    await ready(); await d.waitForLoadState('networkidle').catch(() => {}); await d.reload(); await ready();
    await d.locator('.ProseMirror').click(); await d.waitForTimeout(1200);
    const editor = (f, arg) => d.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
    const setDoc = async (...content) => { await editor((e, c) => { e.commands.setContent({ type: 'doc', content: c }); }, content); await d.waitForTimeout(500); };
    await run({ d, ctx, base, errors, shot, menuPick, ready, editor, setDoc, pane: d.locator('.cd-panes > .task-side'), json: () => editor((e) => e.getJSON()) });
    assert.deepEqual(errors, [], 'no page errors');
  } catch (e) { if (globalThis.__errors?.length) console.error('page errors:', globalThis.__errors); throw e;
  } finally {
    await browser?.close();
    if (server) try { process.kill(-server.pid); } catch { /* gone */ }
  }
}
