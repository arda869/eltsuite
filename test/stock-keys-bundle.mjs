// Run after `npm run build`: the built app holds no stock key, test key or key slot name. The keys
// live only in the server's key store; the browser talks to adminStockKeys and gets facts back.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { STOCK_SECRETS } from '../functions/stock/services.js';

const root = process.argv[2] || 'dist';
const files = [];
const walk = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else files.push(path); } };
walk(root);
const text = files.filter((f) => /\.(js|mjs|css|html|json|map|txt|webmanifest)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
if (!text.some(([, body]) => body.includes('adminStockKeys'))) throw Error(`The Stock page isn’t in ${root}: build the app first.`);
// The fixture keys used by the server tests, the mock callable and the smoke journey.
const forbidden = ['fixture-good', 'fixture-refused', 'fixture-offline', 'ELT_STOCK_', ...STOCK_SECRETS];
const found = text.flatMap(([file, body]) => forbidden.filter((word) => body.includes(word)).map((word) => `${file}: ${word}`));
if (found.length) throw Error('The built app holds stock key material:\n' + found.join('\n'));
console.log(`Checked ${text.length} built files: no stock key, test key or key slot name.`);
