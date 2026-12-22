// Is Daily's key in Secret Manager for the lessonRecording function? Metadata only. Without it the
// function is still deployed, and recording stays unavailable.
import { applicationDefault } from 'firebase-admin/app';
import { readFileSync, writeFileSync } from 'node:fs';
const { access_token } = await applicationDefault().getAccessToken();
const r = await fetch('https://secretmanager.googleapis.com/v1/projects/lesson-lit/secrets/DAILY_API_KEY/versions/latest', { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(30000) });
if (!r.ok && r.status !== 404) throw Error(`The Daily key's metadata could not be checked (${r.status}).`);
const connected = r.ok && (await r.json()).state === 'ENABLED';
const file = 'functions/.env.lesson-lit';
writeFileSync(file, readFileSync(file, 'utf8').replace(/^ELT_RECORDING_CONNECTED=.*\n?/gm, '') + `ELT_RECORDING_CONNECTED=${connected}\n`);
console.log(connected ? 'Daily’s key is there: lessons can be recorded where recording is turned on.' : 'No Daily key in Secret Manager: recording stays unavailable.');
