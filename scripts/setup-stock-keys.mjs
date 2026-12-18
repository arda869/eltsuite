// Make the stock services' key slots in Secret Manager, empty, and let the deployed adminStockKeys
// callable add, read, list and destroy their versions. Safe to run again: it creates nothing that
// is already there and changes a permission only when one is missing. It never reads, prints,
// accepts or stores a key: a super admin adds keys in Super Admin → Stock.
//
// The deploy runs this after the server functions are deployed, so it can read the callable's real
// runtime identity (.github/workflows/deploy.yml, "Prepare the stock key slots").
// adminStockKeys sets no serviceAccount of its own, so that identity is the project's default
// runtime account, which most functions share, as the AI routing lab's keys are. Giving the stock
// callables their own account would narrow this; it is left for when stock search is built.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { STOCK_SECRETS } from '../functions/stock/services.js';

export const STOCK_FUNCTION = 'adminStockKeys';
export const STOCK_ROLES = Object.freeze(['roles/secretmanager.secretAccessor', 'roles/secretmanager.secretVersionManager']);

// request(url, method, data, allowExists) → the response body; it throws on failure, and with
// allowExists answers null for 409 (already there).
export async function setupStockKeys({ request, project = 'lesson-lit', region = 'us-central1', log = console.log } = {}) {
  const fields = encodeURIComponent('name,state,serviceConfig(serviceAccountEmail)');
  let fn;
  try { fn = await request(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions/${STOCK_FUNCTION}?fields=${fields}`); }
  catch (error) { throw Error(`${STOCK_FUNCTION} isn’t deployed, so its key slots were not set up. Deploy the server functions first. (${error.message})`); }
  const runtime = fn?.serviceConfig?.serviceAccountEmail;
  if (typeof runtime !== 'string' || !/^[^\s@:]+@[^\s@:]+\.gserviceaccount\.com$/.test(runtime))
    throw Error(`${STOCK_FUNCTION}: its runtime identity is unavailable. No key slot or permission was changed.`);
  const member = `serviceAccount:${runtime}`;
  for (const name of STOCK_SECRETS) {
    const created = await request(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets?secretId=${name}`, 'POST', {
      replication: { automatic: {} }, labels: { application: 'eltsuite', purpose: 'stock-keys' },
    }, true);
    const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets/${name}`;
    const policy = await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`) || {};
    const bindings = (policy.bindings || []).map((binding) => ({ ...binding, members: [...(binding.members || [])] }));
    let changed = false;
    for (const role of STOCK_ROLES) {
      let binding = bindings.find((item) => item.role === role && !item.condition);
      if (!binding) { binding = { role, members: [] }; bindings.push(binding); }
      if (!binding.members.includes(member)) { binding.members.push(member); changed = true; }
    }
    if (changed) await request(`${base}:setIamPolicy`, 'POST', { policy: { ...policy, bindings } });
    const check = await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`) || {};
    for (const role of STOCK_ROLES) {
      if (!check.bindings?.some((binding) => binding.role === role && !binding.condition && binding.members?.includes(member)))
        throw Error(`${name}: the stock keys callable still lacks ${role}.`);
    }
    log(`${name}: ${created ? 'made, empty' : 'already there, any saved key kept'}; ${STOCK_FUNCTION} can manage its versions${changed ? ' (permission added)' : ''}.`);
  }
  return { runtime, secrets: [...STOCK_SECRETS] };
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
    console.error(`::error::Stock key slots were not set up: ${error.message} The site and server functions are already deployed; only saving stock keys waits for this. Run the deploy again once it is fixed.`);
    process.exit(1);
  });
}
