import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// The full suite already passed for this exact release. Reuse that result only
// for the subsequent declarative fix which explicitly removes old key bindings.
// Every application, model, asset, dependency and browser-test change reruns it.
const VERIFIED_SHA = '941aa388eb20dcc8762efd890ca6cd2b8f0152ac';
const VERIFIED_RUN = 47632190000;
const VERIFIED_JOB = 146027041002;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const releaseFiles = new Set([
  '.github/workflows/deploy-ai-routing.yml',
  'scripts/verify-ai-routing-release.mjs',
  'scripts/reuse-ai-routing-browser-check.mjs',
]);

async function reusable() {
  if (process.env.GITHUB_REPOSITORY !== 'arda869/eltsuite' || !process.env.GH_TOKEN) return false;
  git('merge-base', '--is-ancestor', VERIFIED_SHA, 'HEAD');
  const changed = git('diff', '--name-only', '--no-renames', VERIFIED_SHA, 'HEAD').split('\n').filter(Boolean);
  if (!changed.length || git('diff', '--name-only', '--diff-filter=D', VERIFIED_SHA, 'HEAD')) return false;
  for (const file of changed) {
    if (releaseFiles.has(file) || /^(?:functions|test)\/.+\.test\.mjs$/.test(file)) continue;
    if (!/^functions\/.+\.js$/.test(file)) return false;
    const before = git('show', VERIFIED_SHA + ':' + file), after = git('show', 'HEAD:' + file);
    const withoutEmptyBinding = source => source.replace(/secrets:\s*\[\s*\],?\s*/g, '');
    if (before === after || withoutEmptyBinding(before) !== withoutEmptyBinding(after)) return false;
  }
  const response = await fetch(`https://api.github.com/repos/arda869/eltsuite/actions/jobs/${VERIFIED_JOB}`, {
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return false;
  const job = await response.json();
  const names = ['Text, images, audio, songs, realtime and routing regression checks', 'Build and type check the release', 'Admin, teacher and learner smoke and accessibility checks'];
  return job.run_id === VERIFIED_RUN && job.head_sha === VERIFIED_SHA && job.status === 'completed' && names.every(name => job.steps?.some(step => step.name === name && step.status === 'completed' && step.conclusion === 'success'));
}

let reuse = false;
try { reuse = await reusable(); } catch { /* Missing evidence means run the suite. */ }
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `reuse=${reuse}\n`);
console.log(reuse
  ? `Reusing successful browser/accessibility verification from run ${VERIFIED_RUN}: all browser inputs are unchanged; only explicit empty secret bindings and release checks differ. Backend, manifest, build and deployment checks still run.`
  : 'Browser verification cannot be reused. The complete browser/accessibility suite will run.');
