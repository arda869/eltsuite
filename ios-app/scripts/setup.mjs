// Once, on the Mac: node scripts/setup.mjs <Apple Team ID>
// Checks Firebase's file, puts Google's return address and the team in the project, and writes the file that lets links to
// eltsuite.com open the app (public/apple-app-site-association, served from /.well-known/ by firebase.json).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(here, ...p);
const stop = (words) => { console.error('\n' + words + '\n'); process.exit(1); };
const team = process.argv[2] ?? '';
if (!/^[A-Z0-9]{10}$/.test(team)) stop('Add your Team ID: ten letters and numbers, from developer.apple.com → Account → Membership details.');
const { appId } = JSON.parse(readFileSync(at('capacitor.config.json'), 'utf8'));

const google = at('ios/App/App/GoogleService-Info.plist');
if (!existsSync(google)) stop(`Firebase’s file isn’t here yet. Download GoogleService-Info.plist from Firebase (Project settings → Your apps → the iOS app) and put it in:\n${path.dirname(google)}`);
const said = readFileSync(google, 'utf8'), of = (k) => new RegExp(`<key>${k}</key>\\s*<string>([^<]+)</string>`).exec(said)?.[1] ?? '';
if (of('BUNDLE_ID') !== appId) stop(`Firebase’s file is for “${of('BUNDLE_ID')}”, but the app is “${appId}”. They have to be the same (capacitor.config.json and the project).`);
if (!of('REVERSED_CLIENT_ID')) stop('Firebase’s file has nothing about Google sign-in. In Firebase, check that Authentication → Google is on, then download the file again.');

const change = (file, how) => { const was = readFileSync(file, 'utf8'), now = how(was); if (now !== was) writeFileSync(file, now); console.log((now === was ? 'Already right: ' : 'Changed: ') + path.relative(path.dirname(here), file)); };
change(at('ios/App/App/Info.plist'), (s) => s.replace(/<string>(GOOGLE_REVERSED_CLIENT_ID|com\.googleusercontent\.apps\.[^<]+)<\/string>/, `<string>${of('REVERSED_CLIENT_ID')}</string>`));
change(at('ios/App/App.xcodeproj/project.pbxproj'), (s) => s.replace(/\t+DEVELOPMENT_TEAM = [^;]*;\n/g, '').replace(/(\t+)CODE_SIGN_STYLE = Automatic;\n/g, (m, t) => m + `${t}DEVELOPMENT_TEAM = ${team};\n`));

const opens = ['/auth/link*', '/invite/*', '/join*', '/lesson-join*', '/learn/*', '/recap/*', '/class/*', '/doc/*', '/s/*', '/r/*', '/g/*', '/p/*', '/play/*', '/game*', '/call/*', '/people*', '/messages*', '/timetable*', '/media/*', '/colleague/*', '/writing-feedback/*'];
const site = { applinks: { details: [{ appIDs: [`${team}.${appId}`], components: [{ '/': '/', '?': { code: '?*' } }, ...opens.map((p) => ({ '/': p }))] }] }, webcredentials: { apps: [`${team}.${appId}`] } };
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
