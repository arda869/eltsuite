// Are the relay's two secrets in Secret Manager for the ownCall function? Metadata only, never a value.
// Without them the function is still deployed and every call stays on Daily: a release never fails for this.
import { applicationDefault } from 'firebase-admin/app';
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
const id = await there('CLOUDFLARE_TURN_KEY_ID'), token = await there('CLOUDFLARE_TURN_KEY_TOKEN');
const file = 'functions/.env.lesson-lit';
writeFileSync(file, readFileSync(file, 'utf8').replace(/^ELT_CALLS_TURN_(ID|TOKEN)=.*\n?/gm, '') + `ELT_CALLS_TURN_ID=${id}\nELT_CALLS_TURN_TOKEN=${token}\n`);
console.log(id && token ? 'The call relay’s keys are there: our own calls can be turned on in Super Admin.' : 'The call relay’s keys aren’t all there: every call stays on Daily.');
