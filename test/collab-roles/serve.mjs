// The built copy of the app for the test, with every address leading to it, as Hosting does.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp', '.wasm': 'application/wasm' };
export const serve = (dir, port) => new Promise((ok) => { const s = createServer((q, r) => { let f = join(dir, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (!existsSync(f) || statSync(f).isDirectory()) { if (extname(f)) { r.statusCode = 404; return r.end(); } f = join(dir, 'index.html'); } r.setHeader('content-type', TYPE[extname(f)] ?? 'application/octet-stream'); createReadStream(f).pipe(r); }).listen(port, '127.0.0.1', () => ok(s)); });
