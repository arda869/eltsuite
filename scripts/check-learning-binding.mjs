// Inspect the deployed AI functions. Provider keys are set in Super Admin and read
// for each request, so no function may keep the old OPENAI_API_KEY secret binding.
// This read-only check never reads a secret value or requests a generation.
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { GoogleAuth } = require('google-auth-library');

async function main() {
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  const names = ['lessonAssistant', 'buildLearningReport', 'prepareLessonMedia', 'recordingSpeech', 'briefImage'];

  for (const name of names) {
    const { data } = await client.request({ url: `https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions/${name}` });
    if (data.state && data.state !== 'ACTIVE') throw Error(`${name} is not active after deployment (${data.state}).`);
    if ((data.serviceConfig?.secretEnvironmentVariables ?? []).some(value => value.key === 'OPENAI_API_KEY')) throw Error(`${name} still binds the old provider key.`);
    console.log(`${name}: active, with no legacy provider key binding. No secret was read and no generation was requested.`);
  }
}

main().catch(error => {
  console.error(`The deployed learning AI check failed: ${error.message} No secret values or provider response bodies were printed.`);
  process.exitCode = 1;
});
