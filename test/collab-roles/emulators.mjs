// The emulators for test/collab-roles-ui.mjs: the real rules, and the real functions that decide who may open a document
// and save what somebody suggests.
// They run from a folder of their own outside the repository and never reach a live project.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT = 'demo-collab-roles', PORTS = { auth: 6351, firestore: 6352, database: 6353, functions: 6354 };
export async function startEmulators(log = 'ignore') {
  const root = fileURLToPath(new URL('../..', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'collab-roles-'));
  mkdirSync(join(dir, 'functions'));
  for (const f of ['firestore.rules', 'database.rules.json']) copyFileSync(join(root, f), join(dir, f));
  symlinkSync(realpathSync(join(root, 'functions/node_modules')), join(dir, 'functions/node_modules'));
  writeFileSync(join(dir, 'functions/package.json'), JSON.stringify({ name: 'collab-roles', type: 'module', main: 'index.js', engines: { node: '22' }, dependencies: { 'firebase-admin': '*', 'firebase-functions': '*' } }));
  const from = (f) => JSON.stringify(new URL(`../../functions/collab/${f}`, import.meta.url).href);
  writeFileSync(join(dir, 'functions/index.js'), `import { initializeApp } from 'firebase-admin/app';\ninitializeApp();\nexport * from ${from('access.js')};\nexport * from ${from('link.js')};\nexport * from ${from('suggest.js')};\nexport * from ${from('deleted.js')};\n`);
  writeFileSync(join(dir, 'firebase.json'), JSON.stringify({
    firestore: { rules: 'firestore.rules' }, database: { rules: 'database.rules.json' }, functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22' }],
    emulators: { ...Object.fromEntries(Object.entries(PORTS).map(([k, port]) => [k, { host: '127.0.0.1', port }])), hub: { port: 6355 }, logging: { port: 6356 }, ui: { enabled: false }, singleProjectMode: false },
  }));
  const child = spawn('npx', ['--yes', 'firebase-tools@14', 'emulators:start', '--only', 'functions,firestore,database,auth', '--project', PROJECT], { cwd: dir, detached: true, stdio: ['ignore', log, log] });
  // The emulators write everything they do to logs beside them, gigabytes in an hour.
  const tidy = setInterval(() => { for (const f of ['firebase', 'firestore', 'database']) if (existsSync(join(dir, `${f}-debug.log`))) truncateSync(join(dir, `${f}-debug.log`)); }, 30000);
  const stop = () => { clearInterval(tidy); try { process.kill(-child.pid, 'SIGINT'); } catch { /* gone */ } setTimeout(() => rmSync(dir, { recursive: true, force: true }), 4000).unref?.(); };
  for (let i = 0; i < 240; i++) {
    const up = await fetch('http://127.0.0.1:6355/emulators').then((r) => r.json(), () => null);
    if (up?.functions && up?.database && up?.firestore && up?.auth) return stop;
    await new Promise((r) => setTimeout(r, 500));
  }
  stop();
  throw Error('The emulators did not start.');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const stop = await startEmulators('inherit'); console.log('EMULATORS READY'); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); setTimeout(() => process.exit(0), 5000); }); setInterval(() => {}, 1e6); }
