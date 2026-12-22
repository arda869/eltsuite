// The SuiteScript starter for each communicative activity is what Add inserts: the same cards, settings and
// example, made by newCommunicativeActivity (src/communicative/newActivity.ts). This writes them into the two
// catalogues SuiteScript reads, so typing an activity and adding one start from the same thing.
//   node scripts/sync-suitescript-starters.mjs          rewrites the catalogues
//   node scripts/sync-suitescript-starters.mjs --check  exits 1 if they are out of date
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const root = new URL('..', import.meta.url);
const FILES = ['src/editor/suiteScriptStarterCatalog.json', 'src/editor/suiteScriptQuestionCatalog.json'];
const bundle = await build({ stdin: { contents: "export { newCommunicativeActivity } from './src/communicative/newActivity.ts';", resolveDir: new URL('.', root).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const { newCommunicativeActivity } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

// Ids are made new each time a starter is used (freshen in suiteScriptSuggest.tsx). Here they only have to
// be the same on every run, so the files don't change for nothing.
const stableId = (key, n) => createHash('sha256').update(`${key}:${n}`).digest('hex').replace(/[^a-z0-9]/g, '').slice(0, 8);
function starterBody(key, old) {
  // The name it is typed by stays as it is in the catalogue; some older entries were written over several lines.
  const kind = key.slice('activity-'.length), type = /^@question\(\s*type: ("[^"]+"),\s*data: /.exec(old ?? '')?.[1];
  if (!type) throw new Error(`${key}: no @question(type: …, data: …) starter to rewrite`);
  const head = `@question(type: ${type}, data: `;
  let json = JSON.stringify(newCommunicativeActivity(kind));
  const ids = [...new Set([...json.matchAll(/"(?:id|activityItemId)":"([^"]+)"/g)].map(m => m[1]))];
  ids.forEach((id, n) => { json = json.split(JSON.stringify(id)).join(JSON.stringify(stableId(key, n))); });
  return `${head}${json})`;
}

const check = process.argv.includes('--check');
let stale = 0;
for (const file of FILES) {
  const url = new URL(file, root), text = await readFile(url, 'utf8'), list = JSON.parse(text);
  for (const item of list) {
    if (!item.key.startsWith('activity-') || !item.body) continue;
    const body = starterBody(item.key, item.body);
    if (body && body !== item.body) { stale++; if (check) console.error(`${file}: ${item.key} is not what Add inserts`); item.body = body; }
  }
  if (!check) await writeFile(url, JSON.stringify(list, null, text.match(/^\[\n( +)/)?.[1].length ?? 0) + (text.endsWith('\n') ? '\n' : ''));
}
if (check && stale) { console.error('Run: node scripts/sync-suitescript-starters.mjs'); process.exit(1); }
console.log(check ? 'SuiteScript activity starters match Add.' : `SuiteScript activity starters written (${stale} changed).`);
