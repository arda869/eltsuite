// The iPhone app is the website inside an app (src/lib/native.ts, src/native/, ios-app/). These check that the website never
// carries the app's parts, and the plain logic of the app's own parts.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
    if (!/^src\/lib\/native(Screens)?\.ts$/.test(f)) assert.doesNotMatch(code, /import\(['"][^'"]*\/native\//, `${f} should ask lib/native.ts`);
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
    plugins: [{ name: 'away', setup(b) { b.onResolve({ filter: /^\.\.\/native\/|plugins$|components\/Window$/ }, (a) => ({ path: a.path, namespace: 'away' })); b.onLoad({ filter: /.*/, namespace: 'away' }, () => ({ contents: 'module.exports = globalThis.__away', loader: 'js' })); } }] });
  Object.assign(globalThis, globals);
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, () => ({}));
  return module.exports;
}

test('links to the website open in the app, and other people’s links don’t', async () => {
  const { placeOf } = await part('src/native/links.ts'), here = 'capacitor://localhost';
  assert.equal(placeOf('https://eltsuite.com/class/a1/lesson/b2?x=1#y', here), '/class/a1/lesson/b2?x=1#y');
  assert.equal(placeOf('https://learn.eltsuite.com/doc/d1', here), '/doc/d1', 'both sides have it');
  // The learners' side is for the learners' app.
  for (const theirs of ['https://learn.eltsuite.com/join?code=AB12', 'https://learn.eltsuite.com/', 'https://eltsuite.com/join?code=AB12', 'https://eltsuite.com/learn/i1']) assert.equal(placeOf(theirs, here), '', theirs);
  assert.equal(placeOf('/messages?c=1', here), '/messages?c=1');
  assert.equal(placeOf('capacitor://localhost/people', here), '/people');
  for (const other of ['https://example.com/class/a1', 'https://eltsuite.com.evil.example/', 'http://eltsuite.com/x', 'mailto:a@example.com', 'javascript:alert(1)', '//evil.example/x']) assert.equal(placeOf(other, here), '', other);
});

test('the learners’ app opens the learners’ side, and leaves the teachers’ to theirs', async () => {
  const here = 'capacitor://localhost';
  Object.assign(globalThis, { Capacitor: { isNativePlatform: () => true }, ELT_APP: 'learner' });
  try {
    const { placeOf } = await part('src/native/links.ts');
    assert.equal(placeOf('https://learn.eltsuite.com/', here), '/');
    assert.equal(placeOf('https://learn.eltsuite.com/notebook', here), '/notebook');
    assert.equal(placeOf('https://eltsuite.com/join?code=AB12', here), '/join?code=AB12');
    assert.equal(placeOf('https://eltsuite.com/doc/d1', here), '/doc/d1');
    assert.equal(placeOf('/messages?c=1', here), '/messages?c=1');
    for (const theirs of ['https://eltsuite.com/', 'https://eltsuite.com/class/a1', 'https://eltsuite.com/timetable', 'https://example.com/join']) assert.equal(placeOf(theirs, here), '', theirs);
  } finally { delete globalThis.Capacitor; delete globalThis.ELT_APP; }
});

// What the phone puts on the page before our code runs (JSExport.swift in @capacitor/ios): Capacitor.Plugins has every plugin
// of the app under its own name, with its commands. src/lib/buzz.ts looks for Haptics there.
test('both apps vibrate: their plugin is packed, and buzz finds it on the bridge', async () => {
  const swift = 'ios-app/node_modules/@capacitor/haptics/ios/Sources/HapticsPlugin/HapticsPlugin.swift';
  assert.ok(JSON.parse(read('ios-app/package.json')).dependencies['@capacitor/haptics']);
  assert.match(read('ios-app/ios/App/CapApp-SPM/Package.swift'), /\.product\(name: "CapacitorHaptics", package: "CapacitorHaptics"\)/);
  if (existsSync(path.join(root, swift))) { const code = read(swift); assert.match(code, /jsName = "Haptics"/); for (const m of ['impact', 'notification']) assert.match(code, new RegExp(`CAPPluginMethod\\(name: "${m}"`)); }
  const felt = [], t = {};
  for (const m of ['impact', 'notification']) t[m] = (o) => { felt.push([m, o]); return Promise.resolve(); };
  const was = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.assign(globalThis, { Capacitor: { isNativePlatform: () => true, Plugins: { Haptics: t } } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { matchMedia: () => ({ matches: true }), clearTimeout, setTimeout } });
  try {
    const { buzz } = await part('src/lib/buzz.ts');
    for (const what of ['tick', 'pick', 'done', 'no']) { buzz(what); await new Promise((r) => setTimeout(r, 180)); }
    assert.deepEqual(felt, [['impact', { style: 'LIGHT' }], ['impact', { style: 'MEDIUM' }], ['notification', { type: 'SUCCESS' }], ['notification', { type: 'WARNING' }]]);
  } finally { delete globalThis.Capacitor; if (was) Object.defineProperty(globalThis, 'window', was); else delete globalThis.window; }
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

test('the project makes both apps from one site, and agrees with itself', () => {
  const at = 'ios-app/ios/App/', project = read(at + 'App.xcodeproj/project.pbxproj'), info = read(at + 'App/Info.plist');
  // Every setting that differs is in the project, twice for each app (Debug and Release), and Info.plist reads it from there.
  const blocks = [...project.matchAll(/buildSettings = \{[\s\S]*?\n\t\t\t\};/g)].map((m) => m[0]).filter((b) => b.includes('PRODUCT_BUNDLE_IDENTIFIER'));
  const told = blocks.map((b) => ['PRODUCT_BUNDLE_IDENTIFIER', 'APP_KIND', 'APP_NAME', 'ASSETCATALOG_COMPILER_APPICON_NAME', 'CODE_SIGN_ENTITLEMENTS', 'INFOPLIST_FILE'].map((k) => new RegExp(`\\t${k} = "?([^";]+)"?;`).exec(b)?.[1]).join(' | '));
  const teachers = 'com.eltsuite.app$(FIRST) | teacher | ELT Suite | AppIcon | App/App$(FIRST).entitlements | App/Info.plist', learners = 'com.eltsuite.learner | learner | ELT Learner | LearnerIcon | Learner/Learner.entitlements | App/Info.plist';
  assert.deepEqual(told, [teachers, teachers, learners, learners]);
  for (const k of ['$(APP_NAME)', '$(APP_KIND)', '$(GOOGLE_RETURN)', 'NSMicrophoneUsageDescription', 'NSCameraUsageDescription', 'NSSpeechRecognitionUsageDescription']) assert.ok(info.includes(k), k);
  assert.match(read(at + 'App/SuiteViewController.swift'), /window\.ELT_APP/);
  // What belongs to one Mac is in a file of its own, never in the project.
  assert.doesNotMatch(project, /DEVELOPMENT_TEAM/);
  assert.equal(project.match(/baseConfigurationReference = \w+ \/\* Apps\.xcconfig/g).length, 4);
  assert.match(read(at + 'Apps.xcconfig'), /^FIRST =$[\s\S]*^#include\? "Mac\.xcconfig"$/m);
  assert.match(read('ios-app/ios/.gitignore'), /^App\/Mac\.xcconfig$/m);
  assert.match(read(at + 'App/App.first.entitlements'), /<dict\/>/, 'the first build asks Apple for nothing');
  // Each opens its own side's links.
  const links = (f) => [...read(at + f).matchAll(/applinks:([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual([links('App/App.entitlements'), links('Learner/Learner.entitlements')], [['eltsuite.com'], ['learn.eltsuite.com']]);
  // Every number the project uses is explained in it, once. Both apps are built from the same Swift files.
  const made = [...project.matchAll(/^\t\t([0-9A-F]{24}) .*?= \{/gm)].map((m) => m[1]);
  assert.equal(new Set(made).size, made.length);
  for (const id of new Set(project.match(/\b[0-9A-F]{24}\b/g))) assert.ok(made.includes(id), id);
  const lists = [...project.matchAll(/isa = PBXSourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/g)].map((m) => [...m[1].matchAll(/\/\* (\S+) in Sources/g)].map((x) => x[1]).sort());
  assert.equal(lists.length, 2);
  assert.deepEqual(lists[0], lists[1]);
  assert.deepEqual(lists[0], readdirSync(path.join(root, at + 'App')).filter((f) => f.endsWith('.swift')).sort());
  for (const icon of ['AppIcon', 'LearnerIcon']) {
    assert.ok(project.includes(icon + '.icon in Resources'), icon);
    const layered = JSON.parse(read(`${at}App/${icon}.icon/icon.json`)), looks = (l) => l['fill-specializations'].map((x) => x.appearance ?? 'light');
    assert.deepEqual([looks(layered), looks(layered.groups[0].layers[0])], [['light', 'dark', 'tinted'], ['light', 'dark', 'tinted']]);
    for (const { filename } of JSON.parse(read(`${at}App/Assets.xcassets/${icon}.appiconset/Contents.json`)).images) {
      const png = readFileSync(path.join(root, `${at}App/Assets.xcassets/${icon}.appiconset/${filename}`));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [1024, 1024, 2], `${icon} ${filename}: 1024 wide, and nothing see-through`);
    }
  }
  const web = JSON.parse(read('package.json')).dependencies['@capacitor/core'], app = JSON.parse(read('ios-app/package.json')).dependencies;
  assert.equal(web, app['@capacitor/core']);
  assert.equal(web, app['@capacitor/ios']);
});

test('a Mac is set up with the teachers’ file alone, first with no team and then with one', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mac-')), mac = path.join(dir, 'ios-app/ios/App/Mac.xcconfig');
  const run = (...a) => spawnSync(process.execPath, [path.join(dir, 'ios-app/scripts/setup.mjs'), ...a], { encoding: 'utf8', env: { ...process.env, HOME: dir, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent("Object.defineProperty(process,'versions',{value:{...process.versions,node:'24.0.0'}})")}` } });
  const google = (id) => `<dict><key>BUNDLE_ID</key>\n<string>${id}</string><key>REVERSED_CLIENT_ID</key><string>back.${id}</string></dict>`;
  try {
    for (const f of ['ios-app/scripts/setup.mjs', 'ios-app/ios/App/App.xcodeproj/project.pbxproj', 'firebase.json']) { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); cpSync(path.join(root, f), path.join(dir, f)); }
    mkdirSync(path.join(dir, 'public')); mkdirSync(path.join(dir, 'Downloads'));
    assert.match(run('first').stderr, /isn’t here yet/);
    writeFileSync(path.join(dir, 'Downloads/GoogleService-Info (1).plist'), google('com.eltsuite.app'));
    assert.equal(run('first').status, 0);
    assert.match(readFileSync(mac, 'utf8'), /^FIRST = \.first$/m);
    assert.ok(!existsSync(path.join(dir, 'public/apple-app-site-association')), 'the website hears nothing of a first build');
    const project = readFileSync(path.join(dir, 'ios-app/ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
    const real = run('ABCDE12345'), links = () => JSON.parse(readFileSync(path.join(dir, 'public/apple-app-site-association'), 'utf8')).webcredentials.apps;
    assert.equal(real.status, 0, real.stderr);
    assert.match(real.stdout, /The learners’ app isn’t set up/);
    assert.doesNotMatch(readFileSync(mac, 'utf8'), /FIRST|LEARNER/);
    assert.match(readFileSync(mac, 'utf8'), /^DEVELOPMENT_TEAM = ABCDE12345\nGOOGLE_RETURN_TEACHER = back\.com\.eltsuite\.app$/m);
    assert.deepEqual(links(), ['ABCDE12345.com.eltsuite.app']);
    assert.equal(readFileSync(path.join(dir, 'ios-app/ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), project);
    writeFileSync(path.join(dir, 'Downloads/GoogleService-Info.plist'), google('com.eltsuite.learner'));
    assert.equal(run('ABCDE12345').status, 0);
    assert.equal(links().length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
