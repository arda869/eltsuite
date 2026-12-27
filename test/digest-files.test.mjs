// The job that sends class emails and notifications runs copies of the scripts in a folder of its own. Every file they
// import, and every file those import, must be there, or the job stops before it sends anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const job = readFileSync(join(root, '.github/workflows/digest.yml'), 'utf8');

test('the notification job copies every file its scripts import', () => {
  const temp = mkdtempSync(join(tmpdir(), 'digest-'));
  try {
    assert.match(job, /cp scripts\/\*\.mjs "\$RUNNER_TEMP\/d\/"/); assert.match(job, /cp -r functions "\$RUNNER_TEMP\/functions"/);
    mkdirSync(join(temp, 'd'));
    for (const f of readdirSync(join(root, 'scripts'))) if (f.endsWith('.mjs')) cpSync(join(root, 'scripts', f), join(temp, 'd', f));
    cpSync(join(root, 'functions'), join(temp, 'functions'), { recursive: true, filter: (f) => !f.includes('node_modules') });
    const run = [...job.matchAll(/node ([\w-]+\.mjs)/g)].map((m) => m[1]);
    assert.ok(run.includes('mail.mjs') && run.includes('push.mjs'), 'the job no longer runs the emails or the notifications');
    const seen = new Set(), todo = run.map((f) => join(temp, 'd', f)), missing = [];
    while (todo.length) {
      const file = todo.pop(); if (seen.has(file)) continue; seen.add(file);
      if (!existsSync(file)) { missing.push(relative(temp, file)); continue; }
      if (!/\.m?js$/.test(file)) continue;
      for (const m of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(resolve(dirname(file), m[1]));
    }
    // Built by the job from src/lib/repeat.ts.
    assert.deepEqual(missing.filter((f) => f !== join('d', 'repeat.mjs')), []);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
