// node --test test/remove-standalone-tasks-workflow.test.mjs
//
// .github/workflows/remove-standalone-tasks.yml deletes teachers' old standalone tasks from the live
// site, so this pins what must never drift: it starts only by hand and only from main, left unticked
// it can only preview, the deploy key is in one step and always removed, the script's result is the
// step's result, and a delete is followed by the check (which goes by what the step before it was
// asked to do, not by the box a second time). The steps' own shell is run here with a stand-in for
// node, so nothing reaches Firebase.
//
// It also reads scripts/remove-standalone-tasks.mjs as text and pins the two places where it can change
// the database, and that both checks stay in the pull request checks.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const text = readFileSync(new URL('../.github/workflows/remove-standalone-tasks.yml', import.meta.url), 'utf8');
const SCRIPT = 'scripts/remove-standalone-tasks.mjs';

// The file is plain enough to read by its indentation: top-level blocks, then each step's keys.
const block = (key) => {
  const lines = text.split('\n');
  const from = lines.indexOf(`${key}:`);
  assert.notEqual(from, -1, `The workflow has no ${key}: block.`);
  const rest = lines.slice(from + 1);
  const to = rest.findIndex((l) => /^\S/.test(l));
  return rest.slice(0, to === -1 ? rest.length : to).filter((l) => l.trim() && !l.trim().startsWith('#'));
};
const unquote = (v) => v.replace(/^'(.*)'$/, '$1');
const steps = (() => {
  const lines = text.split('\n');
  const from = lines.indexOf('    steps:');
  assert.notEqual(from, -1, 'The workflow has no steps.');
  const found = [];
  for (const line of lines.slice(from + 1)) {
    if (line.startsWith('      - ')) found.push(['        ' + line.slice(8)]);
    else if (line.startsWith('        ') || line.trim() === '') found.at(-1).push(line);
    else if (!line.startsWith('      #')) break;
  }
  return found.map((own) => {
    const step = {};
    for (let i = 0; i < own.length; i++) {
      const m = /^ {8}([a-z-]+):(?: (.*))?$/.exec(own[i]);
      if (!m) continue;
      if (m[2] !== undefined && m[2] !== '|') {
        step[m[1]] = unquote(m[2]);
        continue;
      }
      const under = [];
      while (i + 1 < own.length && (own[i + 1].startsWith('          ') || own[i + 1].trim() === '')) under.push(own[++i].slice(10));
      step[m[1]] = m[1] === 'run' ? under.join('\n') : Object.fromEntries(under.filter(Boolean).map((l) => [l.slice(0, l.indexOf(': ')), unquote(l.slice(l.indexOf(': ') + 2))]));
    }
    return step;
  });
})();
const named = (name) => {
  const step = steps.find((s) => s.name === name);
  assert.ok(step, `The workflow has no step called “${name}”.`);
  return step;
};
const prepare = named('Prepare existing Firebase deployment credentials');
const act = named('Preview or delete old standalone tasks');
const check = named('Check nothing is left');
const tidy = named('Remove temporary credentials');

// A step's shell, run the way GitHub runs it (bash -e), in a folder of its own.
function shell(step, env = {}, { stub } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'remove-standalone-tasks-'));
  const bin = join(dir, 'bin');
  const file = join(dir, 'step.sh');
  const summary = join(dir, 'summary.md');
  const output = join(dir, 'output.txt');
  const args = join(dir, 'args.txt');
  writeFileSync(file, step.run);
  writeFileSync(summary, '');
  writeFileSync(output, '');
  spawnSync('mkdir', [bin]);
  // In place of node: it writes down how it was called, says a line each way and ends as it is told.
  writeFileSync(join(bin, 'node'), '#!/usr/bin/env bash\nprintf \'%s\\n\' "$*" >> "$STUB_ARGS"\necho "a line of counts"\necho "a line about stopping" >&2\nexit "${STUB_EXIT:-0}"\n');
  chmodSync(join(bin, 'node'), 0o755);
  const r = spawnSync('bash', ['-e', file], {
    cwd: dir,
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir, RUNNER_TEMP: dir, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, GITHUB_REF: 'refs/heads/main', STUB_ARGS: args, STUB_EXIT: String(stub ?? 0), ...env },
  });
  // What the step told the steps after it (steps.<id>.outputs), as GitHub reads it: name=value lines.
  const outputs = Object.fromEntries(readFileSync(output, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  return { status: r.status, out: r.stdout + r.stderr, dir, key: join(dir, 'firebase-sa.json'), summary: readFileSync(summary, 'utf8'), outputs, calls: existsSync(args) ? readFileSync(args, 'utf8').trim().split('\n') : [] };
}
const done = (...runs) => runs.forEach((r) => rmSync(r.dir, { recursive: true, force: true }));

test('it starts only by hand, only from main, and waits its turn with the deploys', () => {
  assert.deepEqual(block('on').filter((l) => /^ {2}\S/.test(l)), ['  workflow_dispatch:'], 'Nothing but a person may start it: no push, schedule or pull request.');
  const input = block('on').join('\n');
  assert.match(input, /^ {6}delete_tasks:$/m);
  assert.match(input, /^ {8}type: boolean$/m);
  assert.match(input, /^ {8}default: false$/m, 'Left alone, the box is unticked.');
  assert.deepEqual(input.match(/^ {6}\S.*$/gm), ['      delete_tasks:', '      tasks_in_preview:'], 'Two inputs: the box, and the number the preview found.');
  const count = input.slice(input.indexOf('      tasks_in_preview:'));
  assert.match(count, /^ {8}type: string$/m);
  assert.match(count, /^ {8}default: ''$/m, 'Left alone, no number is given, so nothing can be deleted.');
  assert.deepEqual(block('permissions'), ['  contents: read']);
  assert.equal(/\bwrite\b/.test(block('permissions').join()), false);
  assert.deepEqual(block('concurrency'), ['  group: firebase-production', '  cancel-in-progress: false']);
  const jobs = block('jobs');
  assert.equal(jobs.filter((l) => /^ {2}\S/.test(l)).length, 1, 'One job.');
  assert.ok(jobs.includes("    if: github.ref == 'refs/heads/main'"), 'The job runs on main only.');
  assert.ok(jobs.some((l) => /^ {4}timeout-minutes: \d+$/.test(l)), 'The job has a time limit.');
});

test('the steps come in order: the key, the script, the check, and the key removed whatever happened', () => {
  const order = [prepare, act, check, tidy].map((s) => steps.indexOf(s));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(steps.at(-1), tidy, 'Removing the key is the last step.');
  assert.equal(tidy.if, 'always()');
  // The check follows a delete only, and (having no always()) only a delete that succeeded. It
  // goes by what the step before it says it was asked to do, so the two cannot disagree.
  assert.equal(act.id, 'act');
  assert.equal(check.if, "steps.act.outputs.asked == '--confirm'");
  assert.equal(steps.filter((s) => s.id).length, 1, 'One step has a name others can ask about.');
  assert.equal(act.if, undefined);
  assert.equal(prepare.if, undefined);
  // The script is run in those two steps and nowhere else, and each time for counts only.
  const running = steps.filter((s) => s.run?.includes(SCRIPT));
  assert.deepEqual(running, [act, check]);
  for (const step of running) {
    assert.equal(step.env.CLEANUP_SUMMARY_ONLY, '1', 'Counts only: no teacher, task or lesson in the log.');
    assert.equal(step.env.GOOGLE_APPLICATION_CREDENTIALS, '${{ runner.temp }}/firebase-sa.json');
    assert.equal('FIRESTORE_EMULATOR_HOST' in step.env, false);
  }
  assert.deepEqual(steps.filter((s) => s.run?.includes('--confirm')), [act], 'One step can ask for a delete.');
  assert.equal(act.run.match(/--confirm/g).length, 1, 'One place in it can ask for a delete.');
  assert.equal(text.match(/--confirm/g).length, 2, 'Beyond that, --confirm is named only where the check asks whether a delete was run.');
  assert.equal(act.env.DELETE_TASKS, '${{ inputs.delete_tasks }}');
  // The number reaches the shell as a variable, never pasted into its text.
  assert.equal(act.env.TASKS_IN_PREVIEW, '${{ inputs.tasks_in_preview }}');
  assert.equal(text.match(/inputs\.tasks_in_preview/g).length, 1);
  assert.equal(text.match(/inputs\.delete_tasks/g).length, 1);
});

test('the deploy key is in one step, is never printed, and is removed even after a failure', () => {
  assert.equal(text.match(/secrets\./g).length, 1, 'The key is named once.');
  assert.deepEqual(prepare.env, { SERVICE_ACCOUNT: '${{ secrets.FIREBASE_SERVICE_ACCOUNT }}' });
  for (const step of steps.filter((s) => s !== prepare)) assert.equal(JSON.stringify(step).includes('SERVICE_ACCOUNT'), false, 'No other step can read the key.');
  assert.equal(/set -x|xtrace|ACTIONS_STEP_DEBUG|cat [^|\n]*firebase-sa|upload-artifact/.test(text), false, 'Nothing prints or keeps the key.');
  assert.equal(prepare.run.split('\n').filter((l) => l.includes('$SERVICE_ACCOUNT')).every((l) => /^test -n "\$SERVICE_ACCOUNT" \|\| |^printf '%s' "\$SERVICE_ACCOUNT" > "\$RUNNER_TEMP\/firebase-sa\.json"$/.test(l)), true, 'The key is only tested for and written to its file.');

  const key = '{"type":"service_account","private_key":"KEY-THAT-MUST-NOT-BE-PRINTED"}';
  const elsewhere = shell(prepare, { SERVICE_ACCOUNT: key, GITHUB_REF: 'refs/heads/sow/011-checks' });
  assert.equal(elsewhere.status, 1, 'Not on main: stop.');
  assert.equal(existsSync(elsewhere.key), false, 'Not on main: the key is never written.');
  const tag = shell(prepare, { SERVICE_ACCOUNT: key, GITHUB_REF: 'refs/tags/main' });
  assert.equal(tag.status, 1);
  assert.equal(existsSync(tag.key), false);
  const missing = shell(prepare, { SERVICE_ACCOUNT: '' });
  assert.equal(missing.status, 1, 'No key: stop.');
  assert.equal(existsSync(missing.key), false);
  const ready = shell(prepare, { SERVICE_ACCOUNT: key });
  assert.equal(ready.status, 0, ready.out);
  assert.equal(readFileSync(ready.key, 'utf8'), key);
  assert.equal(statSync(ready.key).mode & 0o777, 0o600, 'Only the runner can read the key.');
  for (const r of [elsewhere, tag, missing, ready]) assert.equal(r.out.includes('KEY-THAT-MUST-NOT-BE-PRINTED'), false, 'The key is never printed.');

  // The last step removes that file, and does not mind if it was never written.
  const removed = spawnSync('bash', ['-e', '-c', tidy.run], { encoding: 'utf8', env: { PATH: process.env.PATH, RUNNER_TEMP: ready.dir } });
  assert.equal(removed.status, 0, removed.stderr);
  assert.equal(existsSync(ready.key), false);
  assert.equal(spawnSync('bash', ['-e', '-c', tidy.run], { encoding: 'utf8', env: { PATH: process.env.PATH, RUNNER_TEMP: missing.dir } }).status, 0);
  done(elsewhere, tag, missing, ready);
});

test('left unticked it can only preview; only the ticked box deletes', () => {
  // Everything the box could be mistaken for. Only GitHub's own word for a ticked box deletes.
  for (const value of ['', 'false', 'False', 'TRUE', 'True', '1', 'yes', 'on', ' true', 'true ', 'true\n', '--confirm', 'false --confirm', 'null']) {
    const r = shell(act, { DELETE_TASKS: value });
    assert.equal(r.status, 0, r.out);
    assert.deepEqual(r.calls, [SCRIPT], `With the box as ${JSON.stringify(value)} the script must only preview.`);
    assert.match(r.summary, /^### Preview: nothing is changed$/m);
    assert.deepEqual(r.outputs, { asked: 'preview' }, 'After a preview the check is not run.');
    done(r);
  }
  const unset = shell({ ...act, run: 'unset DELETE_TASKS\n' + act.run });
  assert.deepEqual(unset.calls, [SCRIPT], 'With no box at all the script must only preview.');
  assert.deepEqual(unset.outputs, { asked: 'preview' });
  // A number given with the box unticked changes nothing: it is still a preview.
  const numberOnly = shell(act, { DELETE_TASKS: 'false', TASKS_IN_PREVIEW: '12' });
  assert.deepEqual(numberOnly.calls, [SCRIPT]);
  assert.deepEqual(numberOnly.outputs, { asked: 'preview' });
  done(numberOnly);
  // Ticked, it needs the number the preview found, as plain digits: without it the script never runs.
  for (const value of [undefined, '', ' 12', '12 ', '12\n', '-1', '+1', '1e3', '0x10', 'twelve', '12 --check', '12; true', '$(echo 12)', '1234567890']) {
    const r = shell(act, { DELETE_TASKS: 'true', ...(value === undefined ? {} : { TASKS_IN_PREVIEW: value }) });
    assert.equal(r.status, 1, `With ${JSON.stringify(value)} as the number the step must fail.`);
    assert.deepEqual(r.calls, [], `With ${JSON.stringify(value)} as the number the script must not run.`);
    assert.deepEqual(r.outputs, {}, 'Nothing was run, so nothing is checked.');
    assert.match(r.summary, /^### Nothing was changed$/m);
    done(r);
  }
  const ticked = shell(act, { DELETE_TASKS: 'true', TASKS_IN_PREVIEW: '12' });
  assert.equal(ticked.status, 0, ticked.out);
  assert.deepEqual(ticked.calls, [`${SCRIPT} --confirm --expect=12`]);
  const zero = shell(act, { DELETE_TASKS: 'true', TASKS_IN_PREVIEW: '0' });
  assert.deepEqual(zero.calls, [`${SCRIPT} --confirm --expect=0`]);
  done(zero);
  assert.match(ticked.summary, /^### Delete old standalone tasks$/m);
  // Exactly the value the check step waits for: a delete is always followed by the check.
  assert.deepEqual(ticked.outputs, { asked: '--confirm' });
  // And it is said before the script runs, so a delete that fails half-way has still said so.
  const failed = shell(act, { DELETE_TASKS: 'true', TASKS_IN_PREVIEW: '12' }, { stub: 1 });
  assert.equal(failed.status, 1);
  assert.deepEqual(failed.outputs, { asked: '--confirm' });
  done(failed);
  done(unset, ticked);
});

// The script itself, read as text. What it does to data is proved on the emulator
// (test/remove-standalone-tasks.mjs); this pins the few places where it can do anything at all, so a
// later edit cannot add another way to write without this failing first.
test('the script can change the database in two places only, never builds a path, and both checks stay in the pull request checks', () => {
  const code = readFileSync(new URL(`../${SCRIPT}`, import.meta.url), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  const calls = (names) => code.match(new RegExp(`\\.(${names})\\s*\\(`, 'g')) ?? [];
  // One field cleared, one record deleted. (FieldValue.delete() is the other .delete: it names the field to clear.)
  assert.deepEqual(calls('set|update|delete|create|add|recursiveDelete|batch|bulkWriter|commit|getAll').sort(), ['.add(', '.delete(', '.delete(', '.update('], 'Another call that can write has appeared.');
  assert.equal(code.match(/\.add\(/g).length, 1);
  assert.ok(code.includes('linkedTo.add(target)'), 'The one .add( is a list in memory, not a record.');
  assert.ok(code.includes('done = await ref.update({ [at.field]: FieldValue.delete() }, { lastUpdateTime: before.updateTime });'), 'The one update clears the link, and only if the task is as it was read.');
  assert.equal(code.match(/FieldValue\./g).length, 1);
  assert.match(code, /async function remove\(ref, task\) \{\n {2}if \(!standalone\(task\) \|\| \(ref\.path !== task\.path && !ref\.path\.startsWith\(task\.path \+ '\/'\)\)\) throw new Stop\([^\n]+\n {2}await ref\.delete\(\);\n\}/, 'The one delete refuses anything that is not a standalone task or under one.');
  assert.ok(code.includes("return p.length === 4 && p[0] === 'users' && p[2] === 'libTasks';"), 'A standalone task is users/{uid}/libTasks/{id} and nothing else.');
  // The only transaction is the read at an exact past time.
  assert.deepEqual(calls('runTransaction'), ['.runTransaction(']);
  assert.ok(code.includes('db.runTransaction((tx) => tx.get(ref), { readOnly: true, readTime: done.writeTime })'));
  // It never makes a path out of what it has read: it only acts on records its own listings gave it.
  assert.deepEqual(calls('doc|collection'), [], 'The script must not build a path to a record.');
  assert.deepEqual(calls('collectionGroup'), ['.collectionGroup(']);
  assert.deepEqual([...code.matchAll(/every\('([A-Za-z]+)'/g)].map((m) => m[1]), ['libTasks', 'tasks'], 'It lists standalone tasks and lesson tasks, and nothing else.');
  // Firestore only: no Realtime Database, sign-in accounts or files.
  assert.deepEqual(code.match(/deps\('[^']+'\)/g), ["deps('firebase-admin/app')", "deps('firebase-admin/firestore')"]);
  // Nothing from outside steers it but these, and none of them widens what it touches.
  assert.deepEqual([...new Set(code.match(/process\.env\.[A-Z_]+/g))].sort(), ['process.env.CLEANUP_SUMMARY_ONLY', 'process.env.FIRESTORE_EMULATOR_HOST', 'process.env.GCLOUD_PROJECT', 'process.env.GITHUB_ACTIONS']);
  assert.ok(code.includes("const CONFIRM = args.includes('--confirm');") && code.includes("if (args.some((a) => a !== '--confirm' && a !== '--check' && a !== EXPECT) || (CONFIRM && CHECK) || (EXPECT && !CONFIRM) || args.length !== new Set(args).size) {"));
  // A number given to the delete is checked before anything is changed.
  assert.ok(code.indexOf('tally.tasks !== EXPECTED') > 0 && code.indexOf('tally.tasks !== EXPECTED') < code.indexOf('await clearLink('), 'The number is checked before the first link is cleared.');

  const checks = readFileSync(new URL('../.github/workflows/pr-checks.yml', import.meta.url), 'utf8');
  assert.ok(checks.includes("emulators:exec --only firestore --project demo-remove-standalone-tasks 'node test/remove-standalone-tasks.mjs'"), 'The emulator test must stay in the pull request checks.');
  assert.ok(checks.includes('node --test test/remove-standalone-tasks-workflow.test.mjs'), 'This test must stay in the pull request checks.');
  assert.equal(/continue-on-error/.test(checks.slice(checks.indexOf('\n  standalone-tasks:'))), false, 'A failure of these checks must fail the pull request.');
});

test("the script's result is the step's result, and what it printed is on the summary page", () => {
  for (const [step, args, env] of [[act, [SCRIPT], { DELETE_TASKS: 'false' }], [act, [`${SCRIPT} --confirm --expect=12`], { DELETE_TASKS: 'true', TASKS_IN_PREVIEW: '12' }], [check, [`${SCRIPT} --check`], {}]]) {
    for (const stub of [0, 1, 2, 137]) {
      const r = shell(step, env, { stub });
      assert.equal(r.status, stub, `The step must end as the script ended (${stub}).`);
      assert.deepEqual(r.calls, args, 'The script runs once.');
      // Both what it said and why it stopped, in the log and on the summary page, in a code block.
      for (const where of [r.out, r.summary]) assert.ok(where.includes('a line of counts') && where.includes('a line about stopping'));
      assert.match(r.summary, /^### .+\n```\n[^]*\n```\n$/);
      done(r);
    }
  }
});
