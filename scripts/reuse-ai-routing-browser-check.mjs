import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// This exact combined guidance/routing release passed all browser journeys.
// Only release verification and the two independent emulator fixture corrections
// below may reuse that result. Any application, provider, model, dependency or
// browser-test change reruns the complete suite. Backend/build/Excel checks run.
const VERIFIED_SHA = '2fbed3551d280c90b976e41f92c6fc16e7084a02';
const VERIFIED_RUN = 47644239679;
const VERIFIED_JOB = 146065371430;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const releaseFiles = new Set([
  '.github/workflows/deploy-ai-routing.yml',
  'scripts/verify-ai-routing-release.mjs',
  'scripts/reuse-ai-routing-browser-check.mjs',
]);
const independentBackendTests = new Set([
  'test/designer/integration.mjs',
  'test/ai/materials-integration.mjs',
]);

async function reusable() {
  if (process.env.GITHUB_REPOSITORY !== 'arda869/eltsuite' || !process.env.GH_TOKEN) return false;
  git('merge-base', '--is-ancestor', VERIFIED_SHA, 'HEAD');
  const changed = git('diff', '--name-only', '--no-renames', VERIFIED_SHA, 'HEAD').split('\n').filter(Boolean);
  if (!changed.length || git('diff', '--name-only', '--diff-filter=D', VERIFIED_SHA, 'HEAD')) return false;
  for (const file of changed) {
    if (!releaseFiles.has(file) && !independentBackendTests.has(file)) return false;
  }
  const response = await fetch(`https://api.github.com/repos/arda869/eltsuite/actions/jobs/${VERIFIED_JOB}`, {
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return false;
  const job = await response.json();
  const names = ['AI guidance, providers, media and routing regression checks', 'Build and type check the release', 'Admin, teacher and learner smoke and accessibility checks'];
  return job.run_id === VERIFIED_RUN && job.head_sha === VERIFIED_SHA && job.status === 'completed' && job.conclusion === 'success' && names.every(name => job.steps?.some(step => step.name === name && step.status === 'completed' && step.conclusion === 'success'));
}

let reuse = false;
try { reuse = await reusable(); } catch { /* Missing evidence means run the suite. */ }
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `reuse=${reuse}\n`);
console.log(reuse
  ? `Reusing successful browser/accessibility verification from run ${VERIFIED_RUN}: all application and provider code is unchanged; differences are two independent emulator test fixtures and release checks. Backend, manifest, build, Excel and deployment checks still run.`
  : 'Browser verification cannot be reused. The complete browser/accessibility suite will run.');
