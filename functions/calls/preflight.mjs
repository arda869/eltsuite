// Are Cloudflare's secrets in Secret Manager for the ownCall function: two for the relay, two for class calls? Metadata only, never a value.
// Without them the function is still deployed and every call stays on Daily: a release never fails for this.
import { applicationDefault } from 'firebase-admin/app';
import { CLASS_CALLS_PROVEN } from './keys.js';
import { readFileSync, writeFileSync } from 'node:fs';
const there = async (name) => {
  try {
    const { access_token } = await applicationDefault().getAccessToken();
    const r = await fetch(`https://secretmanager.googleapis.com/v1/projects/lesson-lit/secrets/${name}/versions/latest`, { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(30000) });
    if (!r.ok && r.status !== 404) console.log(`::warning::${name} could not be looked up (${r.status}). It counts as missing in this release.`);
    return r.ok && (await r.json()).state === 'ENABLED';
  } catch {
    console.log(`::warning::${name} could not be looked up. It counts as missing in this release.`);
    return false;
  }
};
const names = { TURN_ID: 'CLOUDFLARE_TURN_KEY_ID', TURN_TOKEN: 'CLOUDFLARE_TURN_KEY_TOKEN', SFU_ID: 'CLOUDFLARE_SFU_APP_ID', SFU_TOKEN: 'CLOUDFLARE_SFU_APP_TOKEN' };
const has = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, name]) => [k, await there(name)])));
const file = 'functions/.env.lesson-lit';
writeFileSync(file, readFileSync(file, 'utf8').replace(/^ELT_CALLS_\w+=.*\n?/gm, '') + Object.entries(has).map(([k, v]) => `ELT_CALLS_${k}=${v}\n`).join(''));
console.log(has.TURN_ID && has.TURN_TOKEN ? 'The call relay’s keys are there: our own calls can be turned on in Super Admin.' : 'The call relay’s keys aren’t all there: every call between two people stays on Daily.');
console.log(!CLASS_CALLS_PROVEN ? 'Class calls on our own tool are still being tested: every class stays on Daily.' : has.SFU_ID && has.SFU_TOKEN ? 'The keys for class calls are there: classes can be chosen in Super Admin.' : 'The keys for class calls aren’t all there: every class stays on Daily.');
