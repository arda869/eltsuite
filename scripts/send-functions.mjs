// Sends the server functions to Firebase: node scripts/send-functions.mjs <log file> <what to send>
// Google allows only so many updates, and so much processor, at once. It can refuse a few functions out of a hundred,
// and sending all of them again makes that worse. So another go sends only the functions that were refused.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const GOES = 5;
const GROUP = 40; // at once: about a hundred and forty together went past Google's limit

/** The functions a log says were not updated, or whose access or schedule was not set. */
export function refused(log) {
  const plain = log.replace(/\x1b\[[0-9;]*m/g, '');
  const names = new Set();
  for (const m of plain.matchAll(/Failed to [a-z ]*?function (\w+) in region/g)) names.add(m[1]);
  for (const m of plain.matchAll(/^(?:\S+Z )?\s+(\w+)\([a-z]+-[a-z]+\d\)\s*$/gm)) names.add(m[1]);
  return [...names].sort();
}

/** The functions a log says were updated or made. */
export function confirmed(log) {
  const plain = log.replace(/\x1b\[[0-9;]*m/g, '');
  return new Set([...plain.matchAll(/functions\[(\w+)\([a-z]+-[a-z]+\d\)\] Successful (?:update|create) operation/g)].map((m) => m[1]));
}

/** What one go still leaves to send, or nothing when the log doesn't say. */
function left(group, log) {
  const names = new Set(refused(log));
  // Firebase can stop before it lists what went wrong. What it never confirmed goes again.
  if (group.length > 1 || group[0] !== 'functions') {
    const done = confirmed(log);
    for (const one of group) if (!done.has(one.replace('functions:', ''))) names.add(one.replace('functions:', ''));
  }
  return [...names].sort().map((n) => `functions:${n}`);
}

/** Sends until Firebase confirms it all, a group at a time. `run(targets)` gives back the log of one go. */
export async function sendAll(targets, { run, wait, warn, goes = GOES, size = GROUP }) {
  let next = targets.split(',');
  for (let go = 1; go <= goes; go++) {
    const again = new Set();
    for (let at = 0; at < next.length; at += size) {
      const group = next.slice(at, at + size);
      const log = await run(group.join(','));
      if (log.includes('Deploy complete!')) continue;
      const names = left(group, log);
      warn(`Go ${go} of ${goes}: not updated: ${names.map((n) => n.replace('functions:', '')).join(', ') || 'Firebase did not say which'}.`);
      for (const one of names.length ? names : group) again.add(one);
    }
    if (!again.size) return true;
    next = [...again];
    if (go < goes) await wait();
  }
  return false;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, targets] = process.argv.slice(2);
  if (!file || !targets) throw Error('Say where the log goes and what to send.');
  const run = (only) =>
    new Promise((done, fail) => {
      let log = '';
      const child = spawn('npx', ['--yes', 'firebase-tools@14', 'deploy', '--only', only, '--project', 'lesson-lit', '--non-interactive', '--force'], { stdio: ['ignore', 'pipe', 'pipe'] });
      for (const out of [child.stdout, child.stderr]) {
        out.setEncoding('utf8');
        out.on('data', (text) => { log += text; process.stdout.write(text); });
      }
      child.on('error', fail);
      // A go that Firebase ends with an error is never taken as complete.
      child.on('close', (code) => { writeFileSync(file, log); done(code === 0 ? log : log.replaceAll('Deploy complete!', '')); });
    });
  const ok = await sendAll(targets, { run, wait: () => new Promise((r) => setTimeout(r, 120_000)), warn: (text) => console.log(`::warning::${text}`) });
  if (!ok) process.exitCode = 1;
}
