// On the Mac (docs/ios.md):
//   node scripts/setup.mjs first             the first build: the teachers' app on your own iPhone, with a free Apple Account
//   node scripts/setup.mjs <Apple Team ID>   the real apps, once you are in the Apple Developer Program
// Both find and check Firebase's file, and write ios/App/Mac.xcconfig: this Mac's own settings, which git ignores. With a Team ID it
// also writes the file that lets links to eltsuite.com and learn.eltsuite.com open their app (public/apple-app-site-association, served
// from /.well-known/ by firebase.json). The learners' app can wait: without its Firebase file it is left as it is.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const here = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(here, ...p);
const stop = (words) => { console.error('\n' + words + '\n'); process.exit(1); };
const first = process.argv[2] === 'first', team = first ? '' : process.argv[2] ?? '';
if (!first && !/^[A-Z0-9]{10}$/.test(team)) stop('Add your Team ID: ten letters and numbers, from developer.apple.com → Account → Membership details.\nNo Team ID yet? For the first build, type: npm run first');
if (Number(process.versions.node.split('.')[0]) < 24) stop(`This Mac has Node ${process.versions.node}. The apps need Node 24 or later. Get it from nodejs.org, then close this window, open a new one and try again.`);

const said = (file, k) => new RegExp(`<key>${k}</key>\\s*<string>([^<]+)</string>`).exec(readFileSync(file, 'utf8'))?.[1] ?? '';
/** Firebase's file for an app in Downloads, the newest first: its name may have a number added. */
const inDownloads = (appId) => {
  const from = path.join(homedir(), 'Downloads');
  try {
    return readdirSync(from).filter((f) => /^GoogleService-Info.*\.plist$/.test(f)).map((f) => path.join(from, f))
      .filter((f) => said(f, 'BUNDLE_ID') === appId).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  } catch { return undefined; }
};
/** Its place in the project, or '' when there is none. */
const firebaseFile = (folder, appId) => {
  const file = at('ios/App', folder, 'GoogleService-Info.plist');
  if (!existsSync(file)) {
    const found = inDownloads(appId);
    if (!found) return '';
    mkdirSync(path.dirname(file), { recursive: true });
    copyFileSync(found, file);
    console.log(`Copied Firebase’s file for ${appId} from Downloads.`);
  }
  if (said(file, 'BUNDLE_ID') !== appId) stop(`The file in ${path.dirname(file)} is for “${said(file, 'BUNDLE_ID')}”, but that app is “${appId}”. Take it out of there, download the right one from Firebase, and try again.`);
  return file;
};

const TEACHER = 'com.eltsuite.app', LEARNER = 'com.eltsuite.learner';
const teachers = firebaseFile('App', TEACHER), learners = first ? '' : firebaseFile('Learner', LEARNER);
if (!teachers) stop(`Firebase’s file for the teachers’ app isn’t here yet. In Firebase (Project settings → Your apps → ${TEACHER}) download GoogleService-Info.plist, leave it in Downloads, and try again.`);

const lines = ['// Written by scripts/setup.mjs on this Mac. Git ignores it.'];
if (first) lines.push('FIRST = .first');
else lines.push(`DEVELOPMENT_TEAM = ${team}`);
for (const [file, name, who] of [[teachers, 'GOOGLE_RETURN_TEACHER', 'teachers'], [learners, 'GOOGLE_RETURN_LEARNER', 'learners']]) {
  const back = file && said(file, 'REVERSED_CLIENT_ID');
  if (back) lines.push(`${name} = ${back}`);
  else if (file && !first) console.log(`Firebase’s file for the ${who}’ app says nothing about Google sign-in. That’s fine while the Google button is off. Before you turn it on, turn on Authentication → Google in Firebase, download the file again and run this again.`);
}
writeFileSync(at('ios/App/Mac.xcconfig'), lines.join('\n') + '\n');
console.log('Wrote: ios-app/ios/App/Mac.xcconfig');

const change = (file, how) => { const was = readFileSync(file, 'utf8'), now = how(was); if (now !== was) writeFileSync(file, now); console.log((now === was ? 'Already right: ' : 'Changed: ') + path.relative(path.dirname(here), file)); };
if (first) {
  console.log('\nReady for the first build. It’s an app of its own (com.eltsuite.app.first), so it never uses up the real app’s id.');
  process.exit(0);
}
// Xcode writes a team chosen in its window into the project, where it would come before this Mac's file.
change(at('ios/App/App.xcodeproj/project.pbxproj'), (s) => s.replace(/\t+DEVELOPMENT_TEAM = [^;]*;\n/g, ''));

// Each app hears only of its own address (its .entitlements file), so one list serves both.
const opens = ['/auth/link*', '/signin', '/notebook*', '/discuss*', '/invite/*', '/join*', '/lesson-join*', '/learn/*', '/recap/*', '/class/*', '/doc/*', '/s/*', '/r/*', '/g/*', '/p/*', '/play/*', '/game*', '/call/*', '/people*', '/messages*', '/timetable*', '/media/*', '/colleague/*', '/writing-feedback/*'];
const apps = [TEACHER, ...(learners ? [LEARNER] : [])].map((id) => `${team}.${id}`);
const site = { applinks: { details: [{ appIDs: apps, components: [{ '/': '/', '?': { code: '?*' } }, ...opens.map((p) => ({ '/': p }))] }] }, webcredentials: { apps } };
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
if (!learners) console.log(`\nThe learners’ app isn’t set up: Firebase’s file for ${LEARNER} isn’t here. Nothing of it was changed, and the teachers’ app doesn’t need it.\nWhen you start the learners’ app, download that file and run this again.`);
console.log('\nDone. Links open the app after public/apple-app-site-association and firebase.json are on the live website. That file has your Team ID in it, which Apple needs it to.');
