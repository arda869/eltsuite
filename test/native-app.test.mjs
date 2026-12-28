// The iPhone app is the website inside an app (src/lib/native.ts, src/native/, ios-app/). These check that the website never
// carries the app's parts, and the plain logic of the app's own parts.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { apnsFor, sendDevices } from '../functions/push-delivery.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const files = (dir) => readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : []));

test('the website fetches the app’s parts only inside the app', () => {
  for (const f of files('src')) {
    if (f.startsWith('src/native/')) continue;
    const code = read(f);
    assert.doesNotMatch(code, /@capacitor/, `${f} names a part of the app`);
    // import type leaves nothing behind.
    for (const m of code.matchAll(/^(import|export)\s(?!type\b)[^;]*?from\s*['"]([^'"]*\/native\/[^'"]*)['"]/gm)) assert.fail(`${f} fetches ${m[2]} for everyone`);
    if (f !== 'src/lib/native.ts') assert.doesNotMatch(code, /import\(['"][^'"]*\/native\//, `${f} should ask lib/native.ts`);
  }
});

test('a built site keeps the app’s parts out of its first page', { skip: !existsSync(path.join(root, 'dist/index.html')) }, () => {
  const html = read('dist/index.html'), asked = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]), seen = new Set();
  while (asked.length) {
    const f = asked.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const code = read('dist/' + f);
    assert.doesNotMatch(code, /PluginHeaders|CapacitorException|nativePromise/, f);
    for (const m of code.matchAll(/(?:^|[;}])(?:import|export)[^"'()]*?["']\.\/([^"']+\.js)["']/g)) asked.push('assets/' + m[1]);
  }
  assert.ok(seen.size > 0);
});

// The parts themselves, with the phone taken away.
async function part(entry, globals = {}) {
  const { outputFiles } = await build({ entryPoints: [path.join(root, entry)], bundle: true, write: false, format: 'cjs', platform: 'browser', external: ['react', 'react-router-dom', 'firebase/*'], loader: { '.css': 'empty', '.tsx': 'tsx' },
    plugins: [{ name: 'away', setup(b) { b.onResolve({ filter: /plugins$|components\/Window$/ }, (a) => ({ path: a.path, namespace: 'away' })); b.onLoad({ filter: /.*/, namespace: 'away' }, () => ({ contents: 'module.exports = globalThis.__away', loader: 'js' })); } }] });
  Object.assign(globalThis, globals);
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, () => ({}));
  return module.exports;
}

test('links to the website open in the app, and other people’s links don’t', async () => {
  const { placeOf } = await part('src/native/links.ts'), here = 'capacitor://localhost';
  assert.equal(placeOf('https://eltsuite.com/class/a1/lesson/b2?x=1#y', here), '/class/a1/lesson/b2?x=1#y');
  assert.equal(placeOf('https://learn.eltsuite.com/join?code=AB12', here), '/join?code=AB12');
  assert.equal(placeOf('https://learn.eltsuite.com/', here), '/join');
  assert.equal(placeOf('/messages?c=1', here), '/messages?c=1');
  assert.equal(placeOf('capacitor://localhost/people', here), '/people');
  for (const other of ['https://example.com/class/a1', 'https://eltsuite.com.evil.example/', 'http://eltsuite.com/x', 'mailto:a@example.com', 'javascript:alert(1)', '//evil.example/x']) assert.equal(placeOf(other, here), '', other);
});

test('a printed page keeps its own paper size', async () => {
  const { paperOf } = await part('src/native/windows.ts');
  assert.deepEqual(paperOf('@page { size: A4; margin: 0 }'), [595, 842]);
  assert.deepEqual(paperOf('@page{size:Letter}'), [612, 792]);
  assert.deepEqual(paperOf('@page { margin: 0; size: 148mm 210mm; }'), [420, 595]);
  assert.deepEqual(paperOf('@page { size: A4 landscape }'), [842, 595]);
  assert.deepEqual(paperOf(''), [595, 842]);
});

test('a file is written in whole parts, then shared, under a safe name', async () => {
  const did = [];
  class FileReader { readAsDataURL(b) { void b.arrayBuffer().then((a) => { this.result = 'data:x;base64,' + Buffer.from(a).toString('base64'); this.onload(); }); } }
  const { shareFile, fileName } = await part('src/native/save.ts', { FileReader, __away: {
    Files: { rmdir: async () => { throw new Error('none yet'); }, writeFile: async (o) => { did.push(o); return { uri: 'file://x' }; }, appendFile: async (o) => { did.push(o); } },
    Share: { share: async (o) => { did.push(o); throw new Error('Share canceled'); } }, showToast() {},
  } });
  const bytes = Buffer.alloc(7 * 1024 * 1024 + 5, 0).map((_, i) => i % 251);
  await shareFile(new Blob([bytes]), '../B1: unit 3?.pdf');
  assert.equal(did[0].path, 'shared/B1 unit 3 .pdf');
  assert.ok(Buffer.from(did.slice(0, -1).map((o) => o.data).join(''), 'base64').equals(bytes));
  assert.deepEqual(did.at(-1), { files: ['file://x'] });
  assert.equal(fileName('...'), 'ELT Suite file');
});

test('the phone gets Apple’s message, and a browser gets its own', async () => {
  const data = { title: 'Mia', body: 'See you at 6', link: '/messages?c=1', tag: 'chat-1' }, sent = [];
  await sendDevices([{ id: 'a', token: 'a', platform: 'ios' }, { id: 'b', token: 'b' }], data, 60, { send: async (m) => sent.push(m), remove: async () => {} });
  assert.ok(sent[0].apns && !sent[0].webpush && sent[1].webpush && !sent[1].apns);
  assert.equal(sent[0].data.link, '/messages?c=1');
  const { headers, payload } = apnsFor(data, 60, 1000_000);
  assert.deepEqual(headers, { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-expiration': '1060', 'apns-collapse-id': 'chat-1' });
  assert.deepEqual(payload.aps.alert, { title: 'Mia', body: 'See you at 6' });
});

test('the app’s project agrees with itself', () => {
  const { appId } = JSON.parse(read('ios-app/capacitor.config.json')), project = read('ios-app/ios/App/App.xcodeproj/project.pbxproj'), info = read('ios-app/ios/App/App/Info.plist');
  assert.equal([...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].filter((m) => m[1] === appId).length, 2);
  for (const f of ['PaperPlugin.swift', 'SuiteViewController.swift', 'PrivacyInfo.xcprivacy', 'App.entitlements']) { assert.ok(project.includes(f), f); assert.ok(existsSync(path.join(root, 'ios-app/ios/App/App', f)), f); }
  for (const k of ['NSMicrophoneUsageDescription', 'NSCameraUsageDescription', 'NSSpeechRecognitionUsageDescription']) assert.ok(info.includes(k), k);
  const web = JSON.parse(read('package.json')).dependencies['@capacitor/core'], app = JSON.parse(read('ios-app/package.json')).dependencies;
  assert.equal(web, app['@capacitor/core']);
  assert.equal(web, app['@capacitor/ios']);
});
