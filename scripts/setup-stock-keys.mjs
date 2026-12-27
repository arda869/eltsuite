// Make the stock services' key slots in Secret Manager, empty, let the deployed adminStockKeys callable
// add, read, list and destroy their versions, and let stockSearch read them. stockCopy needs no key and
// gets nothing. Safe to run again: it creates nothing that
// is already there and changes a permission only when one is missing. It never reads, prints,
// accepts or stores a key: a super admin adds keys in Super Admin → Stock.
//
// The deploy runs this after the server functions are deployed, so it can read the callable's real
// runtime identities (.github/workflows/deploy.yml, "Prepare the stock key slots"). Access is given on
// these two slots only, never on the project. Neither callable sets a serviceAccount of its own, so today
// both run as the project's default runtime account, which most functions share, as the AI routing lab's
// keys are. If stockSearch is ever given its own account, it gets reading and nothing else.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { STOCK_SECRETS } from '../functions/stock/services.js';

export const STOCK_FUNCTION = 'adminStockKeys';
export const STOCK_READER = 'stockSearch';
export const STOCK_READER_ROLES = Object.freeze(['roles/secretmanager.secretAccessor']);
export const STOCK_ROLES = Object.freeze(['roles/secretmanager.secretAccessor', 'roles/secretmanager.secretVersionManager']);

// request(url, method, data, allowExists) → the response body; it throws on failure, and with
// allowExists answers null for 409 (already there).
export async function setupStockKeys({ request, project = 'lesson-lit', region = 'us-central1', log = console.log } = {}) {
  const fields = encodeURIComponent('name,state,serviceConfig(serviceAccountEmail)');
  const identityOf = async (name) => {
    let fn;
    try { fn = await request(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions/${name}?fields=${fields}`); }
    catch (error) { throw Error(`${name} isn’t deployed, so its key slots were not set up. Deploy the server functions first. (${error.message})`); }
    const runtime = fn?.serviceConfig?.serviceAccountEmail;
    if (typeof runtime !== 'string' || !/^[^\s@:]+@[^\s@:]+\.gserviceaccount\.com$/.test(runtime))
      throw Error(`${name}: its runtime identity is unavailable. No key slot or permission was changed.`);
    return runtime;
  };
  const runtime = await identityOf(STOCK_FUNCTION), reader = await identityOf(STOCK_READER);
  const wanted = [...STOCK_ROLES.map((role) => [role, `serviceAccount:${runtime}`]), ...STOCK_READER_ROLES.map((role) => [role, `serviceAccount:${reader}`])];
  for (const name of STOCK_SECRETS) {
    const created = await request(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets?secretId=${name}`, 'POST', {
      replication: { automatic: {} }, labels: { application: 'eltsuite', purpose: 'stock-keys' },
    }, true);
    const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets/${name}`;
    const policy = await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`) || {};
    const bindings = (policy.bindings || []).map((binding) => ({ ...binding, members: [...(binding.members || [])] }));
    let changed = false;
    for (const [role, member] of wanted) {
      let binding = bindings.find((item) => item.role === role && !item.condition);
      if (!binding) { binding = { role, members: [] }; bindings.push(binding); }
      if (!binding.members.includes(member)) { binding.members.push(member); changed = true; }
    }
    if (changed) await request(`${base}:setIamPolicy`, 'POST', { policy: { ...policy, bindings } });
    const check = await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`) || {};
    for (const [role, member] of wanted) {
      if (!check.bindings?.some((binding) => binding.role === role && !binding.condition && binding.members?.includes(member)))
        throw Error(`${name}: ${member} still lacks ${role}.`);
    }
    log(`${name}: ${created ? 'made, empty' : 'already there, any saved key kept'}; ${STOCK_FUNCTION} can manage its versions and ${STOCK_READER} can read it${changed ? ' (permission added)' : ''}.`);
  }
  return { runtime, reader, secrets: [...STOCK_SECRETS] };
}

async function main() {
  const require = createRequire(new URL('../functions/package.json', import.meta.url));
  const { GoogleAuth } = require('google-auth-library');
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  const request = async (url, method = 'GET', data, allowExists = false) => {
    try { return (await client.request({ url, method, data })).data; }
    catch (error) {
      if (allowExists && error.response?.status === 409) return null;
      // Google's errors can carry signed request headers. Report only safe facts.
      throw Error(`Google Cloud ${method} ${new URL(url).pathname} failed (${error.response?.status || 'connection error'}).`);
    }
  };
  await setupStockKeys({ request });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::Stock key slots were not set up: ${error.message} The site and server functions are already deployed; only stock keys and stock search wait for this. Run the deploy again once it is fixed.`);
    process.exit(1);
  });
}
