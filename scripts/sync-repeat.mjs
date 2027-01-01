// How a session repeats (src/lib/repeat.ts), built for the server: calendar invitations, and the time a class link is for.
// Run after changing it: node scripts/sync-repeat.mjs (--check only says whether it is up to date).
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
const result = await build({ stdin: { contents: "export { asItHappens, eachTime, isSeries, lastStart, repeatText, rrule, timeAt } from './src/lib/repeat.ts';", resolveDir: process.cwd(), sourcefile: 'repeat-entry.js' }, bundle: true, platform: 'neutral', format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
const content = '// Generated from src/lib/repeat.ts. Run node scripts/sync-repeat.mjs.\n' + result.outputFiles[0].text;
const file = 'functions/notifications/repeat.js';
if (process.argv.includes('--check')) { if (await readFile(file, 'utf8') !== content) throw Error('The server’s repeat rules are out of date. Run node scripts/sync-repeat.mjs.'); } else await writeFile(file, content);
