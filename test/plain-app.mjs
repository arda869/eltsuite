import { spawn } from 'node:child_process';

/** The app against its Firebase stand-ins: the one at STYLE_BASE, or one of its own on this port. */
export async function app(port) {
  if (process.env.STYLE_BASE) return { base: process.env.STYLE_BASE, stop: () => {} };
  const base = `http://localhost:${port}`;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 240; i++) {
    if (await fetch(`${base}/dev.html`).then((r) => r.ok, () => false)) break;
    await new Promise((done) => setTimeout(done, 500));
  }
  return { base, stop: () => { try { process.kill(-server.pid); } catch { server.kill(); } } };
}
