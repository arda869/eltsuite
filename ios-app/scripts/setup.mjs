// Once, on the Mac: node scripts/setup.mjs <Apple Team ID>
// Checks Firebase's two files, puts Google's return addresses and the team in the project, and writes the file that lets links to
// eltsuite.com and learn.eltsuite.com open their app (public/apple-app-site-association, served from /.well-known/ by firebase.json).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(here, ...p);
const stop = (words) => { console.error('\n' + words + '\n'); process.exit(1); };
const team = process.argv[2] ?? '';
if (!/^[A-Z0-9]{10}$/.test(team)) stop('Add your Team ID: ten letters and numbers, from developer.apple.com → Account → Membership details.');
// The two apps, as the project has them: the teachers' (App) and the learners' (Learner).
const project = 'ios/App/App.xcodeproj/project.pbxproj', APPS = [['App', 'com.eltsuite.app'], ['Learner', 'com.eltsuite.learner']];
const returns = {};
for (const [folder, appId] of APPS) {
  const file = at('ios/App', folder, 'GoogleService-Info.plist');
  if (!existsSync(file)) stop(`Firebase’s file for ${appId} isn’t here yet. Download GoogleService-Info.plist from Firebase (Project settings → Your apps → ${appId}) and put it in:\n${path.dirname(file)}`);
  const said = readFileSync(file, 'utf8'), of = (k) => new RegExp(`<key>${k}</key>\\s*<string>([^<]+)</string>`).exec(said)?.[1] ?? '';
  if (of('BUNDLE_ID') !== appId) stop(`The file in ${folder} is for “${of('BUNDLE_ID')}”, but that app is “${appId}”. The two files may have changed places.`);
  if (!of('REVERSED_CLIENT_ID')) stop(`Firebase’s file for ${appId} has nothing about Google sign-in. In Firebase, check that Authentication → Google is on, then download the file again.`);
  returns[appId] = of('REVERSED_CLIENT_ID');
}

const change = (file, how) => { const was = readFileSync(file, 'utf8'), now = how(was); if (now !== was) writeFileSync(file, now); console.log((now === was ? 'Already right: ' : 'Changed: ') + path.relative(path.dirname(here), file)); };
change(at(project), (s) => s.replace(/\t+DEVELOPMENT_TEAM = [^;]*;\n/g, '').replace(/(\t+)CODE_SIGN_STYLE = Automatic;\n/g, (m, t) => m + `${t}DEVELOPMENT_TEAM = ${team};\n`)
  // The address Google comes back to, in the settings of its own app.
  .replace(/buildSettings = \{[\s\S]*?\n\t\t\t\};/g, (block) => { const id = /PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/.exec(block)?.[1]; return id ? block.replace(/GOOGLE_RETURN = [^;]+;/, `GOOGLE_RETURN = "${returns[id]}";`) : block; }));

// Each app hears only of its own address (its .entitlements file), so one list serves both.
const opens = ['/auth/link*', '/signin', '/notebook*', '/discuss*', '/invite/*', '/join*', '/lesson-join*', '/learn/*', '/recap/*', '/class/*', '/doc/*', '/s/*', '/r/*', '/g/*', '/p/*', '/play/*', '/game*', '/call/*', '/people*', '/messages*', '/timetable*', '/media/*', '/colleague/*', '/writing-feedback/*'];
const both = APPS.map(([, id]) => `${team}.${id}`);
const site = { applinks: { details: [{ appIDs: both, components: [{ '/': '/', '?': { code: '?*' } }, ...opens.map((p) => ({ '/': p }))] }] }, webcredentials: { apps: both } };
writeFileSync(at('../public/apple-app-site-association'), JSON.stringify(site, null, 2) + '\n');
console.log('Wrote: public/apple-app-site-association');
change(at('../firebase.json'), (s) => {
  const d = JSON.parse(s), all = Array.isArray(d.hosting) ? d.hosting : [d.hosting], from = '/.well-known/apple-app-site-association', to = '/apple-app-site-association';
  for (const h of all) {
    if (!h.rewrites.some((r) => r.source === from)) h.rewrites.unshift({ source: from, destination: to });
    if (!h.headers.some((r) => r.source === from)) h.headers.push({ source: from, headers: [{ key: 'Content-Type', value: 'application/json' }] });
  }
  return JSON.stringify(d, null, 2) + (s.endsWith('\n') ? '\n' : '');
});
console.log('\nDone. Commit these changes and let the website deploy, or links won’t open the app.');
