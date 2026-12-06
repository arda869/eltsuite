import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// This release deliberately starts at the last published application, not an open review PR.
export const BASE_SHA = 'c27978d541d348719a5bca7de714df6f6f004aaa';
export const BASE_BUILD = '1796209585964';
export const RELEASE_BRANCH = 'release/ai-routing-google-cloud-20261206';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://eltsuite.com';
const FUNCTION_ORIGIN = 'https://us-central1-lesson-lit.cloudfunctions.net';

// Keep this list explicit. A changed file outside AI selection must stop this release.
export const ALLOWED_PATHS = new Set([
  '.github/workflows/deploy-ai-routing.yml',
  'docs/ai-routing-inventory.md',
  'functions/ai/brief-image.js',
  'functions/ai/budget.js',
  'functions/ai/deepseek-provider.js',
  'functions/ai/feature-release.js',
  'functions/ai/feature-usage.js',
  'functions/ai/features.js',
  'functions/ai/google-provider.js',
  'functions/ai/illustration.js',
  'functions/ai/image-provider.js',
  'functions/ai/import-picture-job.js',
  'functions/ai/live-routing.js',
  'functions/ai/media-contract.js',
  'functions/ai/media-worker.js',
  'functions/ai/models.js',
  'functions/ai/provider.js',
  'functions/ai/provider-secrets.js',
  'functions/ai/routing-lab.js',
  'functions/ai/routing-lab.test.mjs',
  'functions/costs/admin.js',
  'functions/costs/fetch.js',
  'functions/costs/pricing.js',
  'functions/costs/realtime.js',
  'functions/definitions/pictures.js',
  'functions/designer/index.js',
  'functions/index.js',
  'functions/songs/elevenlabs.js',
  'functions/songs/provider.js',
  'functions/speaking/index.js',
  'functions/speech/contract.js',
  'functions/speech/elevenlabs.js',
  'functions/speech/index.js',
  'functions/speech/provider.js',
  'functions/speech/transcribe.js',
  'functions/speech/voices.js',
  'functions/video/contract.js',
  'functions/video/index.js',
  'scripts/setup-ai-routing-lab.mjs',
  'scripts/verify-ai-routing-release.mjs',
  'src/editor/MediaBrief.tsx',
  'src/lib/speech.ts',
  'src/lib/voicePreviews.ts',
  'src/media/SpeechComposer.tsx',
  'src/pages/admin/AiCosts.tsx',
  'src/pages/admin/AiRoutingLab.tsx',
  'src/pages/admin/ai-routing-lab.css',
  'src/video/AIVideo.tsx',
  'src/video/VideoBrief.tsx',
  'test/ai/costs.test.mjs',
  'test/ai/deepseek-provider.test.mjs',
  'test/ai/google-costs.test.mjs',
  'test/ai/google-provider.test.mjs',
  'test/ai/image-provider.test.mjs',
  'test/ai/live-routing.test.mjs',
  'test/ai/media.test.mjs',
  'test/ai/speaking-routing.test.mjs',
  'test/mock/functions.ts',
  'test/smoke.mjs',
  'test/speech/media-routing.test.mjs',
]);

// Every export whose module imports a changed text/media provider, route resolver,
// shared provider-secret reader or realtime accounting, plus admin cost metadata.
// The graph check below fails if this list becomes incomplete or unexpectedly wider.
export const FUNCTION_NAMES = [
  'adminAiCosts',
  'adminAiRoutingLab',
  'appliedLinguistics',
  'appliedLinguisticsAnalysis',
  'briefImage',
  'buildLearningReport',
  'classroomGameDraft',
  'closeSpeakingAtDeadline',
  'designerImage',
  'helpAssistant',
  'lessonAssistant',
  'prepareLessonMedia',
  'recordingDialogue',
  'recordingLyrics',
  'recordingSong',
  'recordingSongLesson',
  'recordingSongResult',
  'recordingSpeech',
  'recordingTranscript',
  'recordingVoiceOptions',
  'refreshVideoJobs',
  'reportEndedLesson',
  'reportInactiveLessons',
  'speakingTask',
  'teachingDefinition',
  'videoStudio',
];

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const PROVIDER_MODULES = [
  'ai/provider.js', 'ai/image-provider.js', 'speech/provider.js',
  'speech/transcribe.js', 'speech/voices.js', 'songs/provider.js',
  'songs/elevenlabs.js', 'ai/live-routing.js', 'costs/realtime.js',
  'ai/provider-secrets.js',
];

export function functionConsumers(modulePaths) {
  const targets = new Set(modulePaths.map(file => resolve(ROOT, 'functions', file)));
  const entry = readFileSync(resolve(ROOT, 'functions/index.js'), 'utf8');
  function reachesTarget(file, visited = new Set()) {
    if (targets.has(file)) return true;
    if (visited.has(file) || !existsSync(file)) return false;
    visited.add(file);
    const source = readFileSync(file, 'utf8');
    const imports = [...source.matchAll(/(?:from\s*|import\s*\()\s*['"](\.[^'"]+)['"]/g)];
    return imports.some((match) => reachesTarget(resolve(dirname(file), match[1]), visited));
  }
  const names = new Set();
  for (const match of entry.matchAll(/export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (!reachesTarget(resolve(ROOT, 'functions', match[2]))) continue;
    for (const exported of match[1].split(',')) names.add(exported.trim().split(/\s+as\s+/).at(-1));
  }
  return [...names].sort();
}

export function verifyTargets() {
  const actual = [...new Set(['adminAiCosts', ...functionConsumers(PROVIDER_MODULES)])].sort();
  const expected = [...FUNCTION_NAMES].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`AI deployment scope changed. Expected ${expected.join(', ')}; found ${actual.join(', ')}.`);
  }
  return expected.map((name) => `functions:${name}`).join(',');
}

export function verifyScope({ workingTree = false } = {}) {
  if (process.env.GITHUB_REF && process.env.GITHUB_REF !== `refs/heads/${RELEASE_BRANCH}`) {
    throw new Error('This scoped release may only run from its dedicated release branch.');
  }
  git('merge-base', '--is-ancestor', BASE_SHA, 'HEAD');
  const changed = [...new Set([
    ...git('diff', '--name-only', '--no-renames', BASE_SHA, ...(workingTree ? [] : ['HEAD'])).split('\n'),
    ...(workingTree ? git('ls-files', '--others', '--exclude-standard').split('\n') : []),
  ].filter(Boolean))];
  if (!changed.length) throw new Error('There are no AI routing changes to verify.');
  const unexpected = changed.filter((file) => !ALLOWED_PATHS.has(file));
  if (unexpected.length) throw new Error(`Unrelated changes are blocked: ${unexpected.join(', ')}`);
  const removed = git('diff', '--name-only', '--diff-filter=D', '--no-renames', BASE_SHA, ...(workingTree ? [] : ['HEAD']));
  if (removed) throw new Error(`This release must not delete repository files: ${removed.replaceAll('\n', ', ')}`);
  verifyTargets();
  console.log(`Verified ${changed.length} explicitly allowed files against published source ${BASE_SHA}.`);
  console.log(`Only ${FUNCTION_NAMES.length} AI function exports and main Hosting may be deployed.`);
}

async function version() {
  const response = await fetch(`${SITE}/version.json?ai-routing-check=${Date.now()}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`The published version could not be read (${response.status}).`);
  const data = await response.json();
  if (!data?.build) throw new Error('The published version has no build identifier.');
  return String(data.build);
}

export async function verifyBaseline() {
  const actual = await version();
  if (actual !== BASE_BUILD) {
    throw new Error(`Production changed since this release was prepared. Expected ${BASE_BUILD}; received ${actual}. Recheck the release base before deploying.`);
  }
  console.log(`Published baseline ${BASE_BUILD} is unchanged.`);
}

export async function verifyPublished() {
  const expected = String(JSON.parse(readFileSync(resolve(ROOT, 'dist/version.json'), 'utf8')).build);
  if (!expected || expected === 'undefined' || expected === BASE_BUILD) throw new Error('The tested build identifier is missing or unchanged.');
  let last = 'unavailable';
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      last = await version();
      if (last === expected) {
        console.log(`Confirmed tested AI routing build ${expected} is live at ${SITE}.`);
        return;
      }
    } catch (error) {
      last = error instanceof Error ? error.message : 'Version request failed';
    }
    if (attempt < 20) await new Promise((resolveWait) => setTimeout(resolveWait, 3000));
  }
  throw new Error(`Published build verification failed: expected ${expected}; last received ${last}.`);
}

export async function verifyUnauthenticated() {
  for (const [name, data] of [
    ['adminAiRoutingLab', { action: 'status' }],
    ['lessonAssistant', { action: 'list', classId: 'ai-routing-release-check' }],
    ['recordingVoiceOptions', {}],
    ['recordingSpeech', {}],
    ['recordingTranscript', {}],
  ]) {
    const response = await fetch(`${FUNCTION_ORIGIN}/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(30000),
    });
    const body = await response.json();
    if (response.status !== 401 || body.error?.status !== 'UNAUTHENTICATED') {
      throw new Error(`${name} did not reject a signed-out request (HTTP ${response.status}).`);
    }
    console.log(`${name} rejects signed-out requests. No model request or data change was made.`);
  }
}

// This single new callable uses Firebase v2's default identity. Do not infer an
// identity for a missing existing function or for an unreviewed new endpoint.
export function plannedRuntime(name, functions, projectNumber, { allowNewFunctions = true } = {}) {
  const deployed = functions.get(name);
  if (deployed) return deployed.serviceConfig?.serviceAccountEmail;
  if (!allowNewFunctions || name !== 'recordingVoiceOptions') return undefined;
  const defaultRuntime = `${projectNumber}-compute@developer.gserviceaccount.com`;
  const source = readFileSync(resolve(ROOT, 'functions/speech/index.js'), 'utf8');
  const options = source.match(/recordingVoiceOptions\s*=\s*onCall\(\{([^}]+)\}/)?.[1];
  const configuration = ['functions/index.js', 'functions/costs/callable.js'].map(file => readFileSync(resolve(ROOT, file), 'utf8')).join('\n');
  if (!options || /serviceAccount|setGlobalOptions/.test(source + configuration)) return undefined;
  if (functions.get('recordingSpeech')?.serviceConfig?.serviceAccountEmail !== defaultRuntime) return undefined;
  return defaultRuntime;
}

export async function verifyCloudAccess({ requireKeyManagement = true, allowNewFunctions = true } = {}) {
  const require = createRequire(new URL('../functions/package.json', import.meta.url));
  const { GoogleAuth } = require('google-auth-library');
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  const blockers = [];
  async function read(url, method = 'GET', data) {
    try { return { ok: true, data: (await client.request({ url, method, data, timeout: 30000 })).data }; }
    catch (error) { return { ok: false, status: Number(error.response?.status) || 'unavailable' }; }
  }
  const project = await read('https://cloudresourcemanager.googleapis.com/v1/projects/lesson-lit?fields=projectId,projectNumber');
  if (!project.ok || !project.data.projectNumber) throw new Error(`Could not inspect the release project (HTTP ${project.status ?? 'invalid response'}).`);
  for (const api of ['aiplatform.googleapis.com', 'cloudcommerceconsumerprocurement.googleapis.com']) {
    const service = await read(`https://serviceusage.googleapis.com/v1/projects/${project.data.projectNumber}/services/${api}?fields=state`);
    const state = service.ok ? service.data.state : `unverified (HTTP ${service.status})`;
    console.log(`${api}: ${state}`);
    if (state !== 'ENABLED') blockers.push(`${api} is not confirmed enabled`);
  }

  const functions = new Map();
  let pageToken = '';
  do {
    const fields = 'functions(name,state,serviceConfig(serviceAccountEmail)),nextPageToken';
    const response = await read(`https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions?pageSize=100&fields=${encodeURIComponent(fields)}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
    if (!response.ok) throw new Error(`Could not inspect function runtime identities (HTTP ${response.status}).`);
    for (const item of response.data.functions ?? []) functions.set(item.name.split('/').at(-1), item);
    pageToken = response.data.nextPageToken ?? '';
  } while (pageToken);
  const runtimes = new Map(), accounts = new Map();
  for (const name of FUNCTION_NAMES.filter((item) => item !== 'adminAiCosts')) {
    const account = plannedRuntime(name, functions, project.data.projectNumber, { allowNewFunctions });
    if (!account || !account.endsWith('.gserviceaccount.com')) {
      blockers.push(`${name}: runtime identity unavailable`);
      continue;
    }
    if (!functions.has(name)) console.log(`${name}: new callable; reviewed default runtime ${account} will be verified after deployment.`);
    accounts.set(name, account);
    const names = runtimes.get(account) ?? [];
    names.push(name);
    runtimes.set(account, names);
  }
  const policy = await read('https://cloudresourcemanager.googleapis.com/v1/projects/lesson-lit:getIamPolicy', 'POST', { options: { requestedPolicyVersion: 3 } });
  if (!policy.ok) throw new Error(`Could not inspect project IAM grants (HTTP ${policy.status}).`);
  const rolesFor = (bindings, member) => (bindings ?? []).filter((binding) => !binding.condition && binding.members?.includes(member)).map((binding) => binding.role);
  const roleCache = new Map();
  async function permits(roles, permission) {
    for (const role of [...new Set(roles)]) {
      if (!roleCache.has(role)) roleCache.set(role, read(`https://iam.googleapis.com/v1/${role}?fields=includedPermissions`));
      const response = await roleCache.get(role);
      if (response.ok && response.data.includedPermissions?.includes(permission)) return true;
    }
    return false;
  }
  const googleConsumers = new Set(functionConsumers(['ai/google-provider.js']));
  for (const [account, names] of runtimes) {
    const roles = rolesFor(policy.data.bindings, `serviceAccount:${account}`);
    console.log(`AI runtime ${account}: ${names.join(', ')}. Project roles: ${roles.join(', ') || 'none found'}.`);
    if (names.some(name => googleConsumers.has(name)) && !await permits(roles, 'aiplatform.endpoints.predict')) blockers.push(`${account}: aiplatform.endpoints.predict is not established by an unconditional project grant`);
  }
  const routingAccount = accounts.get('adminAiRoutingLab');
  if (routingAccount) {
    const keyConsumers = [
      ['ELT_LAB_DEEPSEEK_API_KEY', functionConsumers(['ai/deepseek-provider.js'])],
      ['ELT_LAB_ELEVENLABS_API_KEY', functionConsumers(['speech/provider.js', 'speech/transcribe.js', 'speech/voices.js', 'songs/provider.js'])],
    ];
    for (const [name, consumers] of keyConsumers) {
      const secretPolicy = await read(`https://secretmanager.googleapis.com/v1/projects/lesson-lit/secrets/${name}:getIamPolicy?options.requestedPolicyVersion=3`);
      if (!secretPolicy.ok) {
        blockers.push(`${name}: cannot inspect key-slot permissions (HTTP ${secretPolicy.status})`);
        continue;
      }
      const consumersByAccount = new Map([[routingAccount, ['adminAiRoutingLab']]]);
      for (const consumer of consumers) {
        const account = accounts.get(consumer);
        if (!account) continue;
        const names = consumersByAccount.get(account) ?? [];
        if (!names.includes(consumer)) names.push(consumer);
        consumersByAccount.set(account, names);
      }
      for (const [account, names] of consumersByAccount) {
        const member = `serviceAccount:${account}`;
        const secretRoles = rolesFor(secretPolicy.data.bindings, member);
        const roles = [...rolesFor(policy.data.bindings, member), ...secretRoles];
        const needed = ['secretmanager.versions.access', 'secretmanager.versions.get', ...(account === routingAccount ? ['secretmanager.versions.add', 'secretmanager.versions.list', 'secretmanager.versions.destroy'] : [])];
        const missing = [];
        for (const permission of needed) if (!await permits(roles, permission)) missing.push(permission);
        console.log(`${name}: runtime ${account}; consumers ${names.join(', ')}; secret roles ${secretRoles.join(', ') || 'none found'}; ${missing.length ? 'unverified permissions: ' + missing.join(', ') : 'required grants present'}.`);
        if (missing.length && (requireKeyManagement || account !== routingAccount)) blockers.push(`${name}: ${account} permissions not established: ${missing.join(', ')}`);
        else if (missing.length) console.log(`${name}: the scoped key-slot setup must establish these permissions before deployment.`);
      }
    }
  }
  console.log('Only service configuration and IAM metadata were read. No secret payloads, keys, tokens, model requests, or permission changes were made.');
  if (blockers.length) throw new Error(`Cloud access needs review before deployment: ${blockers.join('; ')}. Inherited or conditional grants require separate verification; these findings do not prove access is absent.`);
  console.log(`Required API and prediction grant checks passed${requireKeyManagement ? ', including key management grants' : '; key management will be rechecked after scoped setup'}. Model entitlement and actual generation still require a separate authenticated smoke test.`);
}

if (process.argv[1] && relative(ROOT, resolve(process.argv[1])) === 'scripts/verify-ai-routing-release.mjs') {
  const mode = process.argv[2];
  if (mode === 'scope') verifyScope();
  else if (mode === 'source') verifyScope({ workingTree: true });
  else if (mode === 'baseline') await verifyBaseline();
  else if (mode === 'targets') console.log(verifyTargets());
  else if (mode === 'published') await verifyPublished();
  else if (mode === 'unauthenticated') await verifyUnauthenticated();
  else if (mode === 'cloud') await verifyCloudAccess();
  else if (mode === 'cloud-deployed') await verifyCloudAccess({ allowNewFunctions: false });
  else if (mode === 'cloud-before-key-setup') await verifyCloudAccess({ requireKeyManagement: false });
  else throw new Error('Choose source, scope, baseline, targets, published, unauthenticated, cloud-before-key-setup, cloud, or cloud-deployed.');
}
