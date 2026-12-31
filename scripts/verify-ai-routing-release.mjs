import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// This release deliberately starts at the last published application, not an open review PR.
export const BASE_SHA = 'c27978d541d348719a5bca7de714df6f6f004aaa';
// The follow-up is applied to the verified AI routing release; the source scope
// remains anchored above so unrelated review branches cannot enter this release.
export const BASE_BUILD = '1796572354832';
export const RELEASE_BRANCH = 'release/ai-routing-google-cloud-20261206';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://eltsuite.com';
const FUNCTION_ORIGIN = 'https://us-central1-lesson-lit.cloudfunctions.net';

// Keep this list explicit. A changed file outside AI selection must stop this release.
export const ALLOWED_PATHS = new Set([
  '.github/workflows/deploy-ai-routing.yml',
  'docs/ai-routing-inventory.md',
  'docs/ai-guidance-coverage.md',
  'docs/ai-guidance-maintenance.md',
  'docs/ai-materials-standard.md',
  'docs/ai-reference-guidance.md',
  'functions/ai/brief-image.js',
  'functions/ai/anthropic-provider.js',
  'functions/ai/assistant.js',
  'functions/ai/activities.js',
  'functions/ai/compact-schema.js',
  'functions/ai/contract.js',
  'functions/ai/file-task-tools.js',
  'functions/ai/budget.js',
  'functions/ai/deepseek-provider.js',
  'functions/ai/errors.js',
  'functions/ai/guidance-boundary.js',
  'functions/ai/material-guidance.js',
  'functions/ai/pedagogy.js',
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
  'functions/ai/recovery.js',
  'functions/ai/provider-secrets.js',
  'functions/ai/routing-lab.js',
  'functions/ai/routing-lab.test.mjs',
  'functions/ai/token-count.js',
  'functions/costs/admin.js',
  'functions/costs/context.js',
  'functions/costs/export.js',
  'functions/costs/fetch.js',
  'functions/costs/ledger.js',
  'functions/costs/pricing.js',
  'functions/costs/realtime.js',
  'functions/costs/report.js',
  'functions/definitions/pictures.js',
  'functions/definitions/index.js',
  'functions/games/index.js',
  'functions/games/check-connection.mjs',
  'functions/index.js',
  'functions/learning/reports.js',
  'functions/linguistics/index.js',
  'functions/linguistics/deployment.test.mjs',
  'functions/songs/elevenlabs.js',
  'functions/songs/index.js',
  'functions/songs/check-connection.mjs',
  'functions/songs/provider.js',
  'functions/speaking/index.js',
  'functions/speaking/contract.js',
  'functions/pronunciation/index.js',
  'functions/pronunciation/areas.js',
  'functions/pronunciation/measure.js',
  'functions/pronunciation/rules.js',
  'functions/pronunciation/service.js',
  'functions/pronunciation/tries.js',
  'functions/pronunciation/wording.js',
  'functions/speech/contract.js',
  'functions/speech/audio.js',
  'functions/speech/google.js',
  'functions/speech/google-voices.js',
  'functions/speech/openai-tts.js',
  'functions/speech/dialogue.js',
  'functions/speech/elevenlabs.js',
  'functions/speech/index.js',
  'functions/speech/provider.js',
  'functions/speech/transcribe.js',
  'functions/speech/voices.js',
  'functions/video/contract.js',
  'functions/video/check-connection.mjs',
  'functions/video/index.js',
  'scripts/setup-ai-routing-lab.mjs',
  'scripts/reuse-ai-routing-browser-check.mjs',
  'scripts/verify-ai-routing-release.mjs',
  'src/editor/MediaBrief.tsx',
  'src/components/TaskRenderer.tsx',
  'src/lessons/FileLessonAi.tsx',
  'src/styles.css',
  'src/lib/speech.ts',
  'src/lib/aiCostExport.ts',
  'src/lib/voicePreviews.ts',
  'src/media/make/useListening.ts',
  'src/pages/admin/AiCosts.tsx',
  'src/pages/admin/AiRoutingLab.tsx',
  'src/pages/admin/ai-routing-lab.css',
  'src/video/AIVideo.tsx',
  'src/video/VideoBrief.tsx',
  'test/ai/costs.test.mjs',
  'test/ai/file-task-tools.test.mjs',
  'test/ai/compact-schema.test.mjs',
  'test/ai/budget.test.mjs',
  'test/ai/file-task-tools-integration.mjs',
  'test/file-lesson-ai-ui.mjs',
  'test/ai/content-standard.test.mjs',
  'test/ai/guidance-boundary.test.mjs',
  'test/ai/guidance-deployment.test.mjs',
  'test/ai/material-guidance-features.test.mjs',
  'test/ai/material-guidance.test.mjs',
  'test/ai-costs-ui.mjs',
  'test/ai/cost-export.test.mjs',
  'test/ai/cost-metadata.test.mjs',
  'test/ai/cost-workbook.test.mjs',
  'test/ai/anthropic-provider.test.mjs',
  'test/ai/deepseek-provider.test.mjs',
  'test/ai/google-costs.test.mjs',
  'test/ai/google-provider.test.mjs',
  'test/ai/image-provider.test.mjs',
  'test/ai/live-routing.test.mjs',
  'test/ai/media.test.mjs',
  'test/ai/media-provider-keys.test.mjs',
  'test/ai/materials.test.mjs',
  'test/ai/materials-integration.mjs',
  'test/ai/model-reasoning.test.mjs',
  'test/ai/sequence.test.mjs',
  'test/ai/provider-keys.test.mjs',
  'test/ai/speaking-routing.test.mjs',
  'test/mock/functions.ts',
  'test/mock/ai-costs.ts',
  'test/smoke.mjs',
  'test/speech/media-routing.test.mjs',
  'test/speech/contracts.test.mjs',
  'test/speech/google.test.mjs',
  'test/speech/lesson-speech.test.mjs',
  'test/speech/openai-tts.test.mjs',
  'test/speech/songs.test.mjs',
  'test/video-provider.test.mjs',
  'test/video-secret-binding.test.mjs',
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
  'lessonAssistant',
  'prepareLessonMedia',
  'pronunciationSuggest',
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
  'ai/provider.js', 'ai/anthropic-provider.js', 'ai/image-provider.js', 'speech/provider.js',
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

// Some modules export data-only handlers alongside generation handlers. Those
// siblings are redeployed with their module, but do not need its provider keys.
const NON_GENERATING_SIBLINGS = new Set([
  'appliedLinguistics', 'reportEndedLesson', 'reportInactiveLessons',
  'recordingSongLesson', 'recordingSongResult', 'refreshVideoJobs',
]);
export const NEW_PROVIDER_SECRETS = new Set([
  'ELT_LAB_DEEPSEEK_API_KEY', 'ELT_LAB_ELEVENLABS_API_KEY', 'ELT_LAB_ANTHROPIC_API_KEY',
  'ELT_AZURE_SPEECH_KEY', 'ELT_AZURE_SPEECH_REGION',
]);
const LEGACY_PROVIDER_SECRETS = new Set(['OPENAI_API_KEY', 'GEMINI_API_KEY', 'RUNWAYML_API_SECRET']);

export function providerSecretConsumers() {
  const selected = (roots, exclusions = []) => [...new Set([
    'adminAiRoutingLab',
    ...functionConsumers(roots).filter(name => !NON_GENERATING_SIBLINGS.has(name) && !exclusions.includes(name)),
  ])].sort();
  return new Map([
    ['OPENAI_API_KEY', selected(['ai/provider.js', 'ai/image-provider.js', 'speech/provider.js', 'speech/transcribe.js', 'speaking/index.js', 'costs/realtime.js'], ['recordingSong', 'recordingVoiceOptions'])],
    ['GEMINI_API_KEY', ['adminAiRoutingLab', 'recordingSong']],
    ['RUNWAYML_API_SECRET', ['adminAiRoutingLab', 'refreshVideoJobs', 'videoStudio']],
    ['ELT_LAB_DEEPSEEK_API_KEY', selected(['ai/deepseek-provider.js'], ['recordingSong', 'closeSpeakingAtDeadline'])],
    ['ELT_LAB_ELEVENLABS_API_KEY', selected(['speech/provider.js', 'speech/transcribe.js', 'speech/voices.js', 'songs/provider.js'], ['recordingLyrics'])],
    ['ELT_LAB_ANTHROPIC_API_KEY', selected(['ai/anthropic-provider.js'], ['recordingSong', 'closeSpeakingAtDeadline'])],
    ['ELT_AZURE_SPEECH_KEY', ['adminAiRoutingLab', 'pronunciationSuggest']],
    ['ELT_AZURE_SPEECH_REGION', ['adminAiRoutingLab', 'pronunciationSuggest']],
  ]);
}

export function verifyTargets() {
  const actual = [...new Set(['adminAiCosts', ...functionConsumers(PROVIDER_MODULES)])].sort();
  const expected = [...FUNCTION_NAMES].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`AI deployment scope changed. Expected ${expected.join(', ')}; found ${actual.join(', ')}.`);
  }
  for (const [secret, consumers] of providerSecretConsumers()) {
    const missing = consumers.filter(name => !expected.includes(name));
    if (missing.length) throw new Error(`${secret}: provider consumers are missing from deployment: ${missing.join(', ')}`);
  }
  return expected.map((name) => `functions:${name}`).join(',');
}

export function verifyCredentialBindings() {
  const registry = readFileSync(resolve(ROOT, 'functions/ai/provider-secrets.js'), 'utf8').match(/export const PROVIDER_SECRETS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/)?.[1];
  const configured = registry ? [...registry.matchAll(/:\s*['"]([^'"]+)['"]/g)].map(match => match[1]).sort() : [];
  const expected = [...providerSecretConsumers().keys()].sort();
  if (JSON.stringify(configured) !== JSON.stringify(expected)) throw new Error('The runtime provider key registry and release IAM scope differ. Review the exact secret slots before deployment.');
  const bound = [...ALLOWED_PATHS].filter(file => file.startsWith('functions/') && file.endsWith('.js') && existsSync(resolve(ROOT, file))).filter(file => {
    const source = readFileSync(resolve(ROOT, file), 'utf8');
    return /defineSecret\(\s*['"](?:OPENAI_API_KEY|GEMINI_API_KEY|RUNWAYML_API_SECRET)['"]\s*\)/.test(source);
  });
  if (bound.length) throw new Error(`Managed API keys must be read at request time so deletion cannot break function startup. Remove old secret bindings from: ${bound.join(', ')}`);
}

export async function verifyEndpointManifests() {
  // Run after npm ci. Inspect the SDK's actual deployment description; omission
  // differs from [] because Firebase PATCH leaves omitted settings unchanged.
  const endpoints = await import('../functions/index.js');
  const required = [...new Set([...providerSecretConsumers()].filter(([secret]) => LEGACY_PROVIDER_SECRETS.has(secret)).flatMap(([, names]) => names))].sort();
  const managed = new Set(providerSecretConsumers().keys());
  const incomplete = [];
  for (const name of FUNCTION_NAMES) {
    const endpoint = endpoints[name]?.__endpoint;
    if (!endpoint) throw new Error(`${name}: Firebase endpoint manifest is unavailable.`);
    const secrets = endpoint.secretEnvironmentVariables;
    if (required.includes(name) && (!Object.hasOwn(endpoint, 'secretEnvironmentVariables') || !Array.isArray(secrets) || secrets.length !== 0)) incomplete.push(name);
    if ((secrets ?? []).some(secret => managed.has(secret.key) || managed.has(secret.secret))) throw new Error(`${name}: its Firebase manifest still binds a managed provider key.`);
  }
  if (incomplete.length) throw new Error(`Firebase will preserve omitted secret bindings. These endpoint manifests must contain an explicit empty secretEnvironmentVariables array via secrets: []: ${incomplete.join(', ')}`);
  console.log(`Verified explicit empty secret-binding manifests for ${required.length} existing provider endpoints and no managed key bindings across all ${FUNCTION_NAMES.length} deployment targets.`);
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
  verifyCredentialBindings();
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

// These are the only application environment settings read by the targeted AI
// modules. Google-injected identity values, emulator settings and keys are excluded.
const ENVIRONMENT_FLAGS = {
  ELT_AI_ENABLED: { value: 'true', modules: ['ai/assistant.js'], valid: value => /^(true|false)$/.test(value) },
  ELT_AI_MODEL: { value: 'gpt-6.1-sol', modules: ['ai/assistant.js', 'learning/reports.js'], valid: value => /^[a-zA-Z0-9._-]{1,100}$/.test(value) },
  VIDEO_AI_ENABLED: { fallback: 'false', modules: ['video/index.js'], valid: value => /^(true|false)$/.test(value) },
  VIDEO_PLANNING_ENABLED: { fallback: 'true', modules: ['video/index.js'], valid: value => /^(true|false)$/.test(value) },
  ELT_CORPUS_CONNECTED: { fallback: 'false', modules: ['linguistics/index.js'], valid: value => /^(true|false)$/.test(value) },
  ELT_AI_CAPTURE: { fallback: 'off', modules: ['ai/capture.js'], valid: value => /^(on|off)$/.test(value) },
  ELT_AI_CACHE: { fallback: 'off', modules: ['ai/cached-text.js'], valid: value => /^(on|off)$/.test(value) },
  ELT_AI_CAPTURE_RATE: { fallback: '0.25', modules: ['ai/capture.js'], valid: value => /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value) },
};

export function releaseEnvironment(functions) {
  const environment = {};
  for (const [key, spec] of Object.entries(ENVIRONMENT_FLAGS)) {
    const explicit = new Set(FUNCTION_NAMES.flatMap(name => {
      const values = functions.get(name)?.serviceConfig?.environmentVariables;
      return values && Object.hasOwn(values, key) ? [values[key]] : [];
    }));
    if ([...explicit].some(value => typeof value !== 'string' || !spec.valid(value))) throw new Error(`${key}: an existing flag value is outside its reviewed format; no value was printed.`);
    if (explicit.size > 1) throw new Error(`${key}: targeted function settings conflict; no values were printed. Reconcile the existing configuration before deployment.`);
    const value = [...explicit][0];
    if (spec.value !== undefined) {
      if (value !== undefined && value !== spec.value) throw new Error(`${key}: the production setting differs from the approved release baseline; no value was printed.`);
      environment[key] = spec.value;
      continue;
    }
    // Setting a globally shared .env value must not turn on a flag for an
    // existing consumer which currently relies on the opposite default.
    if (value !== undefined) {
      for (const name of functionConsumers(spec.modules)) {
        if (!functions.has(name)) continue;
        const values = functions.get(name)?.serviceConfig?.environmentVariables ?? {};
        if (!Object.hasOwn(values, key) && value !== spec.fallback) throw new Error(`${key}: configured and defaulted consumers differ; no values were printed. Preserve the per-function behavior before deployment.`);
      }
      environment[key] = value;
    }
  }
  return environment;
}

async function cloudClient() {
  const require = createRequire(new URL('../functions/package.json', import.meta.url));
  const { GoogleAuth } = require('google-auth-library');
  return new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
}

async function cloudMetadataReader() {
  const client = await cloudClient();
  return async function read(url, method = 'GET', data) {
    try { return { ok: true, data: (await client.request({ url, method, data, timeout: 30000 })).data }; }
    catch (error) { return { ok: false, status: Number(error.response?.status) || 'unavailable' }; }
  };
}

const GUIDANCE_SOURCE_FILES = ['ai/provider.js', 'ai/material-guidance.js', 'ai/guidance-boundary.js', 'ai/pedagogy.js', 'ai/activities.js', 'ai/file-task-tools.js', 'ai/assistant.js', 'ai/compact-schema.js', 'ai/budget.js', 'ai/deepseek-provider.js', 'ai/contract.js', 'ai/errors.js', 'ai/recovery.js', 'costs/fetch.js', 'speaking/contract.js'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function deployedSourceLocator(fn) {
  const name = fn?.name?.split('/').at(-1);
  const source = fn?.buildConfig?.sourceProvenance?.resolvedStorageSource;
  if (fn?.state !== 'ACTIVE' || fn?.serviceConfig?.allTrafficOnLatestRevision !== true || !fn?.serviceConfig?.revision) throw new Error(`${name ?? 'Function'}: the active latest revision is not confirmed.`);
  if (fn.buildConfig.entryPoint !== name || !fn.buildConfig.build?.includes('/builds/')) throw new Error(`${name}: successful build provenance is unavailable.`);
  if (!source || typeof source.bucket !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(source.bucket) || typeof source.object !== 'string' || !source.object || source.object.length > 4096 || !/^[1-9][0-9]{0,30}$/.test(String(source.generation))) throw new Error(`${name}: immutable deployed source generation is unavailable.`);
  return { bucket: source.bucket, object: source.object, generation: String(source.generation), revision: fn.serviceConfig.revision, build: fn.buildConfig.build };
}

export async function verifySourceArchive(bytes, expected = new Map(GUIDANCE_SOURCE_FILES.map(file => [file, sha256(readFileSync(resolve(ROOT, 'functions', file)))]))) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > 150 * 1024 * 1024) throw new Error('The deployed source archive has an unsupported size or format.');
  const candidates = new Map([...expected.keys()].map(file => [file, [file, `functions/${file}`, `./${file}`, `./functions/${file}`]]));
  const wanted = new Set([...candidates.values()].flat());
  const gzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const tarOptions = { input: bytes, maxBuffer: 2 * 1024 * 1024, timeout: 10000, stdio: ['pipe', 'pipe', 'pipe'] };
  let archive, tarNames;
  try {
    if (gzip) {
      // List in memory, then extract only fixed reviewed paths to stdout. Never
      // extract an archive to the filesystem or print its filenames/contents.
      tarNames = execFileSync('tar', ['-tzf', '-'], tarOptions).toString('utf8').split('\n').filter(Boolean);
      if (!tarNames.length) throw new Error('Source archive contains no files.');
    } else {
      const { unzipSync } = await import('fflate');
      archive = unzipSync(bytes, { filter: file => {
        if (!wanted.has(file.name)) return false;
        if (file.originalSize > 2 * 1024 * 1024) throw new Error('Oversized code file');
        return true;
      } });
    }
  } catch { throw new Error('The deployed source archive could not be verified safely. No source content was printed.'); }
  for (const [file, digest] of expected) {
    const matches = gzip ? tarNames.filter(name => candidates.get(file).includes(name)) : candidates.get(file).filter(candidate => Object.hasOwn(archive, candidate));
    if (matches.length !== 1) throw new Error(`Deployed source must contain exactly one reviewed copy of ${file}.`);
    let contents;
    try { contents = gzip ? execFileSync('tar', ['-xOzf', '-', '--', matches[0]], tarOptions) : archive[matches[0]]; }
    catch { throw new Error(`The deployed source file ${file} could not be verified within the read-only extraction limits.`); }
    if (sha256(contents) !== digest) throw new Error(`Deployed source differs from the tested file ${file}.`);
  }
  return expected.size;
}

export async function verifyDeployedGuidance({ hashes = true } = {}) {
  const names = functionConsumers(GUIDANCE_SOURCE_FILES);
  if (!names.length || names.some(name => !FUNCTION_NAMES.includes(name))) throw new Error('Guidance consumers are outside the reviewed deployment targets.');
  const read = await cloudMetadataReader();
  const fields = 'functions(name,state,buildConfig(build,entryPoint,sourceProvenance(resolvedStorageSource(bucket,object,generation))),serviceConfig(revision,allTrafficOnLatestRevision)),nextPageToken';
  async function snapshot() {
    const result = new Map();
    let pageToken = '';
    do {
      const page = await read(`https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions?pageSize=100&fields=${encodeURIComponent(fields)}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
      if (!page.ok) throw new Error(`Could not read deployed source provenance (HTTP ${page.status}).`);
      for (const fn of page.data.functions ?? []) {
        const name = fn.name.split('/').at(-1);
        if (names.includes(name)) result.set(name, deployedSourceLocator(fn));
      }
      pageToken = page.data.nextPageToken ?? '';
    } while (pageToken);
    const missing = names.filter(name => !result.has(name));
    if (missing.length) throw new Error(`Deployed guidance source is unavailable for: ${missing.join(', ')}`);
    return result;
  }
  const before = await snapshot(), verified = new Set();
  const client = hashes ? await cloudClient() : null;
  for (const [name, source] of before) {
    const identity = JSON.stringify([source.bucket, source.object, source.generation]);
    if (verified.has(identity)) continue;
    const path = `b/${encodeURIComponent(source.bucket)}/o/${encodeURIComponent(source.object)}`;
    if (!hashes) {
      const metadata = await read(`https://storage.googleapis.com/storage/v1/${path}?generation=${source.generation}&fields=generation,size`);
      if (!metadata.ok || String(metadata.data.generation) !== source.generation) throw new Error(`${name}: immutable source object cannot be read with the existing deployment identity (HTTP ${metadata.status ?? 'invalid metadata'}). No permissions were changed.`);
      if (!Number.isSafeInteger(Number(metadata.data.size)) || Number(metadata.data.size) > 150 * 1024 * 1024) throw new Error(`${name}: source archive exceeds the reviewed verification size.`);
    } else {
      let bytes;
      try {
        const response = await client.request({ url: `https://storage.googleapis.com/download/storage/v1/${path}?alt=media&generation=${source.generation}`, responseType: 'arraybuffer', timeout: 60000, maxContentLength: 150 * 1024 * 1024 });
        bytes = new Uint8Array(response.data);
      } catch (error) { throw new Error(`${name}: deployed source download failed (HTTP ${Number(error.response?.status) || 'unavailable'}). No source, credentials or request headers were printed.`); }
      await verifySourceArchive(bytes);
    }
    verified.add(identity);
  }
  const after = await snapshot();
  for (const [name, source] of before) if (JSON.stringify(source) !== JSON.stringify(after.get(name))) throw new Error(`${name}: deployed revision or source changed during verification.`);
  console.log(hashes ? `Verified SHA-256 matches for all ${GUIDANCE_SOURCE_FILES.length} reviewed guidance files across ${names.length} ACTIVE functions on their latest revisions (${verified.size} immutable source archives). No source contents or secrets were logged.` : `Verified existing read access to ${verified.size} immutable source archives for ${names.length} active guidance consumers. No permissions were changed.`);
}

async function functionEnvironmentMetadata() {
  const read = await cloudMetadataReader(), functions = new Map();
  let pageToken = '';
  do {
    const fields = 'functions(name,serviceConfig(environmentVariables)),nextPageToken';
    const response = await read(`https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions?pageSize=100&fields=${encodeURIComponent(fields)}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
    if (!response.ok) throw new Error(`Could not inspect existing application flags (HTTP ${response.status}). No environment values were printed.`);
    for (const item of response.data.functions ?? []) {
      const name = item.name.split('/').at(-1);
      if (!FUNCTION_NAMES.includes(name)) continue;
      // Drop all unreviewed fields immediately, before comparison or persistence.
      const environmentVariables = Object.fromEntries(Object.entries(item.serviceConfig?.environmentVariables ?? {}).filter(([key]) => Object.hasOwn(ENVIRONMENT_FLAGS, key)));
      functions.set(name, { serviceConfig: { environmentVariables } });
    }
    pageToken = response.data.nextPageToken ?? '';
  } while (pageToken);
  return functions;
}

export async function prepareReleaseEnvironment() {
  const functions = await functionEnvironmentMetadata();
  const missing = FUNCTION_NAMES.filter(name => name !== 'recordingVoiceOptions' && !functions.has(name));
  if (missing.length) throw new Error(`Application flags could not be verified for: ${missing.join(', ')}`);
  const environment = releaseEnvironment(functions);
  // Firebase's manifest discovery process does not receive these dotenv flags.
  // Do not risk removing a live conditional Sketch Engine secret binding.
  if (environment.ELT_CORPUS_CONNECTED === 'true') throw new Error('The existing corpus connection needs its conditional Sketch Engine binding preserved. This release must be reviewed before deployment; no Cloud settings were changed.');
  writeFileSync(resolve(ROOT, 'functions/.env.lesson-lit'), Object.entries(environment).map(([key, value]) => `${key}=${value}\n`).join(''), { mode: 0o600 });
  console.log(`Prepared ${Object.keys(environment).length} reviewed application settings from existing production metadata. Values and unreviewed environment data were not printed or copied.`);
}

export async function verifyPublishedEnvironment() {
  const expected = Object.fromEntries(readFileSync(resolve(ROOT, 'functions/.env.lesson-lit'), 'utf8').trim().split('\n').filter(Boolean).map(line => line.split('=')));
  if (Object.keys(expected).some(key => !Object.hasOwn(ENVIRONMENT_FLAGS, key))) throw new Error('The release environment contains an unreviewed setting.');
  const functions = await functionEnvironmentMetadata();
  for (const name of FUNCTION_NAMES) {
    if (!functions.has(name)) throw new Error(`${name}: deployed application flags are unavailable.`);
    const actual = functions.get(name).serviceConfig.environmentVariables;
    for (const key of Object.keys(ENVIRONMENT_FLAGS)) {
      if (actual[key] !== expected[key]) throw new Error(`${name}: ${key} differs from the prepared production settings; no values were printed.`);
    }
  }
  console.log('All deployed AI functions retain the reviewed application flags. No environment values were printed.');
}

export function verifyLessonRuntime(fn) {
  if (fn?.state !== 'ACTIVE' || fn?.serviceConfig?.timeoutSeconds !== 960)
    throw new Error('lessonAssistant: the active 960-second callable runtime is not confirmed.');
}

export async function verifyCloudAccess({ requireKeyManagement = true, allowNewFunctions = true } = {}) {
  const read = await cloudMetadataReader(), blockers = [];
  const project = await read('https://cloudresourcemanager.googleapis.com/v1/projects/lesson-lit?fields=projectId,projectNumber');
  if (!project.ok || !project.data.projectNumber) throw new Error(`Could not inspect the release project (HTTP ${project.status ?? 'invalid response'}).`);
  for (const api of ['aiplatform.googleapis.com', 'cloudcommerceconsumerprocurement.googleapis.com', 'secretmanager.googleapis.com']) {
    const service = await read(`https://serviceusage.googleapis.com/v1/projects/${project.data.projectNumber}/services/${api}?fields=state`);
    const state = service.ok ? service.data.state : `unverified (HTTP ${service.status})`;
    console.log(`${api}: ${state}`);
    if (state !== 'ENABLED') blockers.push(`${api} is not confirmed enabled`);
  }

  const functions = new Map();
  let pageToken = '';
  do {
    const fields = 'functions(name,state,serviceConfig(timeoutSeconds,serviceAccountEmail,secretEnvironmentVariables(key,secret,version))),nextPageToken';
    const response = await read(`https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions?pageSize=100&fields=${encodeURIComponent(fields)}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
    if (!response.ok) throw new Error(`Could not inspect function runtime identities (HTTP ${response.status}).`);
    for (const item of response.data.functions ?? []) functions.set(item.name.split('/').at(-1), item);
    pageToken = response.data.nextPageToken ?? '';
  } while (pageToken);
  if (!allowNewFunctions) {
    verifyLessonRuntime(functions.get('lessonAssistant'));
    console.log('Confirmed active lessonAssistant callable timeout: 960 seconds.');
  }
  const runtimes = new Map(), accounts = new Map();
  for (const name of FUNCTION_NAMES.filter((item) => item !== 'adminAiCosts')) {
    const account = plannedRuntime(name, functions, project.data.projectNumber, { allowNewFunctions });
    if (!account || !account.endsWith('.gserviceaccount.com')) {
      blockers.push(`${name}: runtime identity unavailable`);
      continue;
    }
    if (!functions.has(name)) console.log(`${name}: new callable; reviewed default runtime ${account} will be verified after deployment.`);
    if (!allowNewFunctions) {
      const bound = functions.get(name)?.serviceConfig?.secretEnvironmentVariables?.filter(binding => LEGACY_PROVIDER_SECRETS.has(binding.secret) || LEGACY_PROVIDER_SECRETS.has(binding.key)) ?? [];
      if (bound.length) blockers.push(`${name}: old provider key environment bindings remain: ${bound.map(binding => binding.key).join(', ')}`);
    }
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
    for (const [name, consumers] of providerSecretConsumers()) {
      const secretPolicy = await read(`https://secretmanager.googleapis.com/v1/projects/lesson-lit/secrets/${name}:getIamPolicy?options.requestedPolicyVersion=3`);
      if (!secretPolicy.ok) {
        if (!requireKeyManagement && secretPolicy.status === 404 && NEW_PROVIDER_SECRETS.has(name)) {
          console.log(`${name}: optional provider slot is absent; scoped setup may create this empty slot without a key payload.`);
          continue;
        }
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
        const needed = ['secretmanager.versions.access', ...(account === routingAccount ? ['secretmanager.versions.get', 'secretmanager.versions.add', 'secretmanager.versions.list', 'secretmanager.versions.destroy'] : [])];
        const missing = [];
        for (const permission of needed) if (!await permits(roles, permission)) missing.push(permission);
        console.log(`${name}: runtime ${account}; consumers ${names.join(', ')}; secret roles ${secretRoles.join(', ') || 'none found'}; ${missing.length ? 'unverified permissions: ' + missing.join(', ') : 'required grants present'}.`);
        if (missing.length && requireKeyManagement) blockers.push(`${name}: ${account} permissions not established: ${missing.join(', ')}`);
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
  else if (mode === 'manifests') await verifyEndpointManifests();
  else if (mode === 'published') await verifyPublished();
  else if (mode === 'unauthenticated') await verifyUnauthenticated();
  else if (mode === 'environment') await prepareReleaseEnvironment();
  else if (mode === 'environment-deployed') await verifyPublishedEnvironment();
  else if (mode === 'source-access') await verifyDeployedGuidance({ hashes: false });
  else if (mode === 'guidance-deployed') await verifyDeployedGuidance();
  else if (mode === 'cloud') await verifyCloudAccess();
  else if (mode === 'cloud-deployed') await verifyCloudAccess({ allowNewFunctions: false });
  else if (mode === 'cloud-before-key-setup') await verifyCloudAccess({ requireKeyManagement: false });
  else throw new Error('Choose source, scope, baseline, targets, manifests, published, unauthenticated, environment, environment-deployed, source-access, guidance-deployed, cloud-before-key-setup, cloud, or cloud-deployed.');
}
