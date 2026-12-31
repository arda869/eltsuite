// What we keep about something that broke, for the browser and for our server alike: where, what kind, and the error's own
// words with everything that could come from a person taken out. Never a name, an email address, an address on the web,
// an id, or anything a teacher or a learner wrote.

/** screen: a page couldn't open. part: a part of a page went. code: a mistake in the page's code. told: we told somebody
 *  that something didn't work. server: our server failed when asked. job: something our server does by itself failed. */
export const KINDS = ['screen', 'part', 'code', 'told', 'server', 'job'];
export const PEOPLE = ['teacher', 'learner', 'visitor'];

// The first part of a page's address, and the name of the place. Anything else is “Another page”.
export const PLACES = {
  home: 'Home', classes: 'Classes', class: 'Classes', 'lesson-file': 'A lesson in My Files', learn: 'A learner’s class', learning: 'Learning', 'my-files': 'My Files',
  doc: 'Collab', collab: 'Collab', people: 'People', messages: 'People', colleagues: 'People', timetable: 'Timetable', call: 'Calls', pdf: 'PDF', flashcards: 'Flashcards', minigames: 'Minigames',
  play: 'A minigame', media: 'Media Editor', game: 'Quiz games', games: 'Quiz games', 'game-host': 'Quiz games', 'game-results': 'Quiz games', quiz: 'Quiz games', 'quiz-host': 'Quiz games', 'quiz-results': 'Quiz games',
  'resource-hub': 'Resource Hub', 'language-feedback': 'AI Language Feedback', 'map-maker': 'Map maker', 'chart-maker': 'Chart maker', 'lesson-join': 'Joining a lesson', join: 'Joining a class', signin: 'Sign-in', auth: 'Sign-in', welcome: 'Welcome',
  settings: 'Settings', notebook: 'Notebook', discuss: 'Discussions', camera: 'Phone camera', admin: 'Super Admin', 'org-admin': 'Organisation admin', trust: 'Public pages', pricing: 'Public pages', contact: 'Public pages', schools: 'Public pages',
  server: 'Our server', other: 'Another page',
};
export const placeAt = (path) => { const k = String(path ?? '').split('/')[1] ?? ''; return !k ? 'home' : k !== 'server' && Object.hasOwn(PLACES, k) ? k : 'other'; };

// Words with a capital that belong to browsers and to code.
const OURS = new Set('Array Audio AudioContext Blob Cannot DOMException Element Error Event Failed Firebase Firestore FirebaseError HTMLElement Internal Invalid JSON Map Math Maximum MediaRecorder Missing Must Node NotFoundError Number Object Position Promise Property React RangeError ReferenceError RegExp RTCPeerConnection Set String SyntaxError TypeError Uint8Array Unexpected WebAssembly Window Worker Yjs IndexedDB'.split(' '));

/** The error's own words, without what a person could have written. */
export function cleanWords(text) {
  let t = String(text ?? '').slice(0, 2000).replace(/[\p{Cc}\p{Cf}]/gu, ' ');
  const names = [];
  // “(reading 'x')” is the name of a part of our code. Everything else in quotation marks could be somebody's words.
  t = t.replace(/\((reading|setting) '([\w$]{1,40})'\)/g, (_, what, name) => `(${what} \u0001${names.push(name) - 1}\u0001)`);
  t = t.replace(/["“][\s\S]*["”]/g, '…').replace(/["“][\s\S]*$/, '…').replace(/(^|[\s(<:=])['‘`][\s\S]*['’`](?=$|[\s).,:;>])/g, '$1…');
  t = t.replace(/<[\s\S]*>/g, '…').replace(/\S*@\S*/g, '…').replace(/\S*(?:\/\/|\/[\w-]+\/|www\.)\S*/gi, '…');
  t = t.split(/\s+/).map((w, i) => {
    if (w.includes('\u0001')) return w;
    const bare = w.replace(/[^\p{L}\p{N}]/gu, '');
    if (/\p{N}/u.test(bare)) return /^#?\d{1,4}[.;,:]?$/.test(w) && i > 0 ? w : '…';
    if (bare.length > 30 || /[^\x00-\x7f]/.test(bare)) return '…';
    return /^\p{Lu}/u.test(bare) && i > 0 && !OURS.has(bare) ? '…' : w;
  }).join(' ');
  // The middle of a phone number.
  t = t.replace(/…(?:\s\d{1,4}[.;,:]?)+(?=\s…)/g, '…');
  t = t.replace(/\u0001(\d+)\u0001/g, (_, n) => `'${names[n]}'`).replace(/…(?:[\s…]*…)+/g, '…');
  return t.trim().slice(0, 160);
}

/** Where in our own code, nearest first: a file's name with its line and place. Nothing of ours in it: an add-on in the browser, or [] . */
export function linesOf(stack) {
  const out = [];
  for (const m of String(stack ?? '').slice(0, 8000).matchAll(/\/(?:assets|src)\/(?:[\w.-]+\/)*([\w.-]{1,80}\.(?:m?js|tsx?))(?:\?[\w=&]*)?:(\d{1,7}):(\d{1,7})/g)) {
    out.push(`${m[1].replace(/-[\w-]{8}(?=\.m?js$)/, '')}:${m[2]}:${m[3]}`);
    if (out.length === 6) break;
  }
  return out;
}

// No connection, a page that was left, a sound or a camera somebody said no to: nothing is broken.
const NOT_BROKEN = /failed to fetch|load failed|networkerror|network-request-failed|network error|offline|\bunavailable\b|aborterror|\baborted\b|notallowederror|permission denied by|play\(\) request|resizeobserver loop|^script error\.?$|unauthenticated/i;
export const isFault = (name, message, code = '') => !NOT_BROKEN.test(`${name}: ${message} ${code}`) && !/^script error\.?$/i.test(String(message ?? '').trim());

const word = (v, re, most) => (typeof v === 'string' && v.length <= most && re.test(v) ? v : '');
export const isBrowser = (v) => !!word(v, /^(?:Chrome|Edge|Firefox|Safari|Our app|Another browser)(?: \d{1,3})? on (?:Windows|Mac|iPhone|iPad|Android|ChromeOS|Linux|another device)$/, 60);
/** What a browser sent, checked again and made small. null: nothing we keep. */
export function faultOf(d) {
  if (!d || typeof d !== 'object' || !KINDS.includes(d.kind) || d.kind === 'job') return null;
  const lines = (Array.isArray(d.lines) ? d.lines : []).slice(0, 6).filter((l) => word(l, /^[\w.-]+:\d{1,7}:\d{1,7}$/, 110));
  const words = cleanWords(d.words), name = word(d.name, /^[A-Za-z][\w./-]*$/, 60);
  if (!words && !name) return null;
  return {
    kind: d.kind, name, words, lines,
    place: Object.hasOwn(PLACES, d.place) ? d.place : 'other', who: PEOPLE.includes(d.who) ? d.who : 'visitor',
    browser: isBrowser(d.browser) ? d.browser : '',
    build: Number.isSafeInteger(d.build) && d.build > 0 && d.build < 1e14 ? d.build : 0,
  };
}
/** The same mistake has the same key, whoever has it and whichever version of the app they are on. */
export const keyOf = (f) => [f.kind, f.name, f.words.replace(/\d+/g, '#'), f.kind === 'server' || f.kind === 'job' ? '' : f.kind === 'code' || f.kind === 'part' || f.kind === 'screen' ? (f.lines[0] ?? '').split(':')[0] : f.place].join('|').toLowerCase();

export const KEEP_DAYS = 90;
const add = (list, v, most) => (!v || (list ?? []).includes(v) ? list ?? [] : [v, ...(list ?? [])].slice(0, most));
/** The record after one more. was: the record there is, or null. fresh: this person hasn't had it before. */
export function nextRecord(was, f, now, fresh) {
  const again = was?.state === 'fixed' && (f.build ? f.build > (was.fixedBuild ?? 0) : now > (was.fixedAt ?? 0) + 3600e3);
  const newest = !was || f.build >= (was.build ?? 0);
  return {
    kind: f.kind, name: f.name, words: f.words,
    lines: newest && f.lines.length ? f.lines : was?.lines ?? [], build: Math.max(f.build, was?.build ?? 0),
    places: add(was?.places, f.place, 6), who: add(was?.who, f.who, 3), browsers: add(was?.browsers, f.browser, 6),
    ...(was?.problems ? { problems: was.problems } : {}), // what teachers wrote about it (functions/problems)
    count: (was?.count ?? 0) + 1, people: (was?.people ?? 0) + (fresh ? 1 : 0),
    first: was?.first ?? now, last: now,
    state: again ? 'open' : was?.state ?? 'open', back: again || (was?.back === true && was.state === 'open'),
    fixedAt: was?.fixedAt ?? 0, fixedBuild: was?.fixedBuild ?? 0, mailedCount: again ? 0 : was?.mailedCount ?? 0,
  };
}
/** Worth an email now: a page that can't open or a job of our server at once, the rest from two people or three times.
 *  After that, only when it has happened ten times as often as the last email said. */
export const worthMail = (r) => r.state === 'open' && (r.mailedCount ? r.count >= r.mailedCount * 10 : r.kind === 'screen' || r.kind === 'job' || r.people >= 2 || r.count >= 3);

const WHAT = { screen: 'A page didn’t open', part: 'Part of a page stopped', code: 'Something stopped working', told: 'Something didn’t work', server: 'Our server couldn’t do something', job: 'A job on our server failed' };
export const titleOf = (r) => { const at = (r.places ?? []).filter((p) => p !== 'server').map((p) => PLACES[p]).filter((p, i, a) => p && a.indexOf(p) === i); return `${WHAT[r.kind] ?? WHAT.code}${at.length ? `: ${at.slice(0, 2).join(' and ')}` : ''}`; };

const list = (l) => l.filter(Boolean).join(', '), many = (k, one, more) => `${k} ${k === 1 ? one : more}`;
const at = (t) => `${new Date(t).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} UTC`;
/** Everything an error's record says, for the email and for “Copy these errors” in Super Admin. Never who had it. */
export const factsOf = (r) => [
  ['Error', [r.name, r.words].filter(Boolean).join(': ')],
  ['Happened', `${many(r.count, 'time', 'times')}${r.people ? `, to ${many(r.people, 'person', 'people')}` : ''}`],
  ['First', at(r.first)], ['Last', at(r.last)],
  ['Where', r.kind === 'job' ? '' : list((r.places ?? []).map((p) => PLACES[p]))],
  ['Who', list((r.who ?? []).map((w) => ({ teacher: 'Teachers', learner: 'Learners', visitor: 'People not signed in' })[w]))],
  ['Browsers', list(r.browsers ?? [])],
  ['Version', r.build ? at(r.build) : ''],
  ['Code', (r.lines ?? []).join('\n')],
  ['Reports', r.problems?.length ? `Teachers told us about this error ${many(r.problems.length, 'time', 'times')}. See Super Admin → Problems.` : ''],
  ['Before', r.back ? 'It was marked as fixed, and it’s back.' : ''],
].filter(([, v]) => v);
export const factsText = (r) => [titleOf(r), ...factsOf(r).map(([k, v]) => `${k}: ${v.replace(/\n/g, ' < ')}`)].join('\n');
