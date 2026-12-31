// Make the four key slots for Paddle in Secret Manager, empty (the API key and the webhook's secret key, for the sandbox
// and for live), and let only the functions that need each one use it. Safe to run again: it makes nothing that is already
// there and changes a permission only when one is missing. It never reads, prints, accepts or stores a key: a super admin
// adds keys in Super Admin → Payments. As scripts/setup-stock-keys.mjs, which says more about the identities.
//
// The deploy runs this after the server functions (.github/workflows/deploy.yml, "Prepare the payment key slots").
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { PAYMENT_SECRETS } from '../functions/payments/paddle.js';

const READ = 'roles/secretmanager.secretAccessor', MANAGE = 'roles/secretmanager.secretVersionManager';
/** Which function may do what with each kind of key. */
export const USERS = Object.freeze({
  api: { adminPayments: [READ, MANAGE], teacherPayments: [READ], paddleWebhook: [READ], finishAccountDeletion: [READ], retryAccountDeletions: [READ] },
  webhook: { adminPayments: [READ, MANAGE], paddleWebhook: [READ] },
});

/** request(url, method, data, allowExists) → the response body; it throws on failure, and with allowExists gives null for 409. */
export async function setupPaymentKeys({ request, project = 'lesson-lit', region = 'us-central1', log = console.log } = {}) {
  const fields = encodeURIComponent('name,state,serviceConfig(serviceAccountEmail)'), who = {};
  for (const name of Object.keys(USERS.api)) {
    const fn = await request(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions/${name}?fields=${fields}`).catch((error) => { throw Error(`${name} isn’t deployed, so the payment key slots were not set up. (${error.message})`); });
    const email = fn?.serviceConfig?.serviceAccountEmail;
    if (typeof email !== 'string' || !/^[^\s@:]+@[^\s@:]+\.gserviceaccount\.com$/.test(email)) throw Error(`${name}: its runtime identity is unavailable. No key slot or permission was changed.`);
    who[name] = `serviceAccount:${email}`;
  }
  for (const env of Object.keys(PAYMENT_SECRETS)) for (const [kind, name] of Object.entries(PAYMENT_SECRETS[env])) {
    const made = await request(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets?secretId=${name}`, 'POST', { replication: { automatic: {} }, labels: { application: 'eltsuite', purpose: 'payments' } }, true);
    const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets/${name}`;
    const wanted = Object.entries(USERS[kind]).flatMap(([fn, roles]) => roles.map((role) => [role, who[fn]]));
    const has = (policy, role, member) => (policy.bindings ?? []).some((b) => b.role === role && !b.condition && b.members?.includes(member));
    const policy = (await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`)) ?? {}, bindings = (policy.bindings ?? []).map((b) => ({ ...b, members: [...(b.members ?? [])] }));
    let changed = false;
    for (const [role, member] of wanted) if (!has({ bindings }, role, member)) {
      const there = bindings.find((b) => b.role === role && !b.condition);
      if (there) there.members.push(member); else bindings.push({ role, members: [member] });
      changed = true;
    }
    if (changed) await request(`${base}:setIamPolicy`, 'POST', { policy: { ...policy, bindings } });
    const after = (await request(`${base}:getIamPolicy?options.requestedPolicyVersion=3`)) ?? {};
    for (const [role, member] of wanted) if (!has(after, role, member)) throw Error(`${name}: ${member} still lacks ${role}.`);
    log(`${name}: ${made ? 'made, empty' : 'already there, any saved key kept'}${changed ? ' (permission added)' : ''}.`);
  }
}

async function main() {
  const { GoogleAuth } = createRequire(new URL('../functions/package.json', import.meta.url))('google-auth-library');
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  await setupPaymentKeys({
    request: async (url, method = 'GET', data, allowExists = false) => {
      try { return (await client.request({ url, method, data })).data; }
      catch (error) {
        if (allowExists && error.response?.status === 409) return null;
        // Google's errors can carry signed request headers. Report only safe facts.
        throw Error(`Google Cloud ${method} ${new URL(url).pathname} failed (${error.response?.status || 'connection error'}).`);
      }
    },
  });
  const answer = await fetch('https://us-central1-lesson-lit.cloudfunctions.net/paddleWebhook?for=live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) });
  if (answer.status !== 401) throw Error(`The payment webhook answered ${answer.status} to a message that isn’t signed, not 401.`);
  console.log('The payment webhook can be reached and turns away a message that isn’t signed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::Payments were not set up: ${error.message} The site and server functions are already deployed; only payments wait for this. Run the deploy again once it is fixed.`);
    process.exit(1);
  });
}
