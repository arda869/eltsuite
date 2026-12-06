// Create empty key slots and grant the deployed callable read/version-management access.
// Never prints, accepts, or stores provider API key values.
import { createRequire } from 'node:module';
import { providerSecretConsumers, NEW_PROVIDER_SECRETS, plannedRuntime } from './verify-ai-routing-release.mjs';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { GoogleAuth } = require('google-auth-library');
const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
const project = 'lesson-lit', region = 'us-central1';
const api = async (url, method = 'GET', data, allowExists = false) => {
  try { return (await client.request({ url, method, data })).data; }
  catch (error) {
    if (allowExists && error.response?.status === 409) return null;
    // Gaxios errors can include authenticated request headers. Report only safe metadata.
    throw Error(`Google Cloud ${method} ${new URL(url).pathname} failed (${error.response?.status || 'connection error'}).`);
  }
};
const projectInfo = await api(`https://cloudresourcemanager.googleapis.com/v1/projects/${project}?fields=projectNumber`);
if (!projectInfo.projectNumber) throw Error('The project number is unavailable. No key permissions were changed.');
const functions = new Map();
let pageToken = '';
do {
  const fields = 'functions(name,serviceConfig(serviceAccountEmail)),nextPageToken';
  const page = await api(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions?pageSize=100&fields=${encodeURIComponent(fields)}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
  for (const fn of page.functions || []) functions.set(fn.name.split('/').at(-1), fn);
  pageToken = page.nextPageToken || '';
} while (pageToken);
const adminRuntime = plannedRuntime('adminAiRoutingLab', functions, projectInfo.projectNumber);
if (!adminRuntime?.endsWith('.gserviceaccount.com')) throw Error('The routing lab runtime identity is unavailable.');
const grants = new Map();
for (const [name, consumers] of providerSecretConsumers()) {
  const accounts = new Set([adminRuntime]);
  for (const consumer of consumers) {
    const runtime = plannedRuntime(consumer, functions, projectInfo.projectNumber);
    if (!runtime?.endsWith('.gserviceaccount.com')) throw Error(`${consumer}: runtime identity unavailable. No key permissions were changed.`);
    accounts.add(runtime);
  }
  grants.set(name, accounts);
}
// Existing production slots must exist. Creating or replacing their payloads
// would risk losing working keys; this setup only changes scoped IAM policies.
for (const name of grants.keys()) if (!NEW_PROVIDER_SECRETS.has(name))
  await api(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets/${name}`);
for (const [name, accounts] of grants) {
  const resource = `projects/${project}/secrets/${name}`;
  if (NEW_PROVIDER_SECRETS.has(name)) await api(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets?secretId=${name}`, 'POST', {
    replication: { automatic: {} }, labels: { application: 'eltsuite', purpose: 'ai-routing-lab' },
  }, true);
  const base = `https://secretmanager.googleapis.com/v1/${resource}`;
  const policy = await api(`${base}:getIamPolicy?options.requestedPolicyVersion=3`);
  const bindings = [...(policy.bindings || [])], required = [];
  let changed = false;
  for (const account of accounts) {
    const member = `serviceAccount:${account}`;
    for (const role of account === adminRuntime ? ['roles/secretmanager.secretAccessor', 'roles/secretmanager.secretVersionManager'] : ['roles/secretmanager.secretAccessor']) {
      required.push({ member, role });
      let binding = bindings.find(item => item.role === role && !item.condition);
      if (!binding) { binding = { role, members: [] }; bindings.push(binding); }
      if (!binding.members.includes(member)) { binding.members.push(member); changed = true; }
    }
  }
  if (changed) await api(`${base}:setIamPolicy`, 'POST', { policy: { ...policy, bindings } });
  const check = await api(`${base}:getIamPolicy?options.requestedPolicyVersion=3`);
  for (const { member, role } of required) {
    if (!check.bindings?.some(binding => binding.role === role && !binding.condition && binding.members?.includes(member)))
      throw Error(`${name}: a required scoped runtime grant is still missing.`);
  }
  console.log(`${name}: existing values preserved; ${accounts.size} runtime identities have scoped access and the admin can manage versions`);
}
